
import api from "../utils/axios.js";

const getCurrentUser = async () => {
  try {
    const { data } = await api.get("/me");

    return data;

  } catch (error) {
    console.error(
      "Get current user failed:",
      error.response?.data || error.message
    );

    throw error;
  }
};

export default getCurrentUser;
