const mongoose = require("mongoose");

const itineraryStopSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: "Trip", required: true },
    requestId: { type: String, required: true },
    dayNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    place: { type: String, trim: true, maxlength: 160, default: "" },
    startTime: { type: String, required: true },
    endTime: { type: String, default: "" },
    status: {
      type: String,
      enum: ["planned", "visited", "skipped"],
      default: "planned",
    },
  },
  { timestamps: true }
);

itineraryStopSchema.index({ tripId: 1, requestId: 1 }, { unique: true });
itineraryStopSchema.index({ tripId: 1, dayNumber: 1, startTime: 1, _id: 1 });

module.exports = mongoose.model("ItineraryStop", itineraryStopSchema);