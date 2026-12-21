import Redis from "ioredis";

import { createRedis } from "../../../shared/redis/redis.js";

// One Redis client per service process. The shared factory owns the options;
// this wrapper supplies the ioredis constructor from the agent service's own
// node_modules so Vercel can resolve the package from the service root.
const redis = createRedis(Redis);

export default redis;
