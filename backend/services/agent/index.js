import "dotenv/config";

import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import connectDb from "./config/db.js";

const app = express();
const port = process.env.PORT || 8003;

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

app.get("/", (req, res) => {
  res.json({
    message: "Hello from agent",
  });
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

  console.error("Agent service error:", error);

  const status = error.status || error.statusCode || 500;

  return res.status(status).json({
    success: false,
    message:
      status < 500 && error.message ? error.message : "Internal server error",
  });
});

async function startServer() {
  try {
    await connectDb();

    app.listen(port, () => {
      console.log(`Agent Service running on port ${port}`);
    });
  } catch (error) {
    console.error("Failed to start Agent Service:", error);
    process.exit(1);
  }
}

startServer();
