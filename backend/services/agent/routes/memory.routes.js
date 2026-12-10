import express from "express";
import {
  listMemories,
  getMemory,
  createMemory,
  updateMemory,
  deleteMemory,
  deleteAllMemories,
  getMemoryMetadata,
  clearConversationMemory,
} from "../controllers/memory.controller.js";
import { createRateLimiter, RATE_LIMITS } from "../middleware/rateLimit.js";

const router = express.Router();

router.use(
  createRateLimiter({
    scope: "memory",
    ...RATE_LIMITS.memory,
  })
);

router.get("/memory/metadata", getMemoryMetadata);
router.delete(
  "/memory/conversation/:conversationId",
  clearConversationMemory
);

router.get("/memories", listMemories);
router.post("/memories", createMemory);
router.delete("/memories", deleteAllMemories);

router.get("/memories/:id", getMemory);
router.put("/memories/:id", updateMemory);
router.delete("/memories/:id", deleteMemory);

export default router;
