import { ChatGroq } from "@langchain/groq"
import { ChatGoogleGenerativeAI } from "@langchain/google-genai"


const groq = new ChatGroq({
    model: "openai/gpt-oss-120b",
    temperature: 0,
    maxTokens: undefined,
    maxRetries: 2,
    
})


const gemini = new ChatGoogleGenerativeAI({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    temperature: 0,
    maxRetries: 2,
    
})

export const getModel = async(agent)=>{
    switch (agent){
        case "router":
            return groq;
        case "chat":
            return groq;

        case "search":
            return groq;
        // Gemini's streaming endpoint has been unreliable (503 high demand /
        // stalls before the first token), which left coding replies hanging.
        // Use the fast, streaming-capable Groq model instead.
        case "coding":
            return groq;

        case "pdf":
            return groq;

        case "ppt":
            return groq;

        case "vision":
            return gemini;
            default:
                return groq
    }
}