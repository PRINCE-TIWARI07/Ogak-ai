import mongoose from "mongoose";
const conversationSchema = new mongoose.Schema({
    title:{
         type:String,
         default:"New Chat"
    },
    userId:{
        type:String,

    }
},{
    timestamps : true
})

const Converstaion = mongoose.model("Converstaion", conversationSchema)
export default Converstaion
