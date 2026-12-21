// Dependency-free Redis client factory.
//
// The factory lives in shared/ so every service uses the same options, but it
// receives the `ioredis` constructor from the calling service. That keeps the
// package resolution inside the service root, which matters on Vercel where
// only service directories get their dependencies installed.

export const createRedis = (Redis) => {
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

  return redis;
};

export default createRedis;
