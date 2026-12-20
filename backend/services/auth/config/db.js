import mongoose from "mongoose";

const connectDb = async () => {
  try {
    // Vercel deployment can give each service its own database URL. Local
    // development keeps using the single MONGODB_URL from .env.
    const uri = process.env.AUTH_MONGODB_URL || process.env.MONGODB_URL;

    if (!uri) {
      throw new Error("AUTH_MONGODB_URL (or MONGODB_URL) is not configured");
    }

    await mongoose.connect(uri);
    console.log("db connected");
  } catch (error) {
    console.error(`db error: ${error.message}`);
    // Rethrow so the service fails fast instead of starting without a database
    // (which used to surface later as random "Internal server error" responses).
    throw error;
  }
};

export default connectDb;
