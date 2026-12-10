import mongoose from "mongoose";

const conversationSummarySchema = new mongoose.Schema(
  {
    // Auth service Mongo user id. Always part of the query filter.
    userId: {
      type: String,
      required: true,
      index: true,
    },
    // Chat service conversation id (kept as a string in this service's DB).
    conversationId: {
      type: String,
      required: true,
      index: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    messageCount: {
      type: Number,
      default: 0,
    },
    lastSummarizedAt: {
      type: Date,
      default: null,
    },
    // Summaries are derived data and may expire; conversation history in the
    // Chat Service remains the source of truth.
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

conversationSummarySchema.index(
  { userId: 1, conversationId: 1 },
  { unique: true }
);

conversationSummarySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const ConversationSummary = mongoose.model(
  "ConversationSummary",
  conversationSummarySchema
);

export default ConversationSummary;
