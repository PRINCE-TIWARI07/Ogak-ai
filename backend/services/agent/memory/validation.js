import { badRequest, unauthorized } from "./errors.js";
import { MEMORY_TYPES } from "../models/memory.model.js";

const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/i;

export const isObjectId = (value) =>
  typeof value === "string" && OBJECT_ID_PATTERN.test(value);

export const requireObjectId = (value, field = "id") => {
  if (!isObjectId(value)) {
    throw badRequest(`A valid ${field} is required`);
  }

  return value;
};

export const requireUserId = (value) => {
  if (!isObjectId(value)) {
    throw unauthorized("Missing or invalid user identity. Please login again");
  }

  return value;
};

export const normalizeType = (value) => {
  if (value === undefined) {
    return "fact";
  }

  const type = String(value).trim().toLowerCase();

  if (!MEMORY_TYPES.includes(type)) {
    throw badRequest(
      `Memory type must be one of: ${MEMORY_TYPES.join(", ")}`
    );
  }

  return type;
};

export const normalizeKey = (value, fallback = "memory") => {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);

  return normalized || fallback;
};

export const normalizeValue = (value) => {
  const normalized = String(value ?? "").trim().replace(/\s+/g, " ");

  if (normalized.length < 2) {
    throw badRequest("Memory value is required");
  }

  if (normalized.length > 500) {
    throw badRequest("Memory value must be 500 characters or fewer");
  }

  return normalized;
};

export const clampImportance = (value, fallback = 3) => {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(5, Math.max(1, Math.round(parsed)));
};

export const clampLimit = (value, fallback = 20, max = 100) => {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, max);
};

// Never persist credentials or secrets as "memories".
const SENSITIVE_PATTERN =
  /(password|passwd|api[\s_-]?key|secret|access[\s_-]?token|refresh[\s_-]?token|bearer\s+[a-z0-9._-]+|ssh-rsa|-----BEGIN [A-Z ]+-----)/i;

export const isSensitiveText = (value) =>
  SENSITIVE_PATTERN.test(String(value ?? ""));

export const toSafeMemory = (memory) => ({
  id: String(memory._id ?? memory.id),
  type: memory.type,
  key: memory.key,
  value: memory.value,
  importance: memory.importance,
  sourceConversationId: memory.sourceConversationId ?? null,
  createdAt: memory.createdAt ?? null,
  updatedAt: memory.updatedAt ?? null,
});
