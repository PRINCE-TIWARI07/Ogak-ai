import { getModel } from "../config/llmModels.js";
import { buildAgentMessages } from "../prompt/buildMessages.js";
import { contentToText } from "./utils.js";

export const codingAgent = async (params = {}) => {
  const llm = await getModel("coding");
  const response = await llm.invoke(
    buildAgentMessages({
      agent: "coding",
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
