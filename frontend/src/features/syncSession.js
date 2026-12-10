import api from "../utils/axios.js";

let inFlight = null;
let syncedToken = null;
let syncedUser = null;

export const resetSessionSync = () => {
  inFlight = null;
  syncedToken = null;
  syncedUser = null;
};

const syncSession = (session) => {
  const token = session?.access_token;

  if (!token) {
    return Promise.resolve(null);
  }

  if (syncedToken === token && syncedUser) {
    return Promise.resolve(syncedUser);
  }

  // Single-flight: React StrictMode and token refreshes share one login call.
  if (inFlight) {
    return inFlight;
  }

  inFlight = api
    .post("/auth/login", {}, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .then(({ data }) => {
      syncedToken = token;
      syncedUser = data.user;
      return data.user;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
};

export default syncSession;
