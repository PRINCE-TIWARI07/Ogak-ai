import "dotenv/config";
import Redis from "ioredis";

// One Redis client per service process. Never create another client in
// feature modules - import this instance instead.
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  // Do not let a Redis outage queue commands forever. Callers that can
  // degrade (memory/history caches) also wrap operations in
  // withRedisFallback.
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  retryStrategy: (times) => Math.min(times * 200, 2000),
});

redis.on("connect", () => {
  console.log("Redis Connected");
});

redis.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});

export default redis;
