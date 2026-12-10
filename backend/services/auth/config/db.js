import mongoose from "mongoose";

const connectDb = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URL);
    console.log("db connected");
  } catch (error) {
    console.error(`db error: ${error.message}`);
    // Rethrow so the service fails fast instead of starting without a database
    // (which used to surface later as random "Internal server error" responses).
    throw error;
  }
};

export default connectDb;
