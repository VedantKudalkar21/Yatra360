const express = require("express");
const argon2 = require("argon2");
const { randomBytes, timingSafeEqual } = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");

const router = express.Router();
const isProduction = process.env.NODE_ENV === "production";
const googleAttemptLifetime = 10 * 60 * 1000;

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();

const googleClient =
  googleClientId && googleClientSecret && googleRedirectUri
    ? new OAuth2Client(googleClientId, googleClientSecret, googleRedirectUri)
    : null;

const passwordOptions = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again in 15 minutes." },
});

function getCredentials(body) {
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  return { email, password };
}

function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validPassword(password) {
  return password.length >= 8 && password.length <= 128;
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) return reject(error);
      resolve();
    });
  });
}

async function startSession(req, userId) {
  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      resolve();
    });
  });

  req.session.userId = userId;
  await saveSession(req);
}

function matchesGoogleState(received, expected) {
  if (typeof received !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(received)) {
    return false;
  }

  return timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

function googleError(res, reason) {
  return res.redirect(303, `/?authError=${reason}`);
}

let dummyHash;

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");

  if (req.method === "POST" && !req.is("application/json")) {
    return res.status(415).json({ message: "Send an application/json request body." });
  }

  next();
});

router.post("/register", authLimiter, async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const { email, password } = getCredentials(req.body);

  if (!name || name.length > 80 || !validEmail(email)) {
    return res.status(400).json({ message: "Enter a name and a valid email address." });
  }

  if (!validPassword(password)) {
    return res.status(400).json({ message: "Use a password between 8 and 128 characters." });
  }

  try {
    const passwordHash = await argon2.hash(password, passwordOptions);
    const user = await User.create({ name, email, passwordHash });

    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This email is already registered. Use your original sign-in method.",
      });
    }

    console.error("Registration failed:", error.message);
    return res.status(500).json({ message: "Could not create the account." });
  }
});

router.post("/login", authLimiter, async (req, res) => {
  const { email, password } = getCredentials(req.body);
  const invalidLogin = { message: "Email or password is incorrect." };

  if (!validEmail(email) || !validPassword(password)) {
    return res.status(401).json(invalidLogin);
  }

  try {
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user?.passwordHash) {
      dummyHash ??= await argon2.hash("unused-account-password", passwordOptions);
    }

    const matches = await argon2.verify(user?.passwordHash ?? dummyHash, password);
    if (!user?.passwordHash || !matches) return res.status(401).json(invalidLogin);

    await startSession(req, user.id);
    return res.json({ user: publicUser(user) });
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ message: "Could not log in." });
  }
});

router.get("/google", authLimiter, async (req, res) => {
  if (!googleClient) return googleError(res, "google-config");

  try {
    const state = randomBytes(32).toString("base64url");
    const { codeVerifier, codeChallenge } = await googleClient.generateCodeVerifierAsync();

    req.session.googleAttempt = { state, codeVerifier, startedAt: Date.now() };
    await saveSession(req);

    const authorizationUrl = googleClient.generateAuthUrl({
      scope: ["openid", "email", "profile"],
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });

    return res.redirect(302, authorizationUrl);
  } catch (error) {
    console.error("Could not start Google sign-in:", error.code ?? error.name);
    return googleError(res, "google-failed");
  }
});

router.get("/google/callback", async (req, res) => {
  if (!googleClient) return googleError(res, "google-config");

  const attempt = req.session.googleAttempt;

  if (
    !attempt ||
    Date.now() - attempt.startedAt > googleAttemptLifetime ||
    !matchesGoogleState(req.query.state, attempt.state)
  ) {
    return googleError(res, "google-expired");
  }

  try {
    delete req.session.googleAttempt;
    await saveSession(req);

    if (req.query.error === "access_denied") {
      return googleError(res, "google-cancelled");
    }

    if (typeof req.query.code !== "string" || !req.query.code) {
      return googleError(res, "google-failed");
    }

    const { tokens } = await googleClient.getToken({
      code: req.query.code,
      codeVerifier: attempt.codeVerifier,
    });

    if (!tokens.id_token) return googleError(res, "google-failed");

    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleClientId,
    });

    const profile = ticket.getPayload();
    const email = typeof profile?.email === "string" ? profile.email.trim().toLowerCase() : "";

    if (!profile?.sub || profile.email_verified !== true || !validEmail(email)) {
      return googleError(res, "google-email");
    }

    let user = await User.findOne({ googleSub: profile.sub });

    if (!user) {
      const profileName = typeof profile.name === "string" ? profile.name.trim() : "";
      const name = (profileName || email.split("@")[0]).slice(0, 80);

      try {
        user = await User.create({
          name,
          email,
          googleSub: profile.sub,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;

        user = await User.findOne({ googleSub: profile.sub });
        if (!user) return googleError(res, "google-email-in-use");
      }
    }

    await startSession(req, user.id);
    return res.redirect(303, "/");
  } catch (error) {
    console.error("Google sign-in failed:", error.code ?? error.name);
    return googleError(res, "google-failed");
  }
});

router.get("/me", async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Sign in to continue." });
  }

  try {
    const user = await User.findById(req.session.userId);
    if (!user) return res.status(401).json({ message: "Sign in to continue." });

    return res.json({ user: publicUser(user) });
  } catch (error) {
    console.error("Could not check session:", error.message);
    return res.status(500).json({ message: "Could not check your session." });
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error("Logout failed:", error.message);
      return res.status(500).json({ message: "Could not log out." });
    }

    res.clearCookie("yatra360.sid", {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
    });

    return res.status(204).end();
  });
});

module.exports = router;