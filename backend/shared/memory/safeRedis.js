// Wrap Redis calls so a memory/cache outage degrades to MongoDB or the
// Chat Service instead of failing the request. This helper is intentionally
// dependency-free so it can be imported by any service.

export const withRedisFallback = async (
  operation,
  fallback = null,
  label = "redis"
) => {
  try {
    return await operation();
  } catch (error) {
    console.error(`[${label}] Redis operation failed: ${error.message}`);
    return fallback;
  }
};

export const parseJson = (value, fallback = null) => {
  if (typeof value !== "string" || !value) {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};
