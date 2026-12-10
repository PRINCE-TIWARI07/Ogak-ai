import api from "../utils/axios.js";

export const toMessage = (row) => ({
  id: String(row?._id ?? row?.id ?? ""),
  role: row?.role === "assistant" ? "assistant" : "user",
  content: String(row?.content ?? ""),
  createdAt: row?.createdAt ?? new Date().toISOString(),
});

export async function getMessages(conversationId, { limit = 100 } = {}) {
  const { data } = await api.get("/chat/message", {
    params: { conversationId, limit },
  });

  return (Array.isArray(data) ? data : []).map(toMessage);
}

export async function clearMessages(conversationId) {
  const { data } = await api.delete("/chat/message", {
    params: { conversationId },
  });

  return data;
}

export async function deleteMessage(messageId) {
  const { data } = await api.delete(`/chat/message/${messageId}`);

  return data;
}
