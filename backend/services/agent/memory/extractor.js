import { MEMORY_EXTRACTION_EVERY, memoryKeys } from "../../../shared/memory/keys.js";
import { withRedisFallback } from "../../../shared/memory/safeRedis.js";
import { getModel } from "../config/llmModels.js";
import { isSensitiveText, normalizeKey, normalizeValue } from "./validation.js";

const MAX_CANDIDATES = 3;
const LOCK_SECONDS = 90;
const MAX_VALUE_LENGTH = 300;

// Only run extraction when the user signals durable information or roughly
// every N user turns. This is intentionally not "every message".
const MEMORY_INTENT =
  /\b(remember|don't forget|do not forget|from now on|my name is|call me|i prefer|i like|i love|i hate|i use|i'm using|i am using|my stack|i work with|i'm working on|i am working on|i'm building|i am building|my project|my goal|i want to learn|i'm learning|i am learning|always|never)\b/i;

const ALLOWED_TYPES = new Set([
  "preference",
  "project",
  "stack",
  "goal",
  "workflow",
  "fact",
]);

export const shouldExtractMemories = ({
  message,
  recentMessages = [],
  every = MEMORY_EXTRACTION_EVERY,
  force = false,
} = {}) => {
  const text = String(message ?? "").trim();

  if (!text || isSensitiveText(text)) {
    return false;
  }

  if (force) {
    return true;
  }

  if (MEMORY_INTENT.test(text)) {
    return true;
  }

  const userTurns = recentMessages.filter(
    (entry) => entry?.role === "user"
  ).length;

  return every > 0 && userTurns > 0 && userTurns % every === 0;
};

const renderTurns = (messages) =>
  messages
    .filter((entry) => entry?.content)
    .slice(-6)
    .map((entry) => {
      const role = entry.role === "assistant" ? "Assistant" : "User";
      const content = String(entry.content)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 500);
      return `${role}: ${content}`;
    })
    .join("\n");

export const parseCandidates = (raw) => {
  const text = String(raw ?? "");
  const candidateBlocks = [];

  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      candidateBlocks.push(...parsed);
    } else if (Array.isArray(parsed?.memories)) {
      candidateBlocks.push(...parsed.memories);
    }
  } catch {
    const arrayMatch = /\[[\s\S]*\]/.exec(text);
    const objectMatch = /\{[\s\S]*\}/.exec(text);

    for (const match of [arrayMatch?.[0], objectMatch?.[0]].filter(Boolean)) {
      try {
        const parsed = JSON.parse(match);
        if (Array.isArray(parsed)) {
          candidateBlocks.push(...parsed);
        } else if (Array.isArray(parsed?.memories)) {
          candidateBlocks.push(...parsed.memories);
        }
      } catch {
        // Ignore malformed model output.
      }
    }
  }

  const seen = new Set();
  const candidates = [];

  for (const item of candidateBlocks) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const type = String(item.type ?? "").trim().toLowerCase();

    if (!ALLOWED_TYPES.has(type)) {
      continue;
    }

    let value;

    try {
      value = normalizeValue(String(item.value ?? "").slice(0, MAX_VALUE_LENGTH));
    } catch {
      continue;
    }

    if (isSensitiveText(value)) {
      continue;
    }

    const key = normalizeKey(item.key ?? value, `${type}_memory`);
    const fingerprint = `${type}:${key}`;

    if (seen.has(fingerprint)) {
      continue;
    }

    seen.add(fingerprint);
    candidates.push({
      type,
      key,
      value,
      importance: item.importance,
    });

    if (candidates.length >= MAX_CANDIDATES) {
      break;
    }
  }

  return candidates;
};

const defaultComplete = async (prompt) => {
  const llm = await getModel("router");
  const response = await llm.invoke(prompt);
  const content = response?.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content.map((part) => part?.text ?? "").join("");
  }

  return "";
};

const buildExtractionPrompt = ({ message, recentMessages }) => `You extract durable long-term memories for an AI assistant.

Allowed types:
- preference: stable likes, dislikes, tone or tooling preferences
- project: ongoing projects or products
- stack: languages, frameworks, databases, tools the user actually uses
- goal: learning objectives or outcomes the user is pursuing
- workflow: recurring processes the user follows
- fact: stable background information about the user

Rules:
- Only store information from the USER's own statements.
- Only store information likely to be useful in future conversations.
- Never store secrets, passwords, API keys, tokens, or credentials.
- Never store one-off requests, temporary context, or things the assistant said.
- Prefer updating an existing key over creating near-duplicates.
- Return at most ${MAX_CANDIDATES} memories.

Conversation (most recent messages):
${renderTurns(recentMessages)}

Current user message:
User: ${String(message ?? "").slice(0, 1200)}

Return ONLY valid JSON:
{"memories":[{"type":"preference","key":"short_snake_case_key","value":"concise durable fact","importance":1}]}

Use importance 1-5 (5 = highly important). Return {"memories":[]} when nothing is worth storing.`;

/**
 * Fire-and-forget extraction. Never throws into the response path.
 */
export async function maybeExtractMemories({
  userId,
  conversationId,
  message,
  recentMessages = [],
  memoryService,
  redis = null,
  logger = console,
  complete = defaultComplete,
  force = false,
} = {}) {
  try {
    if (!memoryService) {
      return [];
    }

    if (
      !shouldExtractMemories({ message, recentMessages, force })
    ) {
      return [];
    }

    const lockKey = memoryKeys.extractionLock(userId, conversationId);
    let lockAcquired = true;

    if (redis) {
      const lock = await withRedisFallback(
        () => redis.set(lockKey, "1", "EX", LOCK_SECONDS, "NX"),
        "OK",
        "memory.extract.lock"
      );

      lockAcquired = lock === "OK";
    }

    if (!lockAcquired) {
      return [];
    }

    try {
      const raw = await complete(buildExtractionPrompt({ message, recentMessages }));
      const candidates = parseCandidates(raw);

      if (!candidates.length) {
        return [];
      }

      const saved = await memoryService.upsertCandidates(userId, candidates, {
        conversationId,
      });

      return saved;
    } finally {
      if (redis) {
        await withRedisFallback(
          () => redis.del(lockKey),
          null,
          "memory.extract.unlock"
        );
      }
    }
  } catch (error) {
    logger.error?.(`Memory extraction failed: ${error.message}`);
    return [];
  }
}
