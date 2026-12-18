const express = require("express");
const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const Trip = require("../models/Trip");

const router = express.Router({ mergeParams: true });

const splitErrors = {
  custom: "Enter a positive share for each selected traveler. Shares must add up to the expense total.",
  percentage: "Enter a positive percentage for each selected traveler. Percentages must total 100%.",
  shares: "Enter a positive whole-number weight for each selected traveler.",
};

function allocateWeighted(amountPaise, splitIds, values, totalWeight) {
  const total = BigInt(amountPaise);
  let unallocated = total;

  const shares = splitIds.map((memberId) => {
    const weight = values.get(memberId);
    const numerator = total * BigInt(weight);
    const quotient = numerator / totalWeight;

    unallocated -= quotient;

    return {
      memberId,
      weight,
      sharePaise: Number(quotient),
      remainder: numerator % totalWeight,
    };
  });

  const byRemainder = [...shares].sort((a, b) => {
    if (a.remainder === b.remainder) return 0;
    return a.remainder > b.remainder ? -1 : 1;
  });

  for (let index = 0; index < Number(unallocated); index += 1) {
    byRemainder[index].sharePaise += 1;
  }

  return shares.map(({ memberId, weight, sharePaise }) => ({
    memberId,
    weight,
    sharePaise,
  }));
}

function buildShares(amountPaise, splitIds, splitMethod, entries) {
  if (splitMethod === "equal") {
    const remainder = amountPaise % splitIds.length;
    const base = (amountPaise - remainder) / splitIds.length;

    return splitIds.map((memberId, index) => ({
      memberId,
      sharePaise: base + (index < remainder ? 1 : 0),
    }));
  }

  if (!Array.isArray(entries) || entries.length !== splitIds.length) {
    return null;
  }

  const allowed = new Set(splitIds);
  const values = new Map();
  let total = 0n;

  for (const entry of entries) {
    const memberId =
      typeof entry?.memberId === "string" ? entry.memberId.toLowerCase() : "";

    const value = splitMethod === "custom" ? entry?.sharePaise : entry?.weight;

    if (
      !allowed.has(memberId) ||
      values.has(memberId) ||
      !Number.isSafeInteger(value) ||
      value < 1
    ) {
      return null;
    }

    values.set(memberId, value);
    total += BigInt(value);
  }

  if (splitMethod === "custom") {
    if (total !== BigInt(amountPaise)) return null;

    return splitIds.map((memberId) => ({
      memberId,
      sharePaise: values.get(memberId),
    }));
  }

  if (splitMethod === "percentage" && total !== 10000n) return null;

  return allocateWeighted(amountPaise, splitIds, values, total);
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

    const expenses = await Expense.find({ tripId, deletedAt: null }).sort({ createdAt: -1 });
    return res.json(expenses);
  } catch (error) {
    console.error("Could not load expenses:", error.message);
    return res.status(500).json({ message: "Could not load expenses." });
  }
});

router.delete("/:expenseId", async (req, res) => {
  const { tripId, expenseId } = req.params;

  if (!mongoose.isObjectIdOrHexString(expenseId)) {
    return res.status(400).json({ message: "Invalid expense ID." });
  }

  try {
    await Expense.updateOne(
      { _id: expenseId, tripId, deletedAt: null },
      { $set: { deletedAt: new Date() } }
    );

    return res.status(204).end();
  } catch (error) {
    console.error("Could not delete expense:", error.message);
    return res.status(500).json({ message: "Could not delete the expense." });
  }
});

router.post("/", async (req, res) => {
  const { tripId } = req.params;
  const {
    requestId,
    amountPaise,
    paidBy,
    participantIds,
    category = "other",
    splitMethod = "equal",
    customShares,
    weightedShares,
  } = req.body ?? {};

  const description =
    typeof req.body?.description === "string" ? req.body.description.trim() : "";

  if (!description || description.length > 120) {
    return res.status(400).json({
      message: "Enter a description of 1–120 characters.",
    });
  }

  if (!Expense.isCategory(category)) {
    return res.status(400).json({ message: "Choose a valid expense category." });
  }

  if (!Expense.isSplitMethod(splitMethod)) {
    return res.status(400).json({ message: "Choose a valid split method." });
  }

  if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) {
    return res.status(400).json({ message: "Enter a positive amount in whole paise." });
  }

  if (typeof requestId !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(requestId)) {
    return res.status(400).json({ message: "Provide a valid request ID." });
  }

  if (
    typeof paidBy !== "string" ||
    !mongoose.isObjectIdOrHexString(paidBy) ||
    !Array.isArray(participantIds) ||
    participantIds.length === 0 ||
    participantIds.some(
      (id) => typeof id !== "string" || !mongoose.isObjectIdOrHexString(id)
    )
  ) {
    return res.status(400).json({
      message: "Select a payer and at least one traveler.",
    });
  }

  const payerId = paidBy.toLowerCase();
  const selectedIds = new Set(participantIds.map((id) => id.toLowerCase()));

  if (selectedIds.size !== participantIds.length) {
    return res.status(400).json({ message: "Select each traveler only once." });
  }

  try {
    const trip = await Trip.findById(tripId).select("members");

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    const memberIds = trip.members.map((member) => member.id);
    const splitIds = memberIds.filter((id) => selectedIds.has(id));

    if (!memberIds.includes(payerId) || splitIds.length !== selectedIds.size) {
      return res.status(400).json({
        message: "The payer and all selected travelers must belong to this trip.",
      });
    }

    const entries = splitMethod === "custom" ? customShares : weightedShares;
    const shares = buildShares(amountPaise, splitIds, splitMethod, entries);

    if (!shares) {
      return res.status(400).json({
        message: splitErrors[splitMethod] ?? "Check the expense split.",
      });
    }

    try {
      const expense = await Expense.create({
        tripId,
        requestId,
        description,
        category,
        splitMethod,
        amountPaise,
        paidBy: payerId,
        shares,
      });

      return res.status(201).json(expense);
    } catch (error) {
      if (error.code !== 11000) throw error;

      const original = await Expense.findOne({ tripId, requestId }).select("+deletedAt");

      if (original?.deletedAt) {
        return res.status(409).json({
          message: "This expense was deleted. Start a new expense to record a replacement.",
        });
      }

      const sameExpense =
        original &&
        original.description === description &&
        (original.category ?? "other") === category &&
        (original.splitMethod ?? "equal") === splitMethod &&
        original.amountPaise === amountPaise &&
        String(original.paidBy) === payerId &&
        original.shares.length === shares.length &&
        original.shares.every(
          (share, index) =>
            String(share.memberId) === shares[index].memberId &&
            share.sharePaise === shares[index].sharePaise &&
            share.weight === shares[index].weight
        );

      if (sameExpense) {
        const expense = original.toObject();
        delete expense.deletedAt;
        return res.status(200).json(expense);
      }

      return res.status(409).json({
        message: "This request ID was already used for a different expense.",
      });
    }
  } catch (error) {
    console.error("Could not save expense:", error.message);
    return res.status(500).json({ message: "Could not save the expense." });
  }
});

module.exports = router;