const express = require("express");
const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");

const Trip = require("../models/Trip");
const TripLocation = require("../models/TripLocation");

const router = express.Router({ mergeParams: true });
const locationLifetime = 90 * 1000;
const shareIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function newExpiry() {
  return new Date(Date.now() + locationLifetime);
}

function validShareId(value) {
  return typeof value === "string" && shareIdPattern.test(value);
}

router.use(async (req, res, next) => {
  const { tripId } = req.params;
  const { userId } = req.session;

  if (!mongoose.isObjectIdOrHexString(tripId)) {
    return res.status(400).json({ message: "Invalid trip ID." });
  }

  try {
    const trip = await Trip.findOne({
      _id: tripId,
      $or: [{ ownerId: userId }, { viewerIds: userId }],
    })
      .select("ownerId viewerIds")
      .lean();

    if (!trip) return res.status(404).json({ message: "Trip not found." });

    res.locals.locationMemberIds = [trip.ownerId, ...(trip.viewerIds ?? [])];
    next();
  } catch (error) {
    console.error("Could not check location access:", error.message);
    return res.status(500).json({ message: "Could not check location access." });
  }
});

function requireJson(req, res, next) {
  if (!req.is("application/json")) {
    return res.status(415).json({ message: "Send an application/json request body." });
  }

  next();
}

router.get("/", async (req, res) => {
  try {
    const locations = await TripLocation.find({
      tripId: req.params.tripId,
      userId: { $in: res.locals.locationMemberIds },
      expiresAt: { $gt: new Date() },
      position: { $exists: true },
    })
      .select("userId position updatedAt expiresAt")
      .populate("userId", "name")
      .lean();

    return res.json(
      locations
        .filter((location) => location.userId && location.position)
        .map((location) => ({
          userId: location.userId._id,
          name: location.userId.name,
          isYou: String(location.userId._id) === req.session.userId,
          position: location.position,
          updatedAt: location.updatedAt,
          expiresAt: location.expiresAt,
        }))
    );
  } catch (error) {
    console.error("Could not load trip locations:", error.message);
    return res.status(500).json({ message: "Could not load trip locations." });
  }
});

router.post("/start", requireJson, async (req, res) => {
  const filter = { tripId: req.params.tripId, userId: req.session.userId };
  const shareId = randomUUID();
  const expiresAt = newExpiry();

  const update = {
    $set: { shareId, expiresAt, lastSequence: 0 },
    $unset: { position: "" },
  };

  try {
    try {
      await TripLocation.updateOne(filter, update, { upsert: true, runValidators: true });
    } catch (error) {
      if (error.code !== 11000) throw error;

      const retry = await TripLocation.updateOne(filter, update, { runValidators: true });
      if (!retry.matchedCount) throw error;
    }

    return res.status(201).json({ shareId, expiresAt });
  } catch (error) {
    console.error("Could not start location sharing:", error.message);
    return res.status(500).json({ message: "Could not start location sharing." });
  }
});

router.patch("/", requireJson, async (req, res) => {
  const { shareId, sequence, latitude, longitude, accuracy } = req.body ?? {};

  if (!validShareId(shareId) || !Number.isSafeInteger(sequence) || sequence < 1) {
    return res.status(400).json({ message: "Provide a valid sharing session and update number." });
  }

  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    !Number.isFinite(accuracy) || accuracy < 0
  ) {
    return res.status(400).json({ message: "Provide valid location coordinates and accuracy." });
  }

  const filter = {
    tripId: req.params.tripId,
    userId: req.session.userId,
    shareId,
    expiresAt: { $gt: new Date() },
  };

  try {
    const result = await TripLocation.updateOne(
      { ...filter, lastSequence: { $lt: sequence } },
      {
        $set: {
          position: { latitude, longitude, accuracy },
          lastSequence: sequence,
          expiresAt: newExpiry(),
        },
      },
      { runValidators: true }
    );

    if (result.matchedCount) return res.status(204).end();

    // A retry of an accepted update succeeds without replacing a newer pin.
    if (await TripLocation.exists({
      ...filter,
      expiresAt: { $gt: new Date() },
      lastSequence: { $gte: sequence },
    })) {
      return res.status(204).end();
    }

    return res.status(409).json({
      message: "This location-sharing session has ended. Start sharing again.",
    });
  } catch (error) {
    console.error("Could not update trip location:", error.message);
    return res.status(500).json({ message: "Could not update your location." });
  }
});

router.delete("/", requireJson, async (req, res) => {
  const { shareId } = req.body ?? {};

  if (!validShareId(shareId)) {
    return res.status(400).json({ message: "Provide a valid sharing session." });
  }

  try {
    await TripLocation.deleteOne({
      tripId: req.params.tripId,
      userId: req.session.userId,
      shareId,
    });

    return res.status(204).end();
  } catch (error) {
    console.error("Could not stop location sharing:", error.message);
    return res.status(500).json({ message: "Could not stop sharing your location." });
  }
});

module.exports = router;