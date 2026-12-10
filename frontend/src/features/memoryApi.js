import api from "../utils/axios.js";

export async function getMemories({ type, q, limit } = {}) {
  const { data } = await api.get("/agent/memories", {
    params: {
      ...(type ? { type } : {}),
      ...(q ? { q } : {}),
      ...(limit ? { limit } : {}),
    },
  });

  return Array.isArray(data?.memories) ? data.memories : [];
}

export async function createMemory(payload) {
  const { data } = await api.post("/agent/memories", payload);

  return data.memory;
}

export async function updateMemory(id, payload) {
  const { data } = await api.put(`/agent/memories/${id}`, payload);

  return data.memory;
}

export async function removeMemory(id) {
  const { data } = await api.delete(`/agent/memories/${id}`);

  return data;
}

export async function removeAllMemories() {
  const { data } = await api.delete("/agent/memories");

  return data;
}

export async function clearConversationMemory(conversationId) {
  const { data } = await api.delete(
    `/agent/memory/conversation/${conversationId}`
  );

  return data;
}
