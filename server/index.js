require("dotenv").config({ quiet: true });

const express = require("express");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const mongoose = require("mongoose");
const path = require("node:path");
const { createHash, randomBytes } = require("node:crypto");

const Trip = require("./models/Trip");
const Expense = require("./models/Expense");
const Settlement = require("./models/Settlement");
const ItineraryStop = require("./models/ItineraryStop");
const TripLocation = require("./models/TripLocation");
const User = require("./models/User");

const authRoutes = require("./routes/auth");
const expenseRoutes = require("./routes/expenses");
const settlementRoutes = require("./routes/settlements");
const itineraryRoutes = require("./routes/itinerary");
const locationRoutes = require("./routes/locations");
const budgetRoutes = require("./routes/budget");

const app = express();
const tripRoutes = express.Router();

const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 5000);
const databaseName = "yatra360";
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const inviteLifetime = 24 * 60 * 60 * 1000;
const tripFields = "name destinations members ownerId startDate endDate";

if (isProduction) {
  app.set("trust proxy", 1);
}

app.use(express.json());

app.get("/api/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  return res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "unavailable",
    database: connected ? "connected" : "disconnected",
  });
});

function hashInviteCode(code) {
  return createHash("sha256").update(code).digest("hex");
}

function tripResponse(trip, userId) {
  return {
    _id: trip._id,
    name: trip.name,
    destinations: trip.destinations,
    members: trip.members,
    startDate: trip.startDate ?? null,
    endDate: trip.endDate ?? null,
    accessRole: String(trip.ownerId) === userId ? "owner" : "viewer",
  };
}

function validCalendarDate(value) {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function accessibleTrips(userId) {
  return { $or: [{ ownerId: userId }, { viewerIds: userId }] };
}

function requireSignedIn(req, res, next) {
  res.set("Cache-Control", "private, no-store");

  if (!mongoose.isObjectIdOrHexString(req.session?.userId)) {
    return res.status(401).json({ message: "Sign in to continue." });
  }

  next();
}

function requireJson(req, res, next) {
  if (!req.is("application/json")) {
    return res.status(415).json({ message: "Send an application/json request body." });
  }

  next();
}

async function requireTripAccess(req, res, next) {
  const { tripId } = req.params;
  const { userId } = req.session;

  if (!mongoose.isObjectIdOrHexString(tripId)) {
    return res.status(400).json({ message: "Invalid trip ID." });
  }

  try {
    const trip = await Trip.findOne({
      _id: tripId,
      ...accessibleTrips(userId),
    }).select("ownerId");

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    const isRead = req.method === "GET" || req.method === "HEAD";
    const isOwner = String(trip.ownerId) === userId;

    if (!isRead && !isOwner) {
      return res.status(403).json({
        message: "Only the trip owner can make changes.",
      });
    }

    next();
  } catch (error) {
    console.error("Could not check trip access:", error.message);
    return res.status(500).json({ message: "Could not check trip access." });
  }
}

tripRoutes.use(requireSignedIn);

tripRoutes.get("/", async (req, res) => {
  const { userId } = req.session;

  try {
    const trips = await Trip.find(accessibleTrips(userId))
      .select(tripFields)
      .sort({ createdAt: -1 });

    return res.json(trips.map((trip) => tripResponse(trip, userId)));
  } catch (error) {
    console.error("Could not load trips:", error.message);
    return res.status(500).json({ message: "Could not load trips." });
  }
});

tripRoutes.post("/", async (req, res) => {
  const { name, destinations } = req.body ?? {};
  const { userId } = req.session;

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Enter a trip name." });
  }

  if (
    !Array.isArray(destinations) ||
    destinations.length === 0 ||
    destinations.some((city) => typeof city !== "string" || !city.trim())
  ) {
    return res.status(400).json({
      message: "Enter at least one destination. City names cannot be blank.",
    });
  }

  try {
    const trip = await Trip.create({ ownerId: userId, name, destinations });
    return res.status(201).json(tripResponse(trip, userId));
  } catch (error) {
    console.error("Could not create trip:", error.message);
    return res.status(500).json({ message: "Could not create trip." });
  }
});

tripRoutes.post("/join", requireJson, async (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  const { userId } = req.session;

  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) {
    return res.status(400).json({ message: "Enter a valid trip invite code." });
  }

  try {
    const trip = await Trip.findOneAndUpdate(
      {
        inviteCodeHash: hashInviteCode(code),
        inviteExpiresAt: { $gt: new Date() },
        ownerId: { $ne: userId },
        viewerIds: { $ne: userId },
      },
      {
        $addToSet: { viewerIds: userId },
        $unset: { inviteCodeHash: "", inviteExpiresAt: "" },
      },
      { returnDocument: "after", runValidators: true }
    ).select(tripFields);

    if (!trip) {
      return res.status(404).json({
        message: "This invite cannot be used. It may be expired, already used, or for a trip you already have.",
      });
    }

    return res.json(tripResponse(trip, userId));
  } catch (error) {
    console.error("Could not join trip:", error.message);
    return res.status(500).json({ message: "Could not join the trip." });
  }
});

