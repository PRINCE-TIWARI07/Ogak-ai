import axios from "axios"
import { graph } from "../graph/graph.js"

export const agent = async(req,res)=>{
    try{
        const { prompt , conversationId } = req.body
        const userId = req.headers["x-user-id"]

        if (!prompt || !conversationId) {
            return res.status(400).json({
                success: false,
                message: "prompt and conversationId are required"
            })
        }

        await axios.post(`${process.env.CHAT_SERVICE}/chat/savemessage`,{
            conversationId,
            role:"user",
            content: prompt
        }, {
            headers: userId ? { "x-user-id": userId } : {}
        })
        const result = await graph.invoke({
            prompt,
            conversationId
        })
        const response = result.aiResponse
        return res.status(200).json(response)

    }catch(error){
        return res.status(500).json({
            message:`agent error ${error}`
        })

    }
}
