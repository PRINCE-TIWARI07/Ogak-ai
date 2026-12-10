import api from "../utils/axios.js";

export const createConversation = async () => {
  try {
    const { data } = await api.post("/chat/conversation");

    return data;
  } catch (error) {
    console.error(
      "Error creating conversation:",
      error.response?.data || error.message
    );

    throw error;
  }
};
