import { createSlice } from "@reduxjs/toolkit";

const conversationSlice = createSlice({
  name: "conversation",

  initialState: {
    conversations: [],
    selectedConversation: null,
    messages: [],
    isLoading: false,
    messagesError: null,
  },

  reducers: {
    setConversations: (state, action) => {
      state.conversations = action.payload;
    },

    addConversation: (state, action) => {
      state.conversations.unshift(action.payload);
    },

    updateConversation: (state, action) => {
      const payload = action.payload ?? {};
      const index = state.conversations.findIndex(
        (conversation) => conversation._id === payload._id
      );

      if (index === -1) {
        return;
      }

      const [conversation] = state.conversations.splice(index, 1);
      state.conversations.unshift({ ...conversation, ...payload });

      if (state.selectedConversation?._id === payload._id) {
        state.selectedConversation = {
          ...state.selectedConversation,
          ...payload,
        };
      }
    },

    setSelectedConversation: (state, action) => {
      state.selectedConversation = action.payload;
      state.messages = [];
      state.messagesError = null;
    },

    setMessages: (state, action) => {
      state.messages = action.payload;
    },

    addMessage: (state, action) => {
      state.messages.push(action.payload);
    },

    appendToMessage: (state, action) => {
      const { id, token } = action.payload;
      const message = state.messages.find((entry) => entry.id === id);

      if (message) {
        message.content += token;
      }
    },

    replaceMessage: (state, action) => {
      const { id, message } = action.payload;
      const index = state.messages.findIndex((entry) => entry.id === id);

      if (index === -1) {
        state.messages.push(message);
        return;
      }

      state.messages[index] = message;
    },

    removeMessage: (state, action) => {
      state.messages = state.messages.filter(
        (message) => message.id !== action.payload
      );
    },

    setMessagesLoading: (state, action) => {
      state.isLoading = action.payload;
    },

    setMessagesError: (state, action) => {
      state.messagesError = action.payload;
    },
  },
});

export const {
  setConversations,
  addConversation,
  updateConversation,
  setSelectedConversation,
  setMessages,
  addMessage,
  appendToMessage,
  replaceMessage,
  removeMessage,
  setMessagesLoading,
  setMessagesError,
} = conversationSlice.actions;

export default conversationSlice.reducer;
