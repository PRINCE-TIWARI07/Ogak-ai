// Central key builders for conversational memory.
//
// Every key is namespaced by userId so histories, summaries and cached
// memories can never collide between users. Redis is only a cache/short-term
// store; MongoDB and the Chat Service remain the sources of truth.

const toPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

// Number of messages injected into a prompt.
export const HISTORY_MAX_MESSAGES = toPositiveInt(
  process.env.MEMORY_CONTEXT_MESSAGES,
  16
);

// Number of messages retained in the Redis list (a little more than the
// prompt window so summaries/regeneration still have context).
export const HISTORY_STORE_LIMIT = toPositiveInt(
  process.env.MEMORY_STORE_MESSAGES,
  60
);

export const HISTORY_TTL_SECONDS = toPositiveInt(
  process.env.MEMORY_HISTORY_TTL_SECONDS,
  7 * 24 * 60 * 60
);

export const MEMORY_CACHE_TTL_SECONDS = toPositiveInt(
  process.env.MEMORY_CACHE_TTL_SECONDS,
  60 * 60
);

export const SUMMARY_CACHE_TTL_SECONDS = toPositiveInt(
  process.env.MEMORY_SUMMARY_CACHE_TTL_SECONDS,
  30 * 24 * 60 * 60
);

export const SUMMARY_TRIGGER_MESSAGES = toPositiveInt(
  process.env.MEMORY_SUMMARY_TRIGGER_MESSAGES,
  16
);

export const SUMMARY_RECENT_MESSAGES = toPositiveInt(
  process.env.MEMORY_SUMMARY_RECENT_MESSAGES,
  8
);

export const MEMORY_EXTRACTION_EVERY = toPositiveInt(
  process.env.MEMORY_EXTRACTION_EVERY,
  8
);

export const memoryKeys = {
  // Short-term conversation memory: chat:memory:{userId}:{conversationId}
  history: (userId, conversationId) =>
    `chat:memory:${userId}:${conversationId}`,

  // Rolling conversation summary: chat:summary:{userId}:{conversationId}
  summary: (userId, conversationId) =>
    `chat:summary:${userId}:${conversationId}`,

  // Long-term memories cache (Mongo is authoritative).
  memories: (userId) => `chat:memories:${userId}`,

  extractionLock: (userId, conversationId) =>
    `chat:memory:extract:${userId}:${conversationId}`,

  summaryLock: (userId, conversationId) =>
    `chat:summary:lock:${userId}:${conversationId}`,

  // Rate limiting is deliberately separate from session/memory keys.
  rateLimit: (userId, scope) => `rate-limit:${userId}:${scope}`,
};
