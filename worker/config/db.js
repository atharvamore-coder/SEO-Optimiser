import mongoose from "mongoose";

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is missing");
  }

  await mongoose.connect(uri);
  console.log("Worker MongoDB connected");
}

export default connectDB;
