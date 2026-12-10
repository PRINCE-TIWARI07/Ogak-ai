import { getModel } from "../config/llmModels.js";
import { buildAgentMessages } from "../prompt/buildMessages.js";
import { contentToText } from "./utils.js";

// Kept for the LangGraph path and non-streaming callers.
export const chatAgent = async (params = {}) => {
  const llm = await getModel("chat");
  const response = await llm.invoke(
    buildAgentMessages({
      agent: "chat",
      prompt: params.prompt,
      summary: params.summary,
      memories: params.memories,
      history: params.history,
    })
  );

  return {
    ...params,
    aiResponse: contentToText(response?.content),
  };
};
