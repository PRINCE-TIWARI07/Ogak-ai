import {
  memoryKeys,
  MEMORY_CACHE_TTL_SECONDS,
} from "../../../shared/memory/keys.js";
import { withRedisFallback } from "../../../shared/memory/safeRedis.js";
import {
  notFound,
  badRequest,
} from "./errors.js";
import {
  clampImportance,
  clampLimit,
  isSensitiveText,
  normalizeKey,
  normalizeType,
  normalizeValue,
  requireObjectId,
  requireUserId,
  toSafeMemory,
} from "./validation.js";

export const DEFAULT_MEMORY_TTL_DAYS = 180;
const CACHE_CANDIDATE_LIMIT = 100;
const DEFAULT_RELEVANT_LIMIT = 8;

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "has",
  "are",
  "was",
  "were",
  "you",
  "your",
  "our",
  "but",
  "not",
  "can",
  "could",
  "would",
  "should",
  "about",
  "into",
  "over",
  "under",
  "when",
  "what",
  "which",
  "who",
  "how",
  "why",
  "use",
  "using",
  "used",
  "want",
  "need",
  "please",
  "help",
]);

export const tokenize = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_+#.-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));

export const scoreMemory = (memory, queryTokens, now = new Date()) => {
  const memoryTokens = new Set(
    tokenize(`${memory.key} ${memory.type} ${memory.value}`)
  );

  const overlap = queryTokens.reduce(
    (total, token) => total + (memoryTokens.has(token) ? 1 : 0),
    0
  );

  const updatedAt = memory.updatedAt ? new Date(memory.updatedAt) : now;
  const ageDays = Math.max(
    0,
    (now.getTime() - updatedAt.getTime()) / (24 * 60 * 60 * 1000)
  );
  const recency = Math.max(0, 90 - ageDays) / 90;

  return (
    (Number(memory.importance) || 3) * 2 +
    overlap * 4 +
    recency
  );
};

export const memoryRelevance = (memory, queryTokens, now = new Date()) => {
  const memoryTokens = new Set(
    tokenize(`${memory.key} ${memory.type} ${memory.value}`)
  );

  const overlap = queryTokens.reduce(
    (total, token) => total + (memoryTokens.has(token) ? 1 : 0),
    0
  );

  return {
    overlap,
    score: scoreMemory(memory, queryTokens, now),
  };
};

const deriveKey = (type, value) =>
  normalizeKey(`${type}_${value.slice(0, 48)}`, type);

const valueTokenSet = (value) => new Set(tokenize(value));

/**
 * Detect memories that say the same thing in different words, e.g.
 * "OgakAI built with React and Node.js" vs
 * "AI platform named OgakAI built with React and Node.js".
 */
export const isNearDuplicate = (left, right) => {
  const a = valueTokenSet(left);
  const b = valueTokenSet(right);

  if (!a.size || !b.size) {
    return false;
  }

  let shared = 0;

  for (const token of a) {
    if (b.has(token)) {
      shared += 1;
    }
  }

  if (shared === 0) {
    return false;
  }

  const jaccard = shared / (a.size + b.size - shared);

  if (jaccard >= 0.6) {
    return true;
  }

  // One value is essentially contained in the other.
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  let contained = 0;

  for (const token of smaller) {
    if (larger.has(token)) {
      contained += 1;
    }
  }

  return smaller.size >= 3 && contained / smaller.size >= 0.85;
};

const toCacheMemory = (memory) => ({
  ...toSafeMemory(memory),
  expiresAt: memory.expiresAt ?? null,
});

const isExpired = (memory, now) =>
  Boolean(memory.expiresAt && new Date(memory.expiresAt).getTime() <= now.getTime());

/**
 * Memory service is injected with its model and the single shared Redis
 * client. Keeping these as arguments makes the isolation/CRUD logic testable
 * without a live MongoDB or Redis instance.
 */
