import { getModel } from "../config/llmModels.js";
import { buildAgentMessages } from "../prompt/buildMessages.js";
import { notImplemented } from "../lib/errors.js";
import { performSearch } from "./search.agent.js";
import { abortError, contentToText } from "./utils.js";

// Only specialists that can run without file storage are enabled. The router
// may still return vision/pdf/ppt when a user references a file; the pipeline
// falls back to chat in that case.
export const SUPPORTED_AGENTS = new Set(["chat", "coding", "search"]);

export const isSupportedAgent = (agent) => SUPPORTED_AGENTS.has(agent);

const modelFor = async (agent) => {
  const model = await getModel(agent === "search" ? "chat" : agent);
  return model ?? (await getModel("chat"));
};

const prepare = async (agent, params) => {
  if (!SUPPORTED_AGENTS.has(agent)) {
    throw notImplemented(
      `${agent} is not available yet. It requires file support that is not configured.`
    );
  }

  const prepared = {
    agent,
    prompt: params.prompt,
    summary: params.summary,
    memories: params.memories,
    history: params.history,
  };

  if (agent === "search") {
    prepared.searchResults = await performSearch(params.prompt);
  }

  return prepared;
};

export async function invokeAgent(agent, params = {}) {
  const prepared = await prepare(agent, params);
  const llm = await modelFor(agent);
  const response = await llm.invoke(buildAgentMessages(prepared));

  return contentToText(response?.content);
}

const FIRST_TOKEN_TIMEOUT_MS = Number(
  process.env.AGENT_FIRST_TOKEN_TIMEOUT_MS || 20_000
);

const withTimeout = (promise, ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Model request timed out after ${ms}ms`));
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    promise
      .then((value) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        reject(error);
      });
  });

export async function* streamAgent(agent, params = {}, { signal } = {}) {
  if (signal?.aborted) {
    throw abortError();
  }

  const prepared = await prepare(agent, params);
  const llm = await modelFor(agent);
  const messages = buildAgentMessages(prepared);

  let emitted = false;
  let streamError = null;

  // Abort the provider stream if it neither yields a token nor errors within
  // the timeout, so the caller can fall back to a one-shot invoke instead of
  // waiting forever.
  const attempt = new AbortController();
  const onUserAbort = () => attempt.abort();
  signal?.addEventListener("abort", onUserAbort, { once: true });

  let timer = setTimeout(() => {
    streamError = new Error(
      `Model did not emit a token within ${FIRST_TOKEN_TIMEOUT_MS}ms`
    );
    attempt.abort();
  }, FIRST_TOKEN_TIMEOUT_MS);

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  try {
    const stream = await llm.stream(messages, { signal: attempt.signal });

    for await (const chunk of stream) {
      if (signal?.aborted) {
        throw abortError();
      }

      const text = contentToText(chunk?.content);

      if (text) {
        clearTimer();
        emitted = true;
        yield text;
      }
    }
  } catch (error) {
    if (signal?.aborted) {
      throw abortError();
    }

    if (emitted) {
      throw error;
    }

    streamError = streamError || error;
  } finally {
    clearTimer();
    signal?.removeEventListener("abort", onUserAbort);
  }

  if (emitted) {
    return;
  }

  // The stream failed or ended without any content. Fall back to a one-shot
  // invoke, which is reliable even when a provider rejects streaming.
  console.error(
    "Streaming failed, falling back to invoke:",
    streamError?.message || "empty stream"
  );

  const response = await withTimeout(
    llm.invoke(messages, signal ? { signal } : undefined),
    FIRST_TOKEN_TIMEOUT_MS,
    signal
  );
  const text = contentToText(response?.content);

  if (text) {
    yield text;
  }
}
