const mongoose = require("mongoose");

const categories = ["travel", "stay", "food", "activities", "other"];
const splitMethods = ["equal", "custom", "percentage", "shares"];

const shareSchema = new mongoose.Schema(
  {
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
    sharePaise: { type: Number, required: true, min: 0 },
    weight: { type: Number, min: 1 },
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Trip",
      required: true,
    },
    requestId: { type: String, required: true },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: categories, default: "other", required: true },
    splitMethod: {
      type: String,
      enum: splitMethods,
      default: "equal",
      required: true,
    },
    amountPaise: { type: Number, required: true, min: 1 },
    paidBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    shares: { type: [shareSchema], required: true },
    deletedAt: { type: Date, select: false },
  },
  { timestamps: true }
);

expenseSchema.statics.isCategory = function (value) {
  return categories.includes(value);
};

expenseSchema.statics.isSplitMethod = function (value) {
  return splitMethods.includes(value);
};

expenseSchema.index({ tripId: 1, requestId: 1 }, { unique: true });
expenseSchema.index({ tripId: 1, createdAt: -1 });

module.exports = mongoose.model("Expense", expenseSchema);