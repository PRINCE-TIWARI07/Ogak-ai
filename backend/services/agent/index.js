import "dotenv/config";

import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";

import connectDb from "./config/db.js";
import agentRouter from "./routes/agent.routes.js";
import redis from "../../shared/redis/redis.js";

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

app.use(express.json({ limit: "1mb" }));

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

// Agent + memory APIs. The gateway injects x-user-id after authentication.
app.use("/agent", agentRouter);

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

  const status = Number(error.status || error.statusCode) || 500;

  if (status >= 500) {
    console.error("Agent service error:", error);
  }

  return res.status(status).json({
    success: false,
    message:
      status < 500 && error.message
        ? error.message
        : "Internal server error",
  });
});

async function startServer() {
  try {
    const host = process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");

    // Start listening synchronously so Vercel's Express preset can capture the
    // app handler. Mongoose buffers queries until the connection completes.
    const server = app.listen(port, host, () => {
      console.log(`Agent Service running on http://${host}:${port}`);
    });

    const shutdown = async (signal) => {
      console.log(`Agent Service shutting down (${signal})`);

      server.close(async () => {
        try {
          await mongoose.disconnect();
          await redis.quit();
        } catch (error) {
          console.error("Shutdown cleanup failed:", error.message);
        }

        process.exit(0);
      });
    };

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));

    await connectDb();
  } catch (error) {
    console.error("Failed to start Agent Service:", error);
    process.exit(1);
  }
}

startServer();
