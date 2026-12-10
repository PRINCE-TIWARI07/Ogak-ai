import { runAgentPipeline } from "../pipeline/runAgentPipeline.js";
import { createSseStream } from "../lib/sse.js";
import { isAbortError } from "../lib/errors.js";

const getUserId = (req) => {
  const userId = req.headers["x-user-id"];
  return typeof userId === "string" ? userId.trim() : "";
};

const errorPayload = (error) => {
  const status = Number(error?.status) || 500;

  return {
    status,
    message:
      status < 500 && error?.message
        ? error.message
        : "The assistant is temporarily unavailable. Please try again.",
  };
};

// POST /agent  (non-streaming, kept for compatibility)
export const agent = async (req, res) => {
  try {
    const result = await runAgentPipeline({
      userId: getUserId(req),
      conversationId: req.body?.conversationId,
      prompt: req.body?.prompt,
      regenerateMessageId: req.body?.regenerateMessageId || null,
    });

    return res.status(200).json({
      success: true,
      message: result.content,
      agent: result.agent,
      conversationId: result.conversationId,
      userMessageId: result.userMessageId,
      assistantMessageId: result.assistantMessageId,
    });
  } catch (error) {
    const { status, message } = errorPayload(error);

    if (status >= 500) {
      console.error("Agent error:", error);
    }

    return res.status(status).json({ success: false, message });
  }
};

// POST /agent/stream  (Server-Sent Events)
export const agentStream = async (req, res) => {
  if (!getUserId(req)) {
    return res.status(401).json({
      success: false,
      message: "Missing user identity. Please login again",
    });
  }

  const sse = createSseStream(res);
  const controller = new AbortController();
  let finished = false;

  const handleClose = () => {
    if (!finished) {
      // The client disconnected. Stop the provider call and persist whatever
      // was already generated.
      controller.abort();
    }
  };

  res.on("close", handleClose);

  try {
    const result = await runAgentPipeline({
      userId: getUserId(req),
      conversationId: req.body?.conversationId,
      prompt: req.body?.prompt,
      regenerateMessageId: req.body?.regenerateMessageId || null,
      signal: controller.signal,
      onMeta: (meta) => sse.write("meta", meta),
      onToken: (token) => sse.write("token", { token }),
    });

    finished = true;

    if (!sse.isClosed()) {
      sse.write("done", {
        message: result.content,
        agent: result.agent,
        conversationId: result.conversationId,
        userMessageId: result.userMessageId,
        assistantMessageId: result.assistantMessageId,
      });
    }
  } catch (error) {
    finished = true;

    if (!isAbortError(error) && !controller.signal.aborted && !sse.isClosed()) {
      const { status, message } = errorPayload(error);

      if (status >= 500) {
        console.error("Agent stream error:", error);
      }

      sse.write("error", { message });
    }
  } finally {
    finished = true;
    res.off?.("close", handleClose);
    sse.close();
  }
};
