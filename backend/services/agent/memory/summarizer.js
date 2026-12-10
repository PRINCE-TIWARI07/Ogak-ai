import { getModel } from "../config/llmModels.js";

const MAX_SUMMARY_CHARS = 1800;
const MAX_MESSAGE_CHARS = 1000;

const toText = (content) => {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
      .join("");
  }

  return "";
};

const renderMessage = (message) => {
  const role = message.role === "assistant" ? "Assistant" : "User";
  const content = String(message.content ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_MESSAGE_CHARS);

  return `${role}: ${content}`;
};

/**
 * Generate/refresh a rolling summary. Kept separate from the service so tests
 * can inject a deterministic summarizer without touching an LLM provider.
 */
export async function summarizeConversation({ previous = "", messages = [] }) {
  const llm = await getModel("chat");

  const transcript = messages
    .filter((message) => message?.content)
    .map(renderMessage)
    .join("\n");

  const prompt = `You maintain a rolling summary of a conversation for an AI assistant.

Previous summary:
${previous || "(none)"}

New messages:
${transcript || "(none)"}

Write an updated summary. Requirements:
- Preserve durable facts, user preferences, ongoing projects, technical stack, decisions, constraints, and open tasks.
- Keep exact names, versions, file paths, and numbers when they matter.
- Do not invent information that is not present.
- Do not include greetings, filler, or secrets such as passwords, API keys or tokens.
- Use short Markdown bullet points.
- Stay under ${MAX_SUMMARY_CHARS} characters.

Return only the updated summary.`;

  const response = await llm.invoke(prompt);
  const summary = toText(response?.content).trim().slice(0, MAX_SUMMARY_CHARS);

  return summary;
}