export function createMemoryService({
  MemoryModel,
  redis = null,
  logger = console,
  now = () => new Date(),
  ttlDays = DEFAULT_MEMORY_TTL_DAYS,
} = {}) {
  if (!MemoryModel) {
    throw new Error("createMemoryService requires a MemoryModel");
  }

  const cacheKey = (userId) => memoryKeys.memories(userId);

  const cacheGet = async (userId) => {
    if (!redis) {
      return null;
    }

    const raw = await withRedisFallback(
      () => redis.get(cacheKey(userId)),
      null,
      "memory.cache.get"
    );

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  const cacheSet = async (userId, memories) => {
    if (!redis) {
      return;
    }

    await withRedisFallback(
      () =>
        redis.set(
          cacheKey(userId),
          JSON.stringify(memories),
          "EX",
          MEMORY_CACHE_TTL_SECONDS
        ),
      null,
      "memory.cache.set"
    );
  };

  const cacheDelete = async (userId) => {
    if (!redis) {
      return;
    }

    await withRedisFallback(
      () => redis.del(cacheKey(userId)),
      null,
      "memory.cache.del"
    );
  };

  const expiresAtFromNow = () => {
    if (!Number.isFinite(ttlDays) || ttlDays <= 0) {
      return null;
    }

    return new Date(now().getTime() + ttlDays * 24 * 60 * 60 * 1000);
  };

  // Bound DB reads. Expired rows are filtered even if the TTL monitor has not
  // removed them yet.
  const findMemories = async (filter, { sort, limit }) => {
    const activeFilter = {
      ...filter,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now() } }],
    };

    let query = MemoryModel.find(activeFilter);

    if (sort) {
      query = query.sort(sort);
    }

    query = query.limit(limit);

    return query.lean ? query.lean() : query;
  };

  const loadMemories = async (userId) => {
    const cached = await cacheGet(userId);

    if (cached) {
      return cached;
    }

    const rows = await findMemories(
      { userId },
      {
        sort: { importance: -1, updatedAt: -1 },
        limit: CACHE_CANDIDATE_LIMIT,
      }
    );

    const serialized = rows.map(toCacheMemory);
    await cacheSet(userId, serialized);

    return serialized;
  };

  const listMemories = async (
    userIdInput,
    { type, query, limit = 50 } = {}
  ) => {
    const userId = requireUserId(userIdInput);
    const filter = { userId };

    if (type !== undefined) {
      filter.type = normalizeType(type);
    }

    const rows = await findMemories(filter, {
      sort: { updatedAt: -1 },
      limit: clampLimit(limit, 50, 100),
    });

    let memories = rows.map(toSafeMemory);

    if (typeof query === "string" && query.trim()) {
      const tokens = tokenize(query);
      const currentTime = now();

      memories = memories
        .map((memory) => ({
          memory,
          ...memoryRelevance(memory, tokens, currentTime),
        }))
        .filter(({ overlap }) => overlap > 0)
        .sort((a, b) => b.score - a.score)
        .map(({ memory }) => memory);
    }

    return memories;
  };

  const getMemory = async (userIdInput, idInput) => {
    const userId = requireUserId(userIdInput);
    const id = requireObjectId(idInput, "memory id");

    const query = MemoryModel.findOne({ _id: id, userId });
    const memory = query?.lean ? await query.lean() : await query;

    if (!memory) {
      throw notFound("Memory not found");
    }

    return toSafeMemory(memory);
  };

  const buildMemoryPayload = (data, fallbackConversationId = null) => {
    const type = normalizeType(data.type);
    const value = normalizeValue(data.value);

    if (isSensitiveText(value)) {
      throw badRequest("Sensitive credentials cannot be stored as memories");
    }

    const key = normalizeKey(
      data.key ?? deriveKey(type, value),
      `${type}_memory`
    );

    return {
      type,
      key,
      value,
      importance: clampImportance(data.importance),
      sourceConversationId:
        data.sourceConversationId ?? fallbackConversationId ?? null,
    };
  };

  const createMemory = async (userIdInput, data = {}) => {
    const userId = requireUserId(userIdInput);
    const payload = buildMemoryPayload(data);

    let memory;

    try {
      memory = await MemoryModel.findOneAndUpdate(
        { userId, type: payload.type, key: payload.key },
        {
          $set: {
            value: payload.value,
            importance: payload.importance,
            sourceConversationId: payload.sourceConversationId,
            expiresAt: expiresAtFromNow(),
          },
          $setOnInsert: {
            userId,
            type: payload.type,
            key: payload.key,
          },
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );
    } catch (error) {
      if (error?.code !== 11000) {
        throw error;
      }

      // A concurrent extractor inserted the same key first.
      memory = await MemoryModel.findOneAndUpdate(
        { userId, type: payload.type, key: payload.key },
        {
          $set: {
            value: payload.value,
            importance: payload.importance,
            sourceConversationId: payload.sourceConversationId,
            expiresAt: expiresAtFromNow(),
          },
        },
        { new: true, runValidators: true }
      );
    }

    await cacheDelete(userId);

    return toSafeMemory(memory);
  };

  const updateMemory = async (userIdInput, idInput, data = {}) => {
    const userId = requireUserId(userIdInput);
    const id = requireObjectId(idInput, "memory id");

    const update = {};

    if (data.value !== undefined) {
      update.value = normalizeValue(data.value);

      if (isSensitiveText(update.value)) {
        throw badRequest("Sensitive credentials cannot be stored as memories");
      }
    }

    if (data.type !== undefined) {
      update.type = normalizeType(data.type);
    }

    if (data.key !== undefined) {
      update.key = normalizeKey(data.key, "memory");
    }

    if (data.importance !== undefined) {
      update.importance = clampImportance(data.importance);
    }

    if (!Object.keys(update).length) {
      throw badRequest("No memory fields provided for update");
    }

    update.expiresAt = expiresAtFromNow();

    const memory = await MemoryModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: update },
      { new: true, runValidators: true }
    );

    if (!memory) {
      throw notFound("Memory not found");
    }

    await cacheDelete(userId);

    return toSafeMemory(memory);
  };

  const deleteMemory = async (userIdInput, idInput) => {
    const userId = requireUserId(userIdInput);
    const id = requireObjectId(idInput, "memory id");

    const result = await MemoryModel.deleteOne({ _id: id, userId });

    if (!result.deletedCount) {
      throw notFound("Memory not found");
    }

    await cacheDelete(userId);

    return { id, deleted: true };
  };

  const deleteAllMemories = async (userIdInput) => {
    const userId = requireUserId(userIdInput);

    const result = await MemoryModel.deleteMany({ userId });

    await cacheDelete(userId);

    return { deletedCount: result.deletedCount ?? 0 };
  };

  const retrieveRelevant = async (
    userIdInput,
    query,
    limit = DEFAULT_RELEVANT_LIMIT
  ) => {
    const userId = requireUserId(userIdInput);
    const currentTime = now();
    const candidates = await loadMemories(userId);
    const tokens = tokenize(query);

    const ranked = candidates
      .filter((memory) => !isExpired(memory, currentTime))
      .map((memory) => ({
        memory,
        ...memoryRelevance(memory, tokens, currentTime),
      }))
      // Keep lexical matches, plus highly important durable preferences that
      // are useful even when the query uses different wording.
      .filter(
        ({ overlap, memory }) =>
          overlap > 0 || Number(memory.importance || 0) >= 4
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, clampLimit(limit, DEFAULT_RELEVANT_LIMIT, 20))
      .map(({ memory }) => memory);

    // Usage tracking is best-effort and never blocks the prompt pipeline.
    if (ranked.length && typeof MemoryModel.updateMany === "function") {
      try {
        const ids = ranked.map((memory) => memory.id).filter(Boolean);

        if (ids.length) {
          await MemoryModel.updateMany(
            { _id: { $in: ids }, userId },
            { $set: { lastUsedAt: currentTime } }
          );
        }
      } catch (error) {
        logger.error?.(`Memory usage tracking failed: ${error.message}`);
      }
    }

    return ranked;
  };

  const upsertCandidates = async (
    userIdInput,
    candidates = [],
    { conversationId = null } = {}
  ) => {
    const userId = requireUserId(userIdInput);
    const batches = new Map();

    for (const candidate of Array.isArray(candidates) ? candidates : []) {
      let payload;

      try {
        payload = buildMemoryPayload(candidate, conversationId);
      } catch {
        // Ignore malformed or sensitive candidates from the extractor.
        continue;
      }

      batches.set(`${payload.type}:${payload.key}`, payload);
    }

    if (!batches.size) {
      return [];
    }

    // Reuse the key of an existing memory that already says the same thing so
    // repeated extractions update a single record instead of piling up
    // near-duplicates.
    let existing = [];

    try {
      existing = await loadMemories(userId);
    } catch (error) {
      logger.error?.(`Memory dedupe lookup failed: ${error.message}`);
    }

    if (existing.length) {
      for (const payload of batches.values()) {
        const duplicate = existing.find(
          (memory) =>
            memory.type === payload.type &&
            memory.key !== payload.key &&
            isNearDuplicate(memory.value, payload.value)
        );

        if (duplicate?.key) {
          payload.key = duplicate.key;
        }
      }
    }

    const saved = [];

    for (const payload of batches.values()) {
      let memory;

      try {
        memory = await MemoryModel.findOneAndUpdate(
          { userId, type: payload.type, key: payload.key },
          {
            $set: {
              value: payload.value,
              importance: payload.importance,
              sourceConversationId: payload.sourceConversationId,
              expiresAt: expiresAtFromNow(),
            },
            $setOnInsert: {
              userId,
              type: payload.type,
              key: payload.key,
            },
          },
          {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
          }
        );
      } catch (error) {
        if (error?.code !== 11000) {
          logger.error?.(`Memory upsert failed: ${error.message}`);
          continue;
        }

        memory = await MemoryModel.findOneAndUpdate(
          { userId, type: payload.type, key: payload.key },
          {
            $set: {
              value: payload.value,
              importance: payload.importance,
              sourceConversationId: payload.sourceConversationId,
              expiresAt: expiresAtFromNow(),
            },
          },
          { new: true, runValidators: true }
        );
      }

      if (memory) {
        saved.push(toSafeMemory(memory));
      }
    }

    if (saved.length) {
      await cacheDelete(userId);
    }

    return saved;
  };

  const invalidateCache = (userIdInput) =>
    cacheDelete(requireUserId(userIdInput));

  return {
    listMemories,
    getMemory,
    createMemory,
    updateMemory,
    deleteMemory,
    deleteAllMemories,
    retrieveRelevant,
    upsertCandidates,
    invalidateCache,
  };
}
