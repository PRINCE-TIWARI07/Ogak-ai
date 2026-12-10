// Central key builders for conversational memory.
// Every key is namespaced by userId so histories, summaries and cached
// memories can never collide between users.

const toPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const HISTORY_MAX_MESSAGES = toPositiveInt(
  process.env.MEMORY_HISTORY_MAX_MESSAGES,
  24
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

export const memoryKeys = {
  history: (userId, conversationId) =>
    `ogak:history:${userId}:${conversationId}`,

  summary: (userId, conversationId) =>
    `ogak:summary:${userId}:${conversationId}`,

  memories: (userId) => `ogak:memories:${userId}`,

  extractionLock: (userId, conversationId) =>
    `ogak:memory:extract:${userId}:${conversationId}`,

  summaryLock: (userId, conversationId) =>
    `ogak:summary:lock:${userId}:${conversationId}`,
};
