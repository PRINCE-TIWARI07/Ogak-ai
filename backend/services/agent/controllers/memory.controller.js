import { memoryService, historyService, summaryService } from "../memory/index.js";
import * as chatClient from "../lib/chatClient.js";
import { requireObjectId, requireUserId } from "../memory/validation.js";

const getUserId = (req) => req.headers["x-user-id"];

export const listMemories = async (req, res, next) => {
  try {
    const memories = await memoryService.listMemories(getUserId(req), {
      type: req.query.type,
      query: req.query.q,
      limit: req.query.limit,
    });

    return res.status(200).json({ success: true, memories });
  } catch (error) {
    return next(error);
  }
};

export const getMemory = async (req, res, next) => {
  try {
    const memory = await memoryService.getMemory(
      getUserId(req),
      req.params.id
    );

    return res.status(200).json({ success: true, memory });
  } catch (error) {
    return next(error);
  }
};

export const createMemory = async (req, res, next) => {
  try {
    const memory = await memoryService.createMemory(
      getUserId(req),
      req.body ?? {}
    );

    return res.status(201).json({ success: true, memory });
  } catch (error) {
    return next(error);
  }
};

export const updateMemory = async (req, res, next) => {
  try {
    const memory = await memoryService.updateMemory(
      getUserId(req),
      req.params.id,
      req.body ?? {}
    );

    return res.status(200).json({ success: true, memory });
  } catch (error) {
    return next(error);
  }
};

export const deleteMemory = async (req, res, next) => {
  try {
    const result = await memoryService.deleteMemory(
      getUserId(req),
      req.params.id
    );

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const deleteAllMemories = async (req, res, next) => {
  try {
    const result = await memoryService.deleteAllMemories(getUserId(req));

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

// Conversation-level memory metadata (Redis history size + summary presence).
export const getMemoryMetadata = async (req, res, next) => {
  try {
    const userId = requireUserId(getUserId(req));
    const conversationId = requireObjectId(
      req.query.conversationId,
      "conversationId"
    );

    await chatClient.getConversation(userId, conversationId);

    const [historyMessages, summary] = await Promise.all([
      historyService.size(userId, conversationId),
      summaryService.getSummary(userId, conversationId),
    ]);

    return res.status(200).json({
      success: true,
      metadata: {
        conversationId,
        historyMessages,
        hasSummary: Boolean(summary?.summary),
        summaryMessageCount: summary?.messageCount ?? 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// Clear every derived memory for a single conversation.
export const clearConversationMemory = async (req, res, next) => {
  try {
    const userId = requireUserId(getUserId(req));
    const conversationId = requireObjectId(
      req.params.conversationId,
      "conversationId"
    );

    await chatClient.getConversation(userId, conversationId);
    await historyService.clear(userId, conversationId);
    await summaryService.clearSummary(userId, conversationId);

    return res.status(200).json({ success: true, cleared: true });
  } catch (error) {
    return next(error);
  }
};
