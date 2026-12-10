import { getModel } from "../config/llmModels.js";
import { buildAgentMessages } from "../prompt/buildMessages.js";
import { contentToText } from "./utils.js";

const TAVILY_URL = "https://api.tavily.com/search";
const TIMEOUT_MS = 8_000;

/**
 * Optional live web search. If no TAVILY_API_KEY is configured we return null
 * (not fabricated results) so the prompt can tell the model to be explicit
 * about freshness.
 */
export async function performSearch(query) {
  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(TAVILY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: String(query ?? "").slice(0, 400),
        max_results: 5,
        include_answer: false,
        search_depth: "basic",
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error(`Search provider error: HTTP ${response.status}`);
      return [];
    }

    const data = await response.json();

    return (Array.isArray(data?.results) ? data.results : [])
      .slice(0, 5)
      .map((result) => ({
        title: result.title,
        url: result.url,
        content: result.content,
      }));
  } catch (error) {
    console.error("Search request failed:", error.message);
    return [];
  }
}

// Kept for the LangGraph path. The main pipeline uses the registry so it can
// stream and can pass search results through.
export const searchAgent = async (params = {}) => {
  const llm = await getModel("search");
  const searchResults = await performSearch(params.prompt);

  const response = await llm.invoke(
    buildAgentMessages({
      agent: "search",
      prompt: params.prompt,
      summary: params.summary,
      memories: params.memories,
      history: params.history,
      searchResults,
    })
  );

  return {
    ...params,
    aiResponse: contentToText(response?.content),
  };
};
