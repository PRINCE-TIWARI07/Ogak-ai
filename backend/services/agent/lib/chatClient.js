import axios from "axios";
import {
  HttpError,
  notFound,
  unauthorized,
  upstream,
} from "./errors.js";

const TIMEOUT_MS = Number(process.env.CHAT_SERVICE_TIMEOUT_MS || 15000);

// On Vercel the chat URL is injected by a service binding (CHAT_SERVICE_URL).
// Locally it comes from .env (CHAT_SERVICE).
const chatServiceUrl =
  process.env.CHAT_SERVICE_URL || process.env.CHAT_SERVICE;

if (!chatServiceUrl) {
  throw new Error(
    "Missing CHAT_SERVICE_URL (Vercel binding) or CHAT_SERVICE (local .env)"
  );
}

// The agent service is the only thing that writes messages, so every call
// forwards the authenticated userId. The Chat Service re-checks ownership.
const client = axios.create({
  baseURL: chatServiceUrl,
  timeout: TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

const headersFor = (userId) => ({ "x-user-id": String(userId) });

const toHttpError = (error, fallback) => {
  if (error instanceof HttpError) {
    return error;
  }

  const status = error?.response?.status;
  const message = error?.response?.data?.message;

  if (status === 401 || status === 403 || status === 404) {
    return new HttpError(status, message || fallback);
  }

  if (error?.code === "ECONNABORTED") {
    return new HttpError(504, "Chat service timed out");
  }

  console.error("Chat service request failed:", error?.message);

  return upstream("Chat service is unavailable");
};

export async function getConversation(userId, conversationId) {
  try {
    const { data } = await client.get(`/chat/conversation/${conversationId}`, {
      headers: headersFor(userId),
    });

    return data;
  } catch (error) {
    throw toHttpError(error, "Conversation not found");
  }
}

export async function getMessages(userId, conversationId, { limit = 50 } = {}) {
  try {
    const { data } = await client.get("/chat/message", {
      params: { conversationId, limit },
      headers: headersFor(userId),
    });

    return Array.isArray(data) ? data : [];
  } catch (error) {
    throw toHttpError(error, "Unable to load messages");
  }
}

export async function saveMessage(userId, { conversationId, role, content }) {
  try {
    const { data } = await client.post(
      "/chat/savemessage",
      { conversationId, role, content },
      { headers: headersFor(userId) }
    );

    return data;
  } catch (error) {
    throw toHttpError(error, "Unable to save message");
  }
}

export async function deleteMessage(userId, messageId) {
  try {
    const { data } = await client.delete(`/chat/message/${messageId}`, {
      headers: headersFor(userId),
    });

    return data;
  } catch (error) {
    if (error?.response?.status === 404) {
      return null;
    }

    throw toHttpError(error, "Unable to delete message");
  }
}

export async function clearMessages(userId, conversationId) {
  try {
    const { data } = await client.delete("/chat/message", {
      params: { conversationId },
      headers: headersFor(userId),
    });

    return data;
  } catch (error) {
    throw toHttpError(error, "Unable to clear messages");
  }
}

export const chatClient = {
  getConversation,
  getMessages,
  saveMessage,
  deleteMessage,
  clearMessages,
};

export { notFound, unauthorized };
