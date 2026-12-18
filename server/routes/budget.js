const express = require("express");
const Trip = require("../models/Trip");
const Expense = require("../models/Expense");

const router = express.Router({ mergeParams: true });

router.get("/", async (req, res) => {
  const { tripId } = req.params;

  try {
    const trip = await Trip.findById(tripId).select("budgetPaise").lean();

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    const expenses = await Expense.find({ tripId, deletedAt: null })
      .select("amountPaise -_id")
      .lean();

    const spent = expenses.reduce(
      (total, expense) => total + BigInt(expense.amountPaise),
      0n
    );

    const budget = trip.budgetPaise ?? null;
    const remaining = budget === null ? null : BigInt(budget) - spent;

    let status = "unset";

    if (remaining !== null) {
      status = remaining < 0n ? "over" : remaining === 0n ? "at-limit" : "under";
    }

    return res.json({
      budgetPaise: budget,
      spentPaise: spent.toString(),
      remainingPaise: remaining?.toString() ?? null,
      status,
    });
  } catch (error) {
    console.error("Could not load budget:", error.message);
    return res.status(500).json({ message: "Could not load the trip budget." });
  }
});

router.put("/", async (req, res) => {
  if (!req.is("application/json")) {
    return res.status(415).json({ message: "Send an application/json request body." });
  }

  const { budgetPaise } = req.body ?? {};

  if (
    budgetPaise !== null &&
    (!Number.isSafeInteger(budgetPaise) || budgetPaise < 1)
  ) {
    return res.status(400).json({
      message: "Enter a positive budget in whole paise, or use null to clear it.",
    });
  }

  try {
    const trip = await Trip.findOneAndUpdate(
      { _id: req.params.tripId, ownerId: req.session.userId },
      { $set: { budgetPaise } },
      { returnDocument: "after", runValidators: true }
    )
      .select("budgetPaise")
      .lean();

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    return res.json({ budgetPaise: trip.budgetPaise ?? null });
  } catch (error) {
    console.error("Could not save budget:", error.message);
    return res.status(500).json({ message: "Could not save the trip budget." });
  }
});

module.exports = router;