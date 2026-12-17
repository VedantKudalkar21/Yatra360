const mongoose = require("mongoose");

const settlementSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: "Trip", required: true },
    requestId: { type: String, required: true },
    fromId: { type: mongoose.Schema.Types.ObjectId, required: true },
    toId: { type: mongoose.Schema.Types.ObjectId, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
  },
  { timestamps: true }
);

settlementSchema.index({ tripId: 1, requestId: 1 }, { unique: true });
settlementSchema.index({ tripId: 1, createdAt: -1 });

module.exports = mongoose.model("Settlement", settlementSchema);