import mongoose from "mongoose";

export const MEMORY_TYPES = [
  "preference",
  "project",
  "stack",
  "goal",
  "workflow",
  "fact",
];

const memorySchema = new mongoose.Schema(
  {
    // Auth service Mongo user id. Never derive this from client input.
    userId: {
      type: String,
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: MEMORY_TYPES,
      default: "fact",
      index: true,
    },
    // Stable normalized identifier so repeated extraction updates instead of
    // creating duplicates (e.g. "preferred_language").
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    value: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    importance: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    sourceConversationId: {
      type: String,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    // MongoDB TTL index removes expired, low-value context automatically.
    // Durable preferences are refreshed whenever they are observed again.
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Duplicate prevention: one memory per user/type/key.
memorySchema.index({ userId: 1, type: 1, key: 1 }, { unique: true });

// Retrieval order and cache rebuilds.
memorySchema.index({ userId: 1, importance: -1, updatedAt: -1 });

// TTL cleanup.
memorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Memory = mongoose.model("Memory", memorySchema);

export default Memory;
