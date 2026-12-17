const mongoose = require("mongoose");

const positionSchema = new mongoose.Schema(
  {
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    accuracy: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const tripLocationSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: "Trip", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    shareId: { type: String, required: true, select: false },
    lastSequence: { type: Number, required: true, default: 0 },
    position: { type: positionSchema },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

tripLocationSchema.index({ tripId: 1, userId: 1 }, { unique: true });
tripLocationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("TripLocation", tripLocationSchema);