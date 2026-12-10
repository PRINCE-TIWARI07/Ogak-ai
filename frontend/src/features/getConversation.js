import api from "../utils/axios.js";

export const getConversation = async () => {
  try {
    const { data } = await api.get("/chat/getconversation");

    return data;
  } catch (error) {
    console.error(
      "Error getting conversation:",
      error.response?.data || error.message
    );

    throw error;
  }
};
