require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");
const Trip = require("./models/Trip");
const User = require("./models/User");

async function main() {
  const args = process.argv.slice(2);
  const listing = args.length === 1 && args[0] === "--list";
  const [tripId, emailArgument] = args;

  if (
    !listing &&
    (args.length !== 2 || !mongoose.isObjectIdOrHexString(tripId) || !emailArgument.trim())
  ) {
    throw new Error(
      "Use node assignTripOwner.js --list or node assignTripOwner.js <tripId> <ownerEmail>"
    );
  }

  if (!process.env.MONGODB_URI) {
    throw new Error("Add MONGODB_URI to server/.env");
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: "yatra360",
      serverSelectionTimeoutMS: 10000,
    });

    if (listing) {
      const unownedTrips = await Trip.find({ ownerId: null })
        .select("name createdAt")
        .sort({ createdAt: -1 })
        .lean();

      if (!unownedTrips.length) {
        console.log("There are no unowned trips.");
        return;
      }

      console.table(
        unownedTrips.map((trip) => ({
          id: String(trip._id),
          name: trip.name,
          createdAt: trip.createdAt,
        }))
      );
      return;
    }

    const email = emailArgument.trim().toLowerCase();
    const user = await User.findOne({ email }).select("name email");

    if (!user) {
      throw new Error("Account not found. Register or sign in with Google first.");
    }

    const trip = await Trip.findOneAndUpdate(
      { _id: tripId, ownerId: null },
      { $set: { ownerId: user._id } },
      { returnDocument: "after", runValidators: true }
    ).select("name");

    if (!trip) {
      throw new Error("Trip not found or it already has an owner.");
    }

    console.log(`Assigned "${trip.name}" to ${user.name} (${user.email}).`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});