require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");
const Trip = require("./models/Trip");

async function seedTrip() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: "yatra360",
      serverSelectionTimeoutMS: 10000,
    });

    const name = "Rajasthan Diaries";
    const existingTrip = await Trip.findOne({ name });
    const trip = existingTrip ?? await Trip.create({
      name,
      destinations: ["Jaipur", "Jodhpur", "Jaisalmer", "Udaipur"],
    });

    console.log(`Trip ready: ${trip.name} (${trip.id})`);
  } finally {
    await mongoose.disconnect();
  }
}

seedTrip().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});