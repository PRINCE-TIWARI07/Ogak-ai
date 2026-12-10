import api from "../utils/axios.js";
import { streamSse } from "../utils/stream.js";

const payloadFor = ({ conversationId, prompt, regenerateMessageId }) => ({
  conversationId,
  prompt,
  ...(regenerateMessageId ? { regenerateMessageId } : {}),
});

export async function sendMessage({
  conversationId,
  prompt,
  regenerateMessageId,
  signal,
}) {
  const { data } = await api.post("/agent", payloadFor({ conversationId, prompt, regenerateMessageId }), {
    signal,
  });

  if (!data?.success || typeof data.message !== "string" || !data.message.trim()) {
    throw new Error(data?.message || "The assistant did not return a response");
  }

  return data;
}

/**
 * Streams the answer. Tokens are delivered through `onToken`, the final saved
 * message through `onDone`. If the stream ends with an SSE `error` event the
 * promise rejects so the caller can fall back to the non-streaming endpoint.
 */
export async function sendMessageStream(
  { conversationId, prompt, regenerateMessageId, signal },
  { onMeta, onToken, onDone } = {}
) {
  let done = null;
  let streamed = "";
  let failure = null;

  await streamSse({
    path: "/agent/stream",
    body: payloadFor({ conversationId, prompt, regenerateMessageId }),
    signal,
    onEvent: (event, payload) => {
      if (event === "meta") {
        onMeta?.(payload);
        return;
      }

      if (event === "token") {
        const token = payload?.token ?? "";
        streamed += token;
        onToken?.(token);
        return;
      }

      if (event === "done") {
        done = payload;
        onDone?.(payload);
        return;
      }

      if (event === "error") {
        failure = new Error(payload?.message || "The assistant could not finish.");
      }
    },
  });

  if (failure) {
    throw failure;
  }

  return {
    done,
    content: done?.message ?? streamed,
  };
}
