import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Converstaion",
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
    },
    content: String,
  },
  {
    timestamps: true,
  }
);

// Transcript reads and bounded history windows both use this ordering.
messageSchema.index({ conversationId: 1, createdAt: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;
