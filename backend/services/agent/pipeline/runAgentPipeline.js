import { invokeAgent, isSupportedAgent, streamAgent } from "../agents/registry.js";
import { router as routeAgent } from "../graph/router.js";
import {
  badRequest,
  tooLarge,
  upstream,
} from "../lib/errors.js";
import * as chatClient from "../lib/chatClient.js";
import { requireObjectId, requireUserId } from "../memory/validation.js";
import { historyService, memoryService, summaryService } from "../memory/index.js";
import { maybeExtractMemories } from "../memory/extractor.js";
import { scheduleBackground } from "../lib/background.js";
import { HISTORY_MAX_MESSAGES } from "../../../shared/memory/keys.js";

const MAX_PROMPT_CHARS = 32_000;

const safe = async (operation, fallback, label) => {
  try {
    return await operation();
  } catch (error) {
    console.error(`[agent] ${label} failed: ${error.message}`);
    return fallback;
  }
};

const toUiMessage = (message) => ({
  id: String(message?._id ?? message?.id ?? ""),
  role: message?.role === "assistant" ? "assistant" : "user",
  content: String(message?.content ?? ""),
  createdAt: message?.createdAt ?? new Date().toISOString(),
});

/**
 * One pipeline for streaming and non-streaming requests:
 *
 * validate -> ownership -> summary/memories/history -> route -> generate
 * -> persist assistant -> update Redis history -> async summary/extraction
 */
export async function runAgentPipeline({
  userId: rawUserId,
  conversationId: rawConversationId,
  prompt: rawPrompt,
  regenerateMessageId = null,
  signal,
  onMeta,
  onToken,
} = {}) {
  const userId = requireUserId(rawUserId);
  const conversationId = requireObjectId(rawConversationId, "conversationId");
  const prompt = String(rawPrompt ?? "").trim();

  if (!prompt) {
    throw badRequest("prompt is required");
  }

  if (prompt.length > MAX_PROMPT_CHARS) {
    throw tooLarge("Message is too long");
  }

  // 1. Ownership is verified by the Chat Service before any generation.
  await chatClient.getConversation(userId, conversationId);

  // 2. Bounded context sources.
  const [summary, memories] = await Promise.all([
    safe(() => summaryService.getSummary(userId, conversationId), null, "summary"),
    safe(() => memoryService.retrieveRelevant(userId, prompt, 8), [], "memories"),
  ]);

  let history = await safe(
    () => historyService.getRecent(userId, conversationId, HISTORY_MAX_MESSAGES * 2),
    [],
    "history"
  );

  if (!history.length) {
    history = await safe(
      async () => {
        const rows = await chatClient.getMessages(userId, conversationId, {
          limit: HISTORY_MAX_MESSAGES * 2,
        });
        await historyService.appendMany(userId, conversationId, rows);
        return rows.map(toUiMessage);
      },
      [],
      "history backfill"
    );
  }

  // 3. Regeneration replaces the previous assistant answer.
  if (regenerateMessageId) {
    const messageId = requireObjectId(regenerateMessageId, "message id");

    await safe(
      () => chatClient.deleteMessage(userId, messageId),
      null,
      "delete regenerated message"
    );
    await safe(
      () => historyService.popLeadingAssistant(userId, conversationId),
      null,
      "history pop assistant"
    );

    while (history.length && history[history.length - 1].role === "assistant") {
      history = history.slice(0, -1);
    }
  }

  // 4. Persist the user turn exactly once (the agent owns writes).
  let savedUserMessage = null;

  if (!regenerateMessageId) {
    savedUserMessage = await chatClient.saveMessage(userId, {
      conversationId,
      role: "user",
      content: prompt,
    });

    await safe(
      () => historyService.append(userId, conversationId, savedUserMessage),
      null,
      "history append user"
    );
  }

  // 5. Route. A router failure must never fail the request.
  const routing = await safe(
    () =>
      routeAgent({
        prompt,
        summary: summary?.summary ?? "",
        history,
      }),
    { agent: "chat" },
    "router"
  );

  const routedAgent = routing?.agent;
  const agent = isSupportedAgent(routedAgent) ? routedAgent : "chat";

  if (routedAgent && routedAgent !== agent) {
    console.warn(
      `[agent] ${routedAgent} is not available; falling back to chat`
    );
  }

  onMeta?.({
    agent,
    conversationId,
    userMessageId: savedUserMessage
      ? String(savedUserMessage._id ?? savedUserMessage.id ?? "")
      : null,
  });

  const generateParams = {
    prompt,
    summary: summary?.summary ?? "",
    memories,
    history,
  };

  // 6. Generate.
  let content = "";

  const persistAssistant = async (text) => {
    const trimmed = String(text ?? "").trim();

    if (!trimmed) {
      return null;
    }

    try {
      const saved = await chatClient.saveMessage(userId, {
        conversationId,
        role: "assistant",
        content: trimmed,
      });

      await safe(
        () => historyService.append(userId, conversationId, saved),
        null,
        "history append assistant"
      );

      return saved;
    } catch (error) {
      // The user already received the streamed answer; do not turn a
      // persistence failure into a visible generation failure.
      console.error("[agent] Failed to persist assistant message:", error.message);
      return null;
    }
  };

  let assistantMessage = null;

  try {
    if (onToken) {
      for await (const token of streamAgent(agent, generateParams, { signal })) {
        content += token;
        onToken(token);
      }
    } else {
      content = await invokeAgent(agent, generateParams);
    }
  } catch (error) {
    // Persist a partial answer if the client disconnected or the provider
    // failed after emitting tokens.
    if (content.trim()) {
      assistantMessage = await persistAssistant(content);
    }

    throw error;
  }

  content = content.trim();

  if (!content) {
    throw upstream("The model returned an empty response. Please try again.");
  }

  assistantMessage = await persistAssistant(content);

  // 7. Reset/refine derived memory asynchronously. Never block the response.
  const summaryMessages = [
    ...history,
    { role: "user", content: prompt },
    { role: "assistant", content },
  ];

  const background = Promise.allSettled([
    safe(
      () =>
        summaryService.maybeSummarize(
          userId,
          conversationId,
          summaryMessages,
          summary
        ),
      null,
      "summarize"
    ),
    maybeExtractMemories({
      userId,
      conversationId,
      message: prompt,
      recentMessages: summaryMessages,
      memoryService,
    }),
  ]);

  // Keep the serverless function alive until summary/extraction finish.
  scheduleBackground(background);

  return {
    agent,
    content,
    conversationId,
    userMessageId: savedUserMessage
      ? String(savedUserMessage._id ?? savedUserMessage.id ?? "")
      : null,
    assistantMessageId: assistantMessage?._id
      ? String(assistantMessage._id)
      : null,
  };
}