tripRoutes.use("/:tripId/locations", locationRoutes);
tripRoutes.use("/:tripId", requireTripAccess);
tripRoutes.use("/:tripId/budget", budgetRoutes);

tripRoutes.get("/:tripId/dates", async (req, res) => {
  const { tripId } = req.params;

  try {
    const trip = await Trip.findById(tripId).select("startDate endDate").lean();

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    return res.json({
      startDate: trip.startDate ?? null,
      endDate: trip.endDate ?? null,
    });
  } catch (error) {
    console.error("Could not load trip dates:", error.message);
    return res.status(500).json({ message: "Could not load trip dates." });
  }
});

tripRoutes.put("/:tripId/dates", requireJson, async (req, res) => {
  const { tripId } = req.params;
  const { userId } = req.session;
  const { startDate, endDate } = req.body ?? {};

  if (
    (startDate !== null && !validCalendarDate(startDate)) ||
    (endDate !== null && !validCalendarDate(endDate))
  ) {
    return res.status(400).json({
      message: "Provide each date as YYYY-MM-DD or null.",
    });
  }

  if (endDate && (!startDate || endDate < startDate)) {
    return res.status(400).json({
      message: "Choose a start date and an end date on or after it.",
    });
  }

  try {
    const trip = await Trip.findOneAndUpdate(
      { _id: tripId, ownerId: userId },
      { $set: { startDate, endDate } },
      { returnDocument: "after", runValidators: true }
    ).select(tripFields);

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    return res.json(tripResponse(trip, userId));
  } catch (error) {
    console.error("Could not save trip dates:", error.message);
    return res.status(500).json({ message: "Could not save trip dates." });
  }
});

tripRoutes.post("/:tripId/invite", requireJson, async (req, res) => {
  const { tripId } = req.params;
  const { userId } = req.session;
  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + inviteLifetime);

  try {
    const result = await Trip.updateOne(
      { _id: tripId, ownerId: userId },
      {
        $set: {
          inviteCodeHash: hashInviteCode(code),
          inviteExpiresAt: expiresAt,
        },
      }
    );

    if (!result.matchedCount) {
      return res.status(404).json({ message: "Trip not found." });
    }

    return res.status(201).json({ code, expiresAt });
  } catch (error) {
    console.error("Could not create trip invite:", error.message);
    return res.status(500).json({ message: "Could not create the invite." });
  }
});

tripRoutes.post("/:tripId/members", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const { userId } = req.session;

  if (!name || name.length > 80) {
    return res.status(400).json({
      message: "Enter a member name between 1 and 80 characters.",
    });
  }

  const tripFilter = { _id: req.params.tripId, ownerId: userId };

  try {
    const trip = await Trip.findOneAndUpdate(
      { ...tripFilter, "members.name": { $ne: name } },
      { $push: { members: { name } } },
      { returnDocument: "after", runValidators: true }
    ).select(tripFields);

    if (trip) return res.status(201).json(tripResponse(trip, userId));

    if (!(await Trip.exists(tripFilter))) {
      return res.status(404).json({ message: "Trip not found." });
    }

    return res.status(409).json({
      message: "A member with this name is already on the trip.",
    });
  } catch (error) {
    console.error("Could not add member:", error.message);
    return res.status(500).json({ message: "Could not add the member." });
  }
});

tripRoutes.use("/:tripId/expenses", expenseRoutes);
tripRoutes.use("/:tripId/settlements", settlementRoutes);
tripRoutes.use("/:tripId/itinerary", itineraryRoutes);

async function startServer() {
  if (!process.env.MONGODB_URI) {
    throw new Error("Set the MONGODB_URI environment variable.");
  }

  const secret = process.env.SESSION_SECRET;

  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("Set SESSION_SECRET to a generated value of at least 32 bytes.");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: databaseName,
    serverSelectionTimeoutMS: 10000,
  });

  await Promise.all([
    Trip.init(),
    Expense.init(),
    Settlement.init(),
    ItineraryStop.init(),
    TripLocation.init(),
    User.init(),
  ]);

  const sessionMiddleware = session({
    name: "yatra360.sid",
    secret,
    store: MongoStore.create({
      client: mongoose.connection.getClient(),
      dbName: databaseName,
      collectionName: "sessions",
    }),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      maxAge: sessionLifetime,
    },
  });

  app.use("/api/auth", sessionMiddleware, authRoutes);
  app.use("/api/trips", sessionMiddleware, tripRoutes);

  if (isProduction) {
    const clientDist = path.resolve(__dirname, "../client/dist");

    app.use(express.static(clientDist));

    app.get(/^\/(?!api(?:\/|$)|assets(?:\/|$)).*/i, (_req, res) => {
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  app.listen(Number(process.env.PORT || 10000), "0.0.0.0", () => {
  console.log(`Yatra360 is listening on port ${process.env.PORT || 10000}`);
  });
}

startServer().catch(async (error) => {
  console.error("Startup failed:", error.message);
  process.exitCode = 1;
  await mongoose.disconnect();
});