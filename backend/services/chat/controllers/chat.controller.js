import mongoose from "mongoose";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

const MAX_MESSAGE_LENGTH = 32_000;
const DEFAULT_MESSAGE_LIMIT = 200;
const MAX_MESSAGE_LIMIT = 500;

const getUserId = (req) => {
  const userId = req.headers["x-user-id"];
  return typeof userId === "string" ? userId.trim() : "";
};

const isValidObjectId = (value) =>
  typeof value === "string" && mongoose.Types.ObjectId.isValid(value);

const clampLimit = (value, fallback = DEFAULT_MESSAGE_LIMIT) => {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, MAX_MESSAGE_LIMIT);
};

const parseBefore = (value) => {
  if (!value || typeof value !== "string") {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Resolve a conversation while enforcing ownership in the same query.
const findOwnedConversation = async (conversationId, userId, projection = "userId title") => {
  if (!isValidObjectId(conversationId)) {
    return { error: { status: 400, message: "A valid conversation id is required" } };
  }

  const conversation = await Conversation.findOne({
    _id: conversationId,
    userId,
  }).select(projection);

  if (!conversation) {
    return { error: { status: 404, message: "Conversation not found" } };
  }

  return { conversation };
};

// Create Conversation
export const createConversation = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    const conversation = await Conversation.create({ userId });

    return res.status(201).json(conversation);
  } catch (error) {
    console.error("Create conversation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create conversation",
    });
  }
};

// Get Conversation list
export const getConversation = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    // Latest updated conversation first
    const conversations = await Conversation.find({ userId }).sort({
      updatedAt: -1,
    });

    return res.status(200).json(conversations);
  } catch (error) {
    console.error("Get conversations error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load conversations",
    });
  }
};

// Get a single owned conversation (used by the agent service for ownership
// checks before generating a response).
export const getConversationById = async (req, res) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    const { conversation, error } = await findOwnedConversation(
      req.params.id,
      userId
    );

    if (error) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(200).json(conversation);
  } catch (err) {
    console.error("Get conversation error:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to load conversation",
    });
  }
};

// Update the title
export const UpdateConversation = async (req, res) => {
  try {
    const { id, title } = req.body;
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "A valid conversation id is required",
      });
    }

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title is required",
      });
    }

    // Scope the update by userId so a user can never edit someone else's chat.
    const conversation = await Conversation.findOneAndUpdate(
      { _id: id, userId },
      { title: title.trim().slice(0, 120) },
      { new: true }
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    return res.status(200).json(conversation);
  } catch (error) {
    console.error("Update conversation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update conversation",
    });
  }
};

// Save message
export const saveMessage = async (req, res) => {
  try {
    const { conversationId, role, content } = req.body;

    if (!isValidObjectId(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "A valid conversation id is required",
      });
    }

    if (!["user", "assistant"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be either 'user' or 'assistant'",
      });
    }

    if (typeof content !== "string" || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message content is required",
      });
    }

    if (content.length > MAX_MESSAGE_LENGTH) {
      return res.status(413).json({
        success: false,
        message: "Message is too long",
      });
    }

    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    const { conversation, error } = await findOwnedConversation(
      conversationId,
      userId
    );

    if (error) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    const message = await Message.create({
      conversationId,
      content,
      role,
    });

    // Keep the conversation list ordered by most recent activity and give new
    // conversations a readable title from the first user message.
    const updates = { updatedAt: new Date() };
    const defaultTitle =
      !conversation.title || !conversation.title.trim() || conversation.title === "New Chat";

    if (role === "user" && defaultTitle) {
      updates.title = content.trim().replace(/\s+/g, " ").slice(0, 70);
    }

    await Conversation.updateOne({ _id: conversationId }, { $set: updates });

    return res.status(201).json(message);
  } catch (error) {
    console.error("Save message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save message",
    });
  }
};

// Get messages (bounded, newest window first)
export const getMessage = async (req, res) => {
  try {
    const conversationId =
      req.query.conversationId || req.body?.conversationId;
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    const { error } = await findOwnedConversation(conversationId, userId);

    if (error) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    const limit = clampLimit(req.query.limit);
    const before = parseBefore(req.query.before);

    const filter = { conversationId };

    if (before) {
      filter.createdAt = { $lt: before };
    }

    // Without a cursor we want the most recent messages, then reverse them so
    // the transcript is still oldest-first. With a cursor, paginate backwards.
    const messages = before
      ? await Message.find(filter).sort({ createdAt: 1 }).limit(limit)
      : (
          await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(limit)
        ).reverse();

    return res.status(200).json(messages);
  } catch (err) {
    console.error("Get messages error:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to load messages",
    });
  }
};

// Delete a single owned message (used by regenerate).
export const deleteMessage = async (req, res) => {
  try {
    const userId = getUserId(req);
    const messageId = req.params.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    if (!isValidObjectId(messageId)) {
      return res.status(400).json({
        success: false,
        message: "A valid message id is required",
      });
    }

    const message = await Message.findById(messageId).select("conversationId");

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    const { error } = await findOwnedConversation(
      String(message.conversationId),
      userId
    );

    if (error) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    await Message.deleteOne({ _id: messageId });

    return res.status(200).json({ success: true, deleted: true });
  } catch (err) {
    console.error("Delete message error:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to delete message",
    });
  }
};

// Clear every message in a conversation.
export const clearMessages = async (req, res) => {
  try {
    const userId = getUserId(req);
    const conversationId =
      req.query.conversationId || req.body?.conversationId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Missing user identity. Please login again",
      });
    }

    const { error } = await findOwnedConversation(conversationId, userId);

    if (error) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    const result = await Message.deleteMany({ conversationId });

    await Conversation.updateOne(
      { _id: conversationId },
      { $set: { updatedAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      deletedCount: result.deletedCount ?? 0,
    });
  } catch (err) {
    console.error("Clear messages error:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to clear messages",
    });
  }
};
