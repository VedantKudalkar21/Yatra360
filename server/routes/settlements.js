const express = require("express");
const mongoose = require("mongoose");
const Settlement = require("../models/Settlement");
const Trip = require("../models/Trip");

const router = express.Router({ mergeParams: true });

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

    const payments = await Settlement.find({ tripId }).sort({ createdAt: -1 });
    return res.json(payments);
  } catch (error) {
    console.error("Could not load repayments:", error.message);
    return res.status(500).json({ message: "Could not load repayments." });
  }
});

router.post("/", async (req, res) => {
  const { tripId } = req.params;
  const { requestId, fromId, toId, amountPaise } = req.body ?? {};

  if (typeof requestId !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(requestId)) {
    return res.status(400).json({ message: "Provide a valid request ID." });
  }

  if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) {
    return res.status(400).json({ message: "Enter a positive amount in whole paise." });
  }

  if (
    typeof fromId !== "string" ||
    typeof toId !== "string" ||
    !mongoose.isObjectIdOrHexString(fromId) ||
    !mongoose.isObjectIdOrHexString(toId) ||
    fromId.toLowerCase() === toId.toLowerCase()
  ) {
    return res.status(400).json({ message: "Select two different travelers." });
  }

  const senderId = fromId.toLowerCase();
  const recipientId = toId.toLowerCase();

  try {
    const trip = await Trip.findById(tripId).select("members");
    if (!trip) return res.status(404).json({ message: "Trip not found." });

    const memberIds = new Set(trip.members.map((member) => member.id));
    if (!memberIds.has(senderId) || !memberIds.has(recipientId)) {
      return res.status(400).json({ message: "Both travelers must belong to this trip." });
    }

    try {
      const payment = await Settlement.create({
        tripId,
        requestId,
        fromId: senderId,
        toId: recipientId,
        amountPaise,
      });

      return res.status(201).json(payment);
    } catch (error) {
      if (error.code !== 11000) throw error;

      const original = await Settlement.findOne({ tripId, requestId });

      if (
        original &&
        String(original.fromId) === senderId &&
        String(original.toId) === recipientId &&
        original.amountPaise === amountPaise
      ) {
        return res.status(200).json(original);
      }

      return res.status(409).json({
        message: "This request ID was already used for a different repayment.",
      });
    }
  } catch (error) {
    console.error("Could not record repayment:", error.message);
    return res.status(500).json({ message: "Could not record the repayment." });
  }
});

module.exports = router;