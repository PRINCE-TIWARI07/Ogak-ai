import mongoose from "mongoose";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

const getUserId = (req) => {
  const userId = req.headers["x-user-id"];
  return typeof userId === "string" ? userId.trim() : "";
};

const isValidObjectId = (value) =>
  typeof value === "string" && mongoose.Types.ObjectId.isValid(value);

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

// Get Conversation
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
      { title: title.trim() },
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

    const conversation = await Conversation.findById(conversationId).select(
      "userId"
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Internal callers (agent service) always forward x-user-id. If it is
    // present, make sure the message belongs to that user's conversation.
    const userId = getUserId(req);

    if (userId && conversation.userId && conversation.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this conversation",
      });
    }

    const message = await Message.create({
      conversationId,
      content,
      role,
    });

    // Keep the conversation list ordered by most recent activity.
    await Conversation.updateOne(
      { _id: conversationId },
      { $set: { updatedAt: new Date() } }
    );

    return res.status(201).json(message);
  } catch (error) {
    console.error("Save message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save message",
    });
  }
};

// Get messages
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

    if (!isValidObjectId(conversationId)) {
      return res.status(400).json({
        success: false,
        message: "A valid conversation id is required",
      });
    }

    const conversation = await Conversation.findById(conversationId).select(
      "userId"
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (conversation.userId && conversation.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this conversation",
      });
    }

    // Oldest message first, the way a chat transcript is rendered.
    const messages = await Message.find({ conversationId }).sort({
      createdAt: 1,
    });

    return res.status(200).json(messages);
  } catch (error) {
    console.error("Get messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load messages",
    });
  }
};
