// Vercel request context symbol used by @vercel/functions waitUntil.
// Reading it directly avoids adding a runtime dependency just for one call.
const REQUEST_CONTEXT = Symbol.for("@vercel/request-context");

/**
 * Keep the serverless invocation alive for work that happens after the HTTP
 * response has finished (summary refresh, memory extraction). On Vercel,
 * waitUntil extends the function lifetime; locally and in containers the
 * promise keeps running in the process anyway.
 */
export function scheduleBackground(promise) {
  const context = globalThis[REQUEST_CONTEXT]?.get?.();

  if (context?.waitUntil) {
    try {
      context.waitUntil(promise);
      return;
    } catch {
      // Fall through: the promise is already running.
    }
  }
}
