import "dotenv/config";

import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import authRouter from "./routes/auth.route.js";
import connectDB from "./config/db.js";
import "../../shared/redis/redis.js";

const app = express();
const PORT = process.env.PORT || 5001;

const isProduction = process.env.NODE_ENV === "production";

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, "");

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map(normalizeOrigin)
  .filter(Boolean);

const isLocalOrigin = (origin) => {
  try {
    const { hostname } = new URL(origin);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
};

app.set("trust proxy", 1);
app.use(express.json());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = normalizeOrigin(origin);
      const isAllowed =
        allowedOrigins.includes(normalizedOrigin) ||
        (!isProduction && isLocalOrigin(normalizedOrigin));

      return callback(null, isAllowed);
    },
    credentials: true,
  })
);

app.use(cookieParser());

// Auth routes
app.use("/auth", authRouter);

// Health check
app.get("/", (req, res) => {
  res.json({ message: "Auth Service is running" });
});

// JSON 404 + error handlers
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error("Auth service error:", error);

  const status = error.status || error.statusCode || 500;

  return res.status(status).json({
    success: false,
    message:
      status < 500 && error.message ? error.message : "Internal server error",
  });
});

async function startServer() {
  try {
    const HOST =
      process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");

    // Start listening synchronously so Vercel's Express preset can capture the
    // app handler. Mongoose buffers queries until the connection completes.
    app.listen(PORT, HOST, () => {
      console.log(`Auth Service running on http://${HOST}:${PORT}`);
    });

    await connectDB();
  } catch (error) {
    console.error("Failed to start Auth Service:", error);
    process.exit(1);
  }
}

startServer();
