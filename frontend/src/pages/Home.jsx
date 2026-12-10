import { useCallback, useEffect, useRef, useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { useDispatch, useSelector } from "react-redux";
import { supabase } from "../utils/supabase.js";
import api from "../utils/axios.js";
import Sidebar from "../components/Sidebar.jsx";
import ChatArea from "../components/ChatArea.jsx";
import Artifact from "../components/Artifact.jsx";
import MemoryPanel from "../components/MemoryPanel.jsx";
import { createConversation } from "../features/createConversation.js";
import { getMessages, clearMessages as clearMessagesApi } from "../features/messageApi.js";
import { sendMessage, sendMessageStream } from "../features/agentApi.js";
import { clearConversationMemory } from "../features/memoryApi.js";
import {
  addConversation,
  addMessage,
  appendToMessage,
  removeMessage,
  replaceMessage,
  setMessages,
  setMessagesError,
  setMessagesLoading,
  setSelectedConversation,
  updateConversation,
} from "../redux/conversationSlice.js";

const createUiId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const friendlyError = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

const assistantMessageFrom = (data) => ({
  id: data.assistantMessageId || createUiId(),
  role: "assistant",
  content: data.message,
  createdAt: new Date().toISOString(),
});

function Home() {
  const user = useSelector((state) => state.user.userData);
  const {
    selectedConversation,
    messages,
    isLoading,
    messagesError,
  } = useSelector((state) => state.conversation);

  const dispatch = useDispatch();
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const creatingRef = useRef(null);
  const abortRef = useRef(null);
  const skipLoadRef = useRef(null);

  // Starts Google OAuth login using the previously used Google account when possible.
  const googleLogin = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error("Google login failed:", error.message);
    }
  };

  // Clears the backend Redis session + cookie, then signs out of Supabase.
  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error(
        "Backend logout failed:",
        error.response?.data || error.message
      );
    }

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error.message);
    }
  };

  const createNewConversation = useCallback(async () => {
    if (creatingRef.current) {
      return creatingRef.current;
    }

    const promise = createConversation()
      .then((conversation) => {
        dispatch(addConversation(conversation));
        // The transcript is intentionally empty; do not fetch and overwrite
        // the optimistic messages that are about to be added.
        skipLoadRef.current = conversation._id;
        dispatch(setSelectedConversation(conversation));
        dispatch(setMessages([]));
        return conversation;
      })
      .finally(() => {
        creatingRef.current = null;
      });

    creatingRef.current = promise;

    return promise;
  }, [dispatch]);

  // Load the transcript whenever the sidebar selection changes.
  useEffect(() => {
    const conversationId = selectedConversation?._id;

    if (!user || !conversationId) {
      dispatch(setMessages([]));
      return undefined;
    }

    if (skipLoadRef.current === conversationId) {
      skipLoadRef.current = null;
      return undefined;
    }

    let active = true;

    dispatch(setMessagesLoading(true));
    dispatch(setMessagesError(null));

    getMessages(conversationId, { limit: 100 })
      .then((rows) => {
        if (active) {
          dispatch(setMessages(rows));
        }
      })
      .catch((error) => {
        if (active) {
          dispatch(setMessagesError(friendlyError(error)));
        }
      })
      .finally(() => {
        if (active) {
          dispatch(setMessagesLoading(false));
        }
      });

    return () => {
      active = false;
    };
  }, [selectedConversation?._id, user, dispatch]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  const runAssistant = useCallback(
    async ({ conversationId, prompt, regenerateMessageId = null }) => {
      const controller = new AbortController();
      abortRef.current = controller;

      const assistantId = `pending-${createUiId()}`;
      let started = false;
      let streamed = "";

      const ensurePlaceholder = () => {
        if (started) {
          return;
        }

        started = true;
        dispatch(
          addMessage({
            id: assistantId,
            role: "assistant",
            content: "",
            createdAt: new Date().toISOString(),
          })
        );
      };

      dispatch(setMessagesLoading(true));
      dispatch(setMessagesError(null));

      try {
        await sendMessageStream(
          { conversationId, prompt, regenerateMessageId, signal: controller.signal },
          {
            onMeta: ensurePlaceholder,
            onToken: (token) => {
              ensurePlaceholder();
              streamed += token;
              dispatch(appendToMessage({ id: assistantId, token }));
            },
            onDone: (data) => {
              ensurePlaceholder();
              dispatch(
                replaceMessage({
                  id: assistantId,
                  message: assistantMessageFrom(data),
                })
              );
            },
          }
        );
      } catch (error) {
        if (error?.name === "AbortError") {
          if (started && !streamed.trim()) {
            dispatch(removeMessage(assistantId));
          }

          return;
        }

        // If the stream failed before producing anything, fall back to the
        // non-streaming endpoint so older proxies still work.
        if (!started) {
          try {
            const data = await sendMessage({
              conversationId,
              prompt,
              regenerateMessageId,
              signal: controller.signal,
            });

            dispatch(addMessage(assistantMessageFrom(data)));
          } catch (fallbackError) {
            dispatch(setMessagesError(friendlyError(fallbackError)));
          }
        } else {
          dispatch(setMessagesError(friendlyError(error)));
        }
      } finally {
        abortRef.current = null;
        dispatch(setMessagesLoading(false));
      }
    },
    [dispatch]
  );

  const handleSend = useCallback(
    async (content, optimisticMessage) => {
      const text = String(content ?? "").trim();

      if (!text || isLoading) {
        return;
      }

      let conversation = selectedConversation;
      const isNew = !conversation?._id;

      if (isNew) {
        try {
          conversation = await createNewConversation();
        } catch (error) {
          dispatch(setMessagesError(friendlyError(error)));
          return;
        }
      }

      if (!conversation?._id) {
        return;
      }

      dispatch(
        addMessage(
          optimisticMessage ?? {
            id: createUiId(),
            role: "user",
            content: text,
            createdAt: new Date().toISOString(),
          }
        )
      );

      if (isNew) {
        dispatch(
          updateConversation({
            _id: conversation._id,
            title: text.slice(0, 70),
          })
        );
      }

      await runAssistant({ conversationId: conversation._id, prompt: text });
    },
    [
      createNewConversation,
      dispatch,
      isLoading,
      runAssistant,
      selectedConversation,
    ]
  );

  const handleRegenerate = useCallback(
    async (assistantMessage) => {
      if (!selectedConversation?._id || isLoading || !assistantMessage?.id) {
        return;
      }

      const index = messages.findIndex(
        (message) => message.id === assistantMessage.id
      );

      if (index === -1) {
        return;
      }

      const previousUser = [...messages.slice(0, index)]
        .reverse()
        .find((message) => message.role === "user");

      if (!previousUser) {
        return;
      }

      dispatch(removeMessage(assistantMessage.id));

      await runAssistant({
        conversationId: selectedConversation._id,
        prompt: previousUser.content,
        regenerateMessageId: assistantMessage.id,
      });
    },
    [dispatch, isLoading, messages, runAssistant, selectedConversation]
  );

  const handleNewChat = useCallback(async () => {
    try {
      abortRef.current?.abort();
      await createNewConversation();
    } catch (error) {
      dispatch(setMessagesError(friendlyError(error)));
    }
  }, [createNewConversation, dispatch]);

  const handleClear = useCallback(async () => {
    if (!selectedConversation?._id) {
      return;
    }

    if (!window.confirm("Clear this conversation? Messages will be deleted.")) {
      return;
    }

    try {
      await clearMessagesApi(selectedConversation._id);

      try {
        await clearConversationMemory(selectedConversation._id);
      } catch (error) {
        // Derived memory cleanup is best-effort; the transcript still clears.
        console.error("Conversation memory cleanup failed:", error.message);
      }

      dispatch(setMessages([]));
      dispatch(setMessagesError(null));
    } catch (error) {
      dispatch(setMessagesError(friendlyError(error)));
    }
  }, [dispatch, selectedConversation]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  if (user) {
    return (
      <div className="h-screen flex bg-[#0d0f14] text-white overflow-hidden">
        <Sidebar
          onLogout={logout}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {sidebarOpen && (
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          />
        )}

        <div className="flex-1 min-w-0 min-h-0 flex">
          <ChatArea
            messages={messages}
            isLoading={isLoading}
            error={messagesError}
            title={selectedConversation?.title || "New chat"}
            onSend={handleSend}
            onStop={handleStop}
            onRegenerate={handleRegenerate}
            onNewChat={handleNewChat}
            onClear={handleClear}
            onOpenMemory={() => setMemoryOpen(true)}
            onOpenSidebar={() => setSidebarOpen(true)}
          />

          <Artifact />
        </div>

        {memoryOpen && (
          <MemoryPanel onClose={() => setMemoryOpen(false)} />
        )}
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-[#0d0f14] text-white overflow-hidden">
      <div></div>

      <div
        className="fixed inset-0 z-50 flex items-center justify-center
    bg-black/60 backdrop-blur-sm"
      >
        <div className="w-[340px] bg-[#13151c] border border-white/[0.08] rounded-2xl p-7 flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-[17px] font-semibold text-slate-100 tracking-tight">
              Welcome to OgakAI
            </h2>
            <p className="text-[13px] text-slate-500">
              Please login to continue using the app
            </p>
          </div>
          <button
            onClick={googleLogin} //google login api calling
            className="w-full flex items-center justify-center gap-3 
  rounded-xl border border-gray-700 bg-[#17191f] 
  px-4 py-3 text-sm font-medium text-white cursor-pointer
  transition-all duration-200 
  hover:bg-[#22252d] hover:border-gray-500 
  active:scale-[0.98] "
          >
            <FcGoogle size={20} />
            <span>Continue with Google</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default Home;
