
import axios from "axios";
import { supabase } from "./supabase.js";

// Local development runs the gateway on port 8000. On a deployed host the
// gateway is served from the same origin (Vercel Services or the Docker
// reverse proxy), so API calls stay relative and the session cookie remains
// first-party. VITE_API_URL overrides this when the API lives elsewhere.
const isLocalHostname = (hostname) =>
  hostname === "localhost" ||
  hostname === "127.0.0.1" ||
  hostname === "::1" ||
  /^10\./.test(hostname) ||
  /^192\.168\./.test(hostname) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);

const apiBaseUrl =
  import.meta.env.VITE_API_URL ??
  (typeof window !== "undefined"
    ? isLocalHostname(window.location.hostname)
      ? `${window.location.protocol}//${window.location.hostname}:8000`
      : ""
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
