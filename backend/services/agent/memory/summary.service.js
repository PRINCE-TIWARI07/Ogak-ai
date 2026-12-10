import {
  SUMMARY_CACHE_TTL_SECONDS,
  SUMMARY_RECENT_MESSAGES,
  SUMMARY_TRIGGER_MESSAGES,
  memoryKeys,
} from "../../../shared/memory/keys.js";
import { parseJson, withRedisFallback } from "../../../shared/memory/safeRedis.js";

const SUMMARY_TTL_DAYS = Number(process.env.MEMORY_SUMMARY_TTL_DAYS || 90);
const SUMMARY_MAX_INPUT_MESSAGES = 40;
const LOCK_SECONDS = 120;

const toSummary = (row) => {
  if (!row?.summary) {
    return null;
  }

  return {
    summary: String(row.summary),
    messageCount: Number(row.messageCount) || 0,
    updatedAt: row.updatedAt ?? row.lastSummarizedAt ?? null,
  };
};

export function createSummaryService({
  SummaryModel,
  redis = null,
  summarize,
  logger = console,
  now = () => new Date(),
  triggerMessages = SUMMARY_TRIGGER_MESSAGES,
  recentMessages = SUMMARY_RECENT_MESSAGES,
  ttlDays = SUMMARY_TTL_DAYS,
} = {}) {
  if (!SummaryModel) {
    throw new Error("createSummaryService requires a SummaryModel");
  }

  if (typeof summarize !== "function") {
    throw new Error("createSummaryService requires a summarize function");
  }

  const cacheKey = (userId, conversationId) =>
    memoryKeys.summary(userId, conversationId);

  const lockKey = (userId, conversationId) =>
    memoryKeys.summaryLock(userId, conversationId);

  const cacheSummary = async (userId, conversationId, payload) => {
    if (!redis) {
      return;
    }

    await withRedisFallback(
      () =>
        redis.set(
          cacheKey(userId, conversationId),
          JSON.stringify(payload),
          "EX",
          SUMMARY_CACHE_TTL_SECONDS
        ),
      null,
      "summary.cache.set"
    );
  };

  const getSummary = async (userId, conversationId) => {
    if (redis) {
      const raw = await withRedisFallback(
        () => redis.get(cacheKey(userId, conversationId)),
        null,
        "summary.cache.get"
      );
      const cached = parseJson(raw, null);

      if (cached?.summary) {
        return toSummary(cached);
      }
    }

    const query = SummaryModel.findOne({
      userId,
      conversationId,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now() } }],
    });

    const row = query?.lean ? await query.lean() : await query;

    const summary = toSummary(row);

    if (summary) {
      await cacheSummary(userId, conversationId, summary);
    }

    return summary;
  };

  const saveSummary = async (userId, conversationId, payload) => {
    const currentTime = now();
    const expiresAt =
      Number.isFinite(ttlDays) && ttlDays > 0
        ? new Date(currentTime.getTime() + ttlDays * 24 * 60 * 60 * 1000)
        : null;

    const row = await SummaryModel.findOneAndUpdate(
      { userId, conversationId },
      {
        $set: {
          summary: payload.summary,
          messageCount: payload.messageCount,
          lastSummarizedAt: currentTime,
          expiresAt,
        },
        $setOnInsert: { userId, conversationId },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    const saved = toSummary(row) ?? {
      summary: payload.summary,
      messageCount: payload.messageCount,
      updatedAt: currentTime,
    };

    await cacheSummary(userId, conversationId, saved);

    return saved;
  };

  const maybeSummarize = async (
    userId,
    conversationId,
    messages = [],
    existing = null
  ) => {
    if (!Array.isArray(messages) || messages.length < triggerMessages) {
      return existing;
    }

    const older = messages.slice(
      0,
      Math.max(0, messages.length - recentMessages)
    );

    if (!older.length) {
      return existing;
    }

    // Nothing new enough to justify another LLM call.
    if (existing && older.length <= (existing.messageCount || 0) + 1) {
      return existing;
    }

    let lockAcquired = true;

    if (redis) {
      const lock = await withRedisFallback(
        () =>
          redis.set(lockKey(userId, conversationId), "1", "EX", LOCK_SECONDS, "NX"),
        "OK",
        "summary.lock"
      );

      lockAcquired = lock === "OK";
    }

    // Another worker is already summarizing this conversation.
    if (!lockAcquired) {
      return existing;
    }

    try {
      const window = older.slice(-SUMMARY_MAX_INPUT_MESSAGES);
      const summary = await summarize({
        previous: existing?.summary ?? "",
        messages: window,
      });

      if (!summary || !summary.trim()) {
        return existing;
      }

      return await saveSummary(userId, conversationId, {
        summary: summary.trim(),
        messageCount: older.length,
      });
    } catch (error) {
      logger.error?.(`Conversation summarization failed: ${error.message}`);
      return existing;
    } finally {
      if (redis) {
        await withRedisFallback(
          () => redis.del(lockKey(userId, conversationId)),
          null,
          "summary.unlock"
        );
      }
    }
  };

  const clearSummary = async (userId, conversationId) => {
    if (redis) {
      await withRedisFallback(
        () => redis.del(cacheKey(userId, conversationId)),
        null,
        "summary.cache.del"
      );
    }

    await SummaryModel.deleteOne({ userId, conversationId });
    return { cleared: true };
  };

  return {
    getSummary,
    saveSummary,
    maybeSummarize,
    clearSummary,
  };
}
