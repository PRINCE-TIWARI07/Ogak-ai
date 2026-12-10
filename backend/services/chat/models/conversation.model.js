import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      default: "New Chat",
    },
    userId: {
      type: String,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// The sidebar and ownership checks always filter by userId and order by
// activity, so index that combination instead of scanning the collection.
conversationSchema.index({ userId: 1, updatedAt: -1 });

// Keep the historical model name so existing documents keep resolving.
const Converstaion = mongoose.model("Converstaion", conversationSchema);

export default Converstaion;
