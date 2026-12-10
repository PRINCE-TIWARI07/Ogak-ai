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

export async function* streamAgent(agent, params = {}, { signal } = {}) {
  if (signal?.aborted) {
    throw abortError();
  }

  const prepared = await prepare(agent, params);
  const llm = await modelFor(agent);
  const messages = buildAgentMessages(prepared);

  let emitted = false;

  try {
    const stream = await llm.stream(
      messages,
      signal ? { signal } : undefined
    );

    for await (const chunk of stream) {
      if (signal?.aborted) {
        throw abortError();
      }

      const text = contentToText(chunk?.content);

      if (text) {
        emitted = true;
        yield text;
      }
    }
  } catch (error) {
    if (error?.name === "AbortError" || signal?.aborted) {
      throw abortError();
    }

    // If tokens were already emitted, surface the failure. Otherwise fall back
    // to a one-shot invoke, which works even if the provider rejects streaming.
    if (emitted) {
      throw error;
    }

    console.error("Streaming failed, falling back to invoke:", error.message);

    const response = await llm.invoke(
      messages,
      signal ? { signal } : undefined
    );
    const text = contentToText(response?.content);

    if (text) {
      yield text;
    }
  }
}
