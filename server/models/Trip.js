const mongoose = require("mongoose");

const tripSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    viewerIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    inviteCodeHash: {
      type: String,
      select: false,
    },
    inviteExpiresAt: {
      type: Date,
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    destinations: [{ type: String, trim: true }],
    members: [
      {
        name: {
          type: String,
          required: true,
          trim: true,
          maxlength: 80,
        },
      },
    ],
    budgetPaise: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value) => value === null || Number.isSafeInteger(value),
        message: "Budget must be a whole number of paise.",
      },
    },
    startDate: { type: String, default: null },
    endDate: { type: String, default: null },
  },
  { timestamps: true }
);

tripSchema.index({ ownerId: 1, createdAt: -1 });
tripSchema.index({ viewerIds: 1, createdAt: -1 });
tripSchema.index({ inviteCodeHash: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Trip", tripSchema);