
import axios from "axios";
import { supabase } from "./supabase.js";

// Keep the API on the same hostname the app was opened with. If the app is
// opened on http://127.0.0.1:5173 but the API is hard-coded to localhost, the
// session cookie is treated as cross-site and is never sent back (login loops,
// 401s, and CORS 500s).
const apiBaseUrl =
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined"
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : "http://localhost:8000");

const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(async (config) => {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
  }

  return config;
});

export default api;
