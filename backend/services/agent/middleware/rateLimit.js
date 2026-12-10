import redis from "../../../shared/redis/redis.js";
import { memoryKeys } from "../../../shared/memory/keys.js";

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const RATE_LIMITS = {
  agent: {
    limit: toInt(process.env.RATE_LIMIT_AGENT, 30),
    windowSeconds: toInt(process.env.RATE_LIMIT_AGENT_WINDOW, 60),
  },
  memory: {
    limit: toInt(process.env.RATE_LIMIT_MEMORY, 90),
    windowSeconds: toInt(process.env.RATE_LIMIT_MEMORY_WINDOW, 60),
  },
};

/**
 * Redis fixed-window limiter. Keys live under `rate-limit:` and never share a
 * namespace with sessions, histories or memory caches.
 *
 * Redis failures fail open: the platform should keep answering if the limiter
 * store is temporarily unavailable (and auth already depends on Redis).
 */
export function createRateLimiter({
  scope = "agent",
  limit = RATE_LIMITS.agent.limit,
  windowSeconds = RATE_LIMITS.agent.windowSeconds,
  store = redis,
} = {}) {
  return async function rateLimitMiddleware(req, res, next) {
    const userId = req.headers["x-user-id"];

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    const key = memoryKeys.rateLimit(userId, scope);

    try {
      const count = await store.incr(key);

      if (count === 1) {
        await store.expire(key, windowSeconds);
      }

      const ttl = await store.ttl(key);

      res.setHeader("X-RateLimit-Limit", String(limit));
      res.setHeader(
        "X-RateLimit-Remaining",
        String(Math.max(0, limit - count))
      );

      if (count > limit) {
        res.setHeader("Retry-After", String(Math.max(1, ttl)));

        return res.status(429).json({
          success: false,
          message: "Too many requests. Please slow down and try again.",
          retryAfterSeconds: Math.max(1, ttl),
        });
      }

      return next();
    } catch (error) {
      console.error("Rate limiter unavailable:", error.message);
      return next();
    }
  };
}
