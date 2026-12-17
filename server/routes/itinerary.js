const express = require("express");
const mongoose = require("mongoose");
const ItineraryStop = require("../models/ItineraryStop");
const Trip = require("../models/Trip");

const router = express.Router({ mergeParams: true });
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const statuses = new Set(["planned", "visited", "skipped"]);

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readSchedule(body) {
  return {
    dayNumber: body.dayNumber,
    title: cleanText(body.title),
    place: cleanText(body.place),
    startTime: cleanText(body.startTime),
    endTime: cleanText(body.endTime),
  };
}

function scheduleError({ dayNumber, title, place, startTime, endTime }) {
  if (!Number.isSafeInteger(dayNumber) || dayNumber < 1) {
    return "Enter a day number of 1 or higher.";
  }

  if (!title || title.length > 120 || place.length > 160) {
    return "Enter a title up to 120 characters and a place up to 160 characters.";
  }

  if (
    !timePattern.test(startTime) ||
    (endTime && (!timePattern.test(endTime) || endTime <= startTime))
  ) {
    return "Use 24-hour HH:MM times. The end time must be later on the same day.";
  }

  return "";
}

function matchesSchedule(stop, schedule) {
  return Object.entries(schedule).every(([field, value]) => stop[field] === value);
}

router.use((req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.tripId)) {
    return res.status(400).json({ message: "Invalid trip ID." });
  }

  next();
});

router.get("/", async (req, res) => {
  const { tripId } = req.params;

  try {
    if (!(await Trip.exists({ _id: tripId }))) {
      return res.status(404).json({ message: "Trip not found." });
    }

    const stops = await ItineraryStop.find({ tripId })
      .sort({ dayNumber: 1, startTime: 1, _id: 1 });

    return res.json(stops);
  } catch (error) {
    console.error("Could not load itinerary:", error.message);
    return res.status(500).json({ message: "Could not load the itinerary." });
  }
});

router.post("/", async (req, res) => {
  const { tripId } = req.params;
  const body = req.body ?? {};
  const { requestId } = body;
  const schedule = readSchedule(body);

  if (typeof requestId !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(requestId)) {
    return res.status(400).json({ message: "Provide a valid request ID." });
  }

  const message = scheduleError(schedule);
  if (message) return res.status(400).json({ message });

  try {
    if (!(await Trip.exists({ _id: tripId }))) {
      return res.status(404).json({ message: "Trip not found." });
    }

    try {
      const stop = await ItineraryStop.create({ tripId, requestId, ...schedule });
      return res.status(201).json(stop);
    } catch (error) {
      if (error.code !== 11000) throw error;

      const original = await ItineraryStop.findOne({ tripId, requestId });

      if (original && matchesSchedule(original, schedule)) {
        return res.json(original);
      }

      return res.status(409).json({
        message: "This request ID was already used for a different stop.",
      });
    }
  } catch (error) {
    console.error("Could not add itinerary stop:", error.message);
    return res.status(500).json({ message: "Could not add the stop." });
  }
});

router.patch("/:stopId", async (req, res) => {
  const { tripId, stopId } = req.params;
  const body = req.body ?? {};
  const { expectedVersion } = body;
  const schedule = readSchedule(body);

  if (!mongoose.isObjectIdOrHexString(stopId)) {
    return res.status(400).json({ message: "Invalid stop ID." });
  }

  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    return res.status(400).json({ message: "Open the stop again before editing." });
  }

  const message = scheduleError(schedule);
  if (message) return res.status(400).json({ message });

  const stopFilter = { _id: stopId, tripId };
  const versionFilter = expectedVersion === 0
    ? { $or: [{ __v: 0 }, { __v: { $exists: false } }] }
    : { __v: expectedVersion };

  try {
    const updated = await ItineraryStop.findOneAndUpdate(
      { ...stopFilter, ...versionFilter },
      { $set: schedule, $inc: { __v: 1 } },
      { returnDocument: "after", runValidators: true }
    );

    if (updated) return res.json(updated);

    const latest = await ItineraryStop.findOne(stopFilter);

    if (!latest) {
      return res.status(404).json({ message: "Itinerary stop not found." });
    }

    if (matchesSchedule(latest, schedule)) {
      return res.json(latest);
    }

    return res.status(409).json({
      message: "This stop changed while you were editing. Close the form and reopen Edit stop to get the latest details.",
    });
  } catch (error) {
    console.error("Could not update itinerary stop:", error.message);
    return res.status(500).json({ message: "Could not update the stop." });
  }
});

router.patch("/:stopId/status", async (req, res) => {
  const { tripId, stopId } = req.params;
  const { status } = req.body ?? {};

  if (!mongoose.isObjectIdOrHexString(stopId)) {
    return res.status(400).json({ message: "Invalid stop ID." });
  }

  if (!statuses.has(status)) {
    return res.status(400).json({ message: "Choose planned, visited, or skipped." });
  }

  try {
    const stop = await ItineraryStop.findOneAndUpdate(
      { _id: stopId, tripId },
      { $set: { status } },
      { returnDocument: "after", runValidators: true }
    );

    if (!stop) return res.status(404).json({ message: "Itinerary stop not found." });

    return res.json(stop);
  } catch (error) {
    console.error("Could not update stop status:", error.message);
    return res.status(500).json({ message: "Could not update the stop status." });
  }
});

module.exports = router;