import {
  HISTORY_STORE_LIMIT,
  HISTORY_TTL_SECONDS,
  memoryKeys,
} from "../../../shared/memory/keys.js";
import { parseJson, withRedisFallback } from "../../../shared/memory/safeRedis.js";

const normalizeMessage = (message) => {
  const role = message?.role === "assistant" ? "assistant" : "user";
  const content = typeof message?.content === "string" ? message.content : "";

  if (!content.trim()) {
    return null;
  }

  return {
    id: String(message?._id ?? message?.id ?? ""),
    role,
    content,
    createdAt:
      message?.createdAt instanceof Date
        ? message.createdAt.toISOString()
        : message?.createdAt ?? new Date().toISOString(),
  };
};

export function createHistoryService({
  redis = null,
  logger = console,
  storeLimit = HISTORY_STORE_LIMIT,
  ttlSeconds = HISTORY_TTL_SECONDS,
} = {}) {
  const keyFor = (userId, conversationId) =>
    memoryKeys.history(userId, conversationId);

  const append = async (userId, conversationId, message) => {
    if (!redis) {
      return false;
    }

    const normalized = normalizeMessage(message);

    if (!normalized) {
      return false;
    }

    const key = keyFor(userId, conversationId);

    return (
      (await withRedisFallback(
        async () => {
          await redis.lpush(key, JSON.stringify(normalized));
          await redis.ltrim(key, 0, storeLimit - 1);
          await redis.expire(key, ttlSeconds);
          return true;
        },
        false,
        "history.append"
      )) === true
    );
  };

  // `messages` must be chronological (oldest first). LPUSH keeps the newest
  // entry at the head so transcripts can be read with a single LRANGE.
  const appendMany = async (userId, conversationId, messages = []) => {
    if (!redis || !Array.isArray(messages) || !messages.length) {
      return 0;
    }

    const normalized = messages.map(normalizeMessage).filter(Boolean);

    if (!normalized.length) {
      return 0;
    }

    const key = keyFor(userId, conversationId);

    const stored = await withRedisFallback(
      async () => {
        for (const message of normalized) {
          await redis.lpush(key, JSON.stringify(message));
        }

        await redis.ltrim(key, 0, storeLimit - 1);
        await redis.expire(key, ttlSeconds);
        return normalized.length;
      },
      0,
      "history.appendMany"
    );

    return stored ?? 0;
  };

  const getRecent = async (userId, conversationId, limit = 16) => {
    if (!redis) {
      return [];
    }

    const safeLimit = Math.max(1, Math.min(Number(limit) || 16, storeLimit));
    const raw = await withRedisFallback(
      () => redis.lrange(keyFor(userId, conversationId), 0, safeLimit - 1),
      [],
      "history.getRecent"
    );

    if (!Array.isArray(raw)) {
      return [];
    }

    return raw
      .map((entry) => parseJson(entry, null))
      .map(normalizeMessage)
      .filter(Boolean)
      .reverse();
  };

  // Regeneration replaces the most recent assistant answer.
  const popLeadingAssistant = async (userId, conversationId) => {
    if (!redis) {
      return null;
    }

    return withRedisFallback(
      async () => {
        const key = keyFor(userId, conversationId);
        const [head] = await redis.lrange(key, 0, 0);
        const parsed = parseJson(head, null);

        if (parsed?.role !== "assistant") {
          return null;
        }

        await redis.lpop(key);
        return parsed;
      },
      null,
      "history.popLeadingAssistant"
    );
  };

  const clear = async (userId, conversationId) => {
    if (!redis) {
      return false;
    }

    return (
      (await withRedisFallback(
        () => redis.del(keyFor(userId, conversationId)),
        false,
        "history.clear"
      )) !== false
    );
  };

  const size = async (userId, conversationId) => {
    if (!redis) {
      return 0;
    }

    const length = await withRedisFallback(
      () => redis.llen(keyFor(userId, conversationId)),
      0,
      "history.size"
    );

    return Number.isFinite(length) ? length : 0;
  };

  return {
    append,
    appendMany,
    getRecent,
    popLeadingAssistant,
    clear,
    size,
    logger,
  };
}
