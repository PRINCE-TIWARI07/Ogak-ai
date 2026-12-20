import api from "./axios.js";
import { supabase } from "./supabase.js";

const FRAME_SEPARATOR = /\r?\n\r?\n/;

/**
 * Consume a Server-Sent Events response with fetch + ReadableStream.
 *
 * Native EventSource cannot attach the Supabase Authorization header, so the
 * app uses fetch streaming instead. `onEvent(event, payload)` may throw to
 * abort parsing (for example on an `error` event).
 */
export async function streamSse({ path, body, signal, onEvent }) {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const baseUrl = (api.defaults.baseURL || "").replace(/\/+$/, "");

  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    credentials: "include",
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;

    try {
      const data = await response.json();
      message = data?.message || message;
    } catch {
      // Non-JSON error body.
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (!response.body) {
    throw new Error("Streaming is not supported in this browser");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleFrame = (frame) => {
    if (!frame.trim() || frame.startsWith(":")) {
      return;
    }

    let event = "message";
    const dataLines = [];

    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (!dataLines.length) {
      return;
    }

    let payload;

    try {
      payload = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }

    onEvent?.(event, payload);
  };

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    let match = FRAME_SEPARATOR.exec(buffer);

    while (match) {
      const frame = buffer.slice(0, match.index);
      buffer = buffer.slice(match.index + match[0].length);
      handleFrame(frame);
      match = FRAME_SEPARATOR.exec(buffer);
    }
  }

  if (buffer.trim()) {
    handleFrame(buffer);
  }
}
