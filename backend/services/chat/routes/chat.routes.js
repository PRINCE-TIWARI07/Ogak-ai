import express from "express";
import {
  createConversation,
  getConversation,
  UpdateConversation,
  saveMessage,
  getMessage,
} from "../controllers/chat.controller.js";

const router = express.Router();

router.post("/conversation", createConversation);
router.get("/getconversation", getConversation);
router.put("/conversation", UpdateConversation);
router.post("/savemessage", saveMessage);
router.get("/message", getMessage);

export default router;
