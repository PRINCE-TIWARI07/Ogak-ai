
import { getModel } from "../config/llmModels.js";

export const chatAgent = async (params) => {
    const llm = await getModel("chat");

    const systemprompt = "You are OgakAI, an intelligent AI assistant.";

    const response = await llm.invoke([
        {
            role: "system",
            content: systemprompt
        },
        ...(params.messages ?? [{ role: "user", content: params.prompt }])
    ]);

    return {
        ...params,
        aiResponse: response.content
    };
};
