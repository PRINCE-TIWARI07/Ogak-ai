import "dotenv/config";

import express from "express";
import proxy from "express-http-proxy";
import cors from "cors";
import cookieParser from "cookie-parser";

import protect from "./middleware/auth.middleware.js";
import { getCurrentUser } from "./controllers/user.controller.js";
import { proxyWithHeader } from "./utils/proxyWithHeader.js";

const port = process.env.PORT || 8000;
const app = express();

// On Vercel the service URLs are injected by service bindings (…_URL). Locally
// they come from .env (AUTH_SERVICE, CHAT_SERVICE, AGENT_SERVICE).
const authServiceUrl =
  process.env.AUTH_SERVICE_URL || process.env.AUTH_SERVICE;
const chatServiceUrl =
  process.env.CHAT_SERVICE_URL || process.env.CHAT_SERVICE;
const agentServiceUrl =
  process.env.AGENT_SERVICE_URL || process.env.AGENT_SERVICE;

if (!authServiceUrl || !chatServiceUrl || !agentServiceUrl) {
  throw new Error(
    "Missing service URLs. Set AUTH_SERVICE, CHAT_SERVICE and AGENT_SERVICE " +
      "(locally) or use Vercel service bindings (AUTH_SERVICE_URL, " +
      "CHAT_SERVICE_URL, AGENT_SERVICE_URL)."
  );
}

const isProduction = process.env.NODE_ENV === "production";

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, "");

const allowedOrigins = (
  process.env.FRONTEND_URL || "http://localhost:5173"
)
  .split(",")
  .map(normalizeOrigin)
  .filter(Boolean);

// In development Vite may fall back to another port (5174, 5175, ...) or be
// opened through 127.0.0.1. Treat every local origin as allowed so a port
// change never turns into a generic "500 Internal Server Error".
const isLocalOrigin = (origin) => {
  try {
    const { hostname } = new URL(origin);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
};

// 1. CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      // Requests without an Origin header (curl, server-to-server) are fine.
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = normalizeOrigin(origin);
      const isAllowed =
        allowedOrigins.includes(normalizedOrigin) ||
        (!isProduction && isLocalOrigin(normalizedOrigin));

      // Never throw here: the cors middleware error becomes an HTML 500.
      // Returning false simply omits the CORS headers.
      return callback(null, isAllowed);
    },
    credentials: true,
  })
);

// 2. Global middlewares
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));

// 3. Public Auth routes
app.use(
  "/auth",
  proxy(authServiceUrl, {
    proxyReqPathResolver: (req) => `/auth${req.url}`,
    proxyErrorHandler: (error, res) => {
      console.error("Auth proxy error:", error.message);

      return res.status(502).json({
        success: false,
        message: "Auth service is unavailable",
      });
    },
  })
);

//* Chat Auth Services 
app.use(
  "/chat",
  protect,
  proxyWithHeader(chatServiceUrl, "/chat")
)

// Agent Service — stream responses so SSE tokens reach the browser as they
// are generated instead of being buffered by the proxy.
app.use(
  "/agent",
  protect,
  proxyWithHeader(agentServiceUrl, "/agent", { stream: true })
);

// 4. Protected current user route
app.get("/me", protect, getCurrentUser);

// 5. Home route
app.get("/", (req, res) => {
  res.json({
    message: "Hello from gateway",
  });
});

// 6. JSON 404 + error handlers (keeps every API error as JSON, never HTML)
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

  console.error("Gateway error:", error);

  const status = error.status || error.statusCode || 500;

  return res.status(status).json({
    success: false,
    message:
      status < 500 && error.message ? error.message : "Internal server error",
  });
});

// 7. Start server
const HOST =
  process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");

app.listen(port, HOST, () => {
  console.log(`Gateway started at http://${HOST}:${port}`);
});
