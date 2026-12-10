import express from "express";
import { agent, agentStream } from "../controllers/agent.controller.js";
import memoryRouter from "./memory.routes.js";
import { createRateLimiter, RATE_LIMITS } from "../middleware/rateLimit.js";

const router = express.Router();

const agentLimiter = createRateLimiter({
  scope: "agent",
  ...RATE_LIMITS.agent,
});

router.post("/", agentLimiter, agent);
router.post("/stream", agentLimiter, agentStream);

router.use(memoryRouter);

export default router;
