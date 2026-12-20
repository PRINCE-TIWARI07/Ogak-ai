import mongoose from "mongoose";

// Serverless cold starts can occasionally time out the first Atlas connection
// (DNS/SRV or TLS setup). Retry a few times before failing the invocation.
const CONNECT_ATTEMPTS = 3;
const SERVER_SELECTION_TIMEOUT_MS = 15_000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connectDb = async () => {
  // Vercel deployment can give each service its own database URL. Local
  // development keeps using the single MONGODB_URL from .env.
  const uri = process.env.AUTH_MONGODB_URL || process.env.MONGODB_URL;

  if (!uri) {
    throw new Error("AUTH_MONGODB_URL (or MONGODB_URL) is not configured");
  }

  let lastError;

  for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt += 1) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
      });
      console.log("db connected");
      return;
    } catch (error) {
      lastError = error;
      console.error(
        `db error (attempt ${attempt}/${CONNECT_ATTEMPTS}): ${error.message}`
      );

      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect().catch(() => {});
      }

      if (attempt < CONNECT_ATTEMPTS) {
        await wait(attempt * 1000);
      }
    }
  }

  // Rethrow so the service fails instead of serving requests without a
  // database (which used to surface later as random "Internal server error"
  // responses).
  throw lastError;
};

export default connectDb;
