import { useEffect, useState } from "react";
import { Compass, Eye, EyeOff, LogOut, UserRound } from "lucide-react";
import { DestinationPhoto } from "@/components/TripCover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const authUrl = "/api/auth";

const googleErrors = {
  "google-config": "Google sign-in needs the OAuth settings in server/.env.",
  "google-expired": "That Google sign-in attempt expired. Try again.",
  "google-cancelled": "Google sign-in was cancelled.",
  "google-email": "Choose a Google account with a verified email address.",
  "google-email-in-use": "This email already belongs to a Yatra360 account. Use its original sign-in method.",
  "google-failed": "Google sign-in failed. Try again.",
};

function getGoogleError() {
  const code = new URL(window.location.href).searchParams.get("authError");
  return Object.hasOwn(googleErrors, code) ? googleErrors[code] : "";
}

async function postAuth(action, body) {
  const response = await fetch(`${authUrl}/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (response.status === 204) return null;

  const result = await response.json().catch(() => null);

  if (!response.ok || result === null) {
    throw new Error(result?.message ?? "Could not complete the request. Try again.");
  }

  return result;
}

function AuthScreen({ onSignedIn }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [googleMessage, setGoogleMessage] = useState(getGoogleError);

  const isRegistering = mode === "register";
  const PasswordIcon = showPassword ? EyeOff : Eye;

  useEffect(() => {
    const url = new URL(window.location.href);

    if (Object.hasOwn(googleErrors, url.searchParams.get("authError"))) {
      url.searchParams.delete("authError");
      window.history.replaceState(window.history.state, "", url);
    }
  }, []);

  function switchMode() {
    setMode(isRegistering ? "login" : "register");
    setShowPassword(false);
    setError("");
    setMessage("");
    setGoogleMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    const fields = new FormData(event.currentTarget);
    const credentials = {
      email: email.trim(),
      password: String(fields.get("password") ?? ""),
    };

    setSaving(true);
    setError("");
    setMessage("");
    setGoogleMessage("");

    try {
      if (isRegistering) {
        await postAuth("register", {
          ...credentials,
          name: String(fields.get("name") ?? "").trim(),
        });

        setMode("login");
        setShowPassword(false);
        setMessage("Account created. Sign in to open your dashboard.");
        return;
      }

      const result = await postAuth("login", credentials);

      if (!result?.user?.id) {
        throw new Error("The server did not return your account. Try again.");
      }

      onSignedIn(result.user);
    } catch (error) {
      setError(error instanceof TypeError
        ? "Could not reach Express. Check that the server is running."
        : error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-7xl items-center gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10 lg:px-8">
      <div className="relative isolate flex min-h-44 items-end overflow-hidden rounded-3xl bg-[#0B4543] text-white lg:min-h-[36rem]">
        <DestinationPhoto place="Hawa Mahal, Jaipur" hero />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#062F30] via-[#062F30]/70 to-transparent"
        />

        <div className="relative z-10 flex items-center gap-3 p-5 sm:p-7">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15">
            <Compass className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-bold tracking-tight">Yatra360</p>
            <p className="text-sm text-white/85">Hawa Mahal, Jaipur</p>
          </div>
        </div>
      </div>

      <section
        aria-labelledby="auth-heading"
        className="mx-auto w-full max-w-md rounded-3xl border border-border bg-card p-5 sm:p-8"
      >
        <h1 id="auth-heading" className="font-editorial text-5xl leading-none">
          {isRegistering ? "Create your account" : "Welcome back"}
        </h1>

        <button
          type="button"
          disabled={saving}
          onClick={() => window.location.assign(`${authUrl}/google`)}
          className="mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-[4px] border border-[#747775] bg-white px-4 text-sm font-semibold text-[#1F1F1F] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
          style={{ fontFamily: "Roboto, Arial, sans-serif" }}
        >
          <img
            src="https://developers.google.com/static/identity/images/g-logo.png"
            alt=""
            width={18}
            height={18}
          />
          Continue with Google
        </button>

        {googleMessage && (
          <p role="alert" className="mt-3 text-sm text-debit">{googleMessage}</p>
        )}

        <div className="my-5 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
          or use email
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
        </div>

        {message && (
          <p role="status" className="mb-4 rounded-xl bg-success/10 p-3 text-sm text-credit">
            {message}
          </p>
        )}

        <form key={mode} onSubmit={handleSubmit}>
          <fieldset disabled={saving} className="grid min-w-0 gap-4">
            {isRegistering && (
              <label className="grid gap-2 text-sm font-semibold">
                Name
                <Input
                  name="name"
                  autoComplete="name"
                  maxLength={80}
                  required
                  className="h-11 shadow-none"
                />
              </label>
            )}

            <label className="grid gap-2 text-sm font-semibold">
              Email address
              <Input
                name="email"
                type="email"
                autoComplete="username"
                maxLength={254}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-11 shadow-none"
              />
            </label>

            <div className="grid gap-2">
              <label htmlFor="account-password" className="text-sm font-semibold">
                Password
              </label>

              <div className="relative">
                <Input
                  id="account-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isRegistering ? "new-password" : "current-password"}
                  aria-describedby={isRegistering ? "password-hint" : undefined}
                  minLength={isRegistering ? 8 : undefined}
                  maxLength={128}
                  required
                  className="h-11 pr-12 shadow-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-r-md text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <PasswordIcon className="size-4" aria-hidden="true" />
                </button>
              </div>

              {isRegistering && (
                <p id="password-hint" className="text-xs text-muted-foreground">
                  Use at least 8 characters.
                </p>
              )}
            </div>

            {error && <p role="alert" className="text-sm text-debit">{error}</p>}

            <Button type="submit" className="h-11 w-full rounded-xl font-bold shadow-none">
              {saving
                ? isRegistering ? "Creating account…" : "Signing in…"
                : isRegistering ? "Create account" : "Sign in"}
            </Button>
          </fieldset>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-x-1.5 text-sm">
          <span className="text-muted-foreground">
            {isRegistering ? "Already have an account?" : "New to Yatra360?"}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={switchMode}
            className="min-h-11 cursor-pointer font-bold text-primary underline underline-offset-4 disabled:opacity-50"
          >
            {isRegistering ? "Sign in" : "Create an account"}
          </button>
        </div>
      </section>
    </main>
  );
}

export default function AuthGate({ children }) {
  const [user, setUser] = useState(undefined);
  const [sessionError, setSessionError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function checkSession() {
      try {
        const response = await fetch(`${authUrl}/me`, {
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          setUser(null);
          return;
        }

        if (!response.ok) throw new Error("Session check failed");

        const result = await response.json();
        if (!result?.user?.id) throw new Error("Invalid session response");

        if (!controller.signal.aborted) setUser(result.user);
      } catch {
        if (!controller.signal.aborted) {
          setSessionError("Could not check your session. Check that Express is running.");
        }
      }
    }

    checkSession();
    return () => controller.abort();
  }, [attempt]);

  async function signOut() {
    if (signingOut) return;

    setSigningOut(true);
    setLogoutError("");

    try {
      await postAuth("logout", {});
      setUser(null);
    } catch (error) {
      setLogoutError(error.message);
    } finally {
      setSigningOut(false);
    }
  }

  if (user === undefined) {
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center">
          <h1 className="font-editorial text-4xl text-primary">Yatra360</h1>

          {sessionError ? (
            <>
              <p role="alert" className="mt-3 text-sm text-debit">{sessionError}</p>
              <Button
                type="button"
                onClick={() => {
                  setSessionError("");
                  setAttempt((current) => current + 1);
                }}
                className="mt-4 h-11 shadow-none"
              >
                Try again
              </Button>
            </>
          ) : (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              Checking your session…
            </p>
          )}
        </div>
      </main>
    );
  }

  if (user === null) return <AuthScreen onSignedIn={setUser} />;

  return (
    <>
      <div className="border-b border-border bg-card">
        <div className="mx-auto flex min-h-12 max-w-7xl items-center justify-end gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            <UserRound className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate" title={user.email}>{user.name}</span>
          </div>

          <Button
            type="button"
            variant="ghost"
            disabled={signingOut}
            onClick={signOut}
            className="h-11 shrink-0 text-muted-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign out"}
          </Button>
        </div>

        {logoutError && (
          <p role="alert" className="mx-auto max-w-7xl px-4 pb-3 text-right text-sm text-debit sm:px-6">
            {logoutError}
          </p>
        )}
      </div>

      {children}
    </>
  );
}