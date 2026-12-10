import express from "express";
import {
  createConversation,
  getConversation,
  getConversationById,
  UpdateConversation,
  saveMessage,
  getMessage,
  deleteMessage,
  clearMessages,
} from "../controllers/chat.controller.js";

const router = express.Router();

router.post("/conversation", createConversation);
router.get("/getconversation", getConversation);
router.get("/conversation/:id", getConversationById);
router.put("/conversation", UpdateConversation);

router.post("/savemessage", saveMessage);
router.get("/message", getMessage);
router.delete("/message/:id", deleteMessage);
router.delete("/message", clearMessages);

export default router;
