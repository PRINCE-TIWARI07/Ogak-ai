import redis from "../../../shared/redis/redis.js";
import Memory from "../models/memory.model.js";
import ConversationSummary from "../models/conversationSummary.model.js";
import { createHistoryService } from "./history.service.js";
import { createMemoryService } from "./memory.service.js";
import { createSummaryService } from "./summary.service.js";
import { summarizeConversation } from "./summarizer.js";

// One shared Redis client per process (created in shared/redis/redis.js).
export const memoryService = createMemoryService({
  MemoryModel: Memory,
  redis,
});

export const historyService = createHistoryService({ redis });

export const summaryService = createSummaryService({
  SummaryModel: ConversationSummary,
  redis,
  summarize: summarizeConversation,
});
