import { getModel } from "../config/llmModels.js";

const AGENTS = ["chat", "search", "coding", "vision", "pdf", "ppt"];

const truncate = (value, max) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

const renderHistory = (history = []) =>
  history
    .slice(-6)
    .map((message) => {
      const role = message.role === "assistant" ? "Assistant" : "User";
      return `${role}: ${truncate(message.content, 240)}`;
    })
    .join("\n");

export const parseAgentName = (raw) => {
  const text = String(raw ?? "");

  const read = (value) => {
    const agent = String(value ?? "").trim().toLowerCase();
    return AGENTS.includes(agent) ? agent : null;
  };

  try {
    const parsed = JSON.parse(text);
    const agent = read(parsed?.agent);
    if (agent) {
      return agent;
    }
  } catch {
    // Fall through to tolerant extraction.
  }

  for (const match of [
    /\{[\s\S]*\}/.exec(text)?.[0],
    /"agent"\s*:\s*"([a-z]+)"/i.exec(text)?.[1],
  ].filter(Boolean)) {
    if (AGENTS.includes(match)) {
      return match;
    }

    try {
      const parsed = JSON.parse(match);
      const agent = read(parsed?.agent);
      if (agent) {
        return agent;
      }
    } catch {
      // Ignore.
    }
  }

  const lower = text.toLowerCase();
  return AGENTS.find((agent) => new RegExp(`\\b${agent}\\b`).test(lower)) ?? "chat";
};

const buildRouterPrompt = ({ prompt, summary, history }) => `# ROLE

You are the routing layer of OgakAI, a multi-agent AI system. Select exactly one specialist for the user's request. You never answer the question yourself.

# SPECIALISTS

1. chat - general conversation, explanations, brainstorming, writing, summarization, follow-ups.
2. search - questions that require current events, live data, news, or external sources.
3. coding - writing, debugging, reviewing or explaining code, architecture, APIs, algorithms, databases.
4. vision - image analysis. Requires an attached image.
5. pdf - PDF analysis. Requires an attached PDF.
6. ppt - presentation generation. Requires presentation context.

# RULES

- Understand intent, not just keywords.
- Prefer chat when no specialist is clearly better.
- If the request references an image, PDF or presentation but no attachment is provided, choose chat and let the chat agent explain what it needs.
- Choose exactly one agent from: ${AGENTS.join(", ")}.

# CONVERSATION CONTEXT

Summary:
${summary ? truncate(summary, 1200) : "(none)"}

Recent messages:
${renderHistory(history) || "(none)"}

# USER MESSAGE

${truncate(prompt, 2000)}

# OUTPUT

Return ONLY valid JSON:
{"agent":"chat","reason":"brief explanation"}`;

export const router = async (params = {}) => {
  const { prompt, summary = "", history = [] } = params;
  const llm = await getModel("router");
  const response = await llm.invoke(buildRouterPrompt({ prompt, summary, history }));

  const agent = parseAgentName(response?.content);

  return {
    ...params,
    agent,
  };
};
