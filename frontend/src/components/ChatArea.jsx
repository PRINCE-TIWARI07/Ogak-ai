import { useCallback, useState } from "react";
import Nav from "./Nav.jsx";
import MessageList from "./MessageList.jsx";
import ChatInput from "./ChatInput.jsx";

const DEFAULT_MODEL = "OgakAI 1.0";

const createId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const createMessage = (role, content) => ({
  id: createId(),
  role,
  content,
  createdAt: new Date().toISOString(),
});

const toFileName = (value) =>
  (value || "ogakai-chat")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "ogakai-chat";

/**
 * ChatArea keeps the presentation state (draft-related UI, model, local demo
 * messages) and delegates all backend work to `onSend`.
 *
 * Message shape expected by MessageList:
 *   { id: string, role: "user" | "assistant", content: string }
 *
 * Props:
 * - messages: optional external message list (for Redux / API integration)
 * - onSend(content, message): called right after the user message is added
 * - isLoading: shows the typing indicator and disables sending
 * - onStop: optional, turns the send button into a stop button while loading
 * - onRegenerate(message): optional handler for the regenerate action
 * - onNewChat(): optional handler for "new chat"
 * - model / onModelChange: optional controlled model selector
 * - title: used in the nav / exported file name
 */
function ChatArea({
  messages,
  onSend,
  isLoading = false,
  onStop,
  onRegenerate,
  onNewChat,
  onClear,
  onOpenMemory,
  onOpenSidebar,
  model,
  onModelChange,
  title = "New chat",
  error = null,
}) {
  const isControlled = messages !== undefined;

  const [localMessages, setLocalMessages] = useState(() => messages ?? []);
  const [localModel, setLocalModel] = useState(model ?? DEFAULT_MODEL);

  // Uncontrolled mode renders its own demo list. Controlled mode renders the
  // parent's list (Redux / API). In controlled mode, `onSend` should append
  // the user message synchronously before awaiting the network request.
  const visibleMessages = isControlled ? messages : localMessages;

  const activeModel = model ?? localModel;

  const handleModelChange = (nextModel) => {
    if (model === undefined) {
      setLocalModel(nextModel);
    }

    onModelChange?.(nextModel);
  };

  const handleSend = useCallback(
    (content) => {
      const text = content.trim();

      if (!text || isLoading) {
        return;
      }

      const userMessage = createMessage("user", text);

      // Local demo mode: show the message immediately. Controlled mode lets
      // the parent append it (synchronously) through `onSend`.
      if (!isControlled) {
        setLocalMessages((previous) => [...previous, userMessage]);
      }

      onSend?.(text, userMessage);
    },
    [isControlled, isLoading, onSend]
  );

  const handleNewChat = () => {
    onNewChat?.();

    if (!isControlled) {
      setLocalMessages([]);
    }
  };

  const handleClearConversation = () => {
    onClear?.();

    if (!isControlled) {
      setLocalMessages([]);
    }
  };

  const handleExport = () => {
    if (!visibleMessages.length) {
      return;
    }

    const markdown = visibleMessages
      .map(
        (message) =>
          `## ${message.role === "user" ? "You" : "OgakAI"}\n\n${message.content}`
      )
      .join("\n\n---\n\n");

    const blob = new Blob([markdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `${toFileName(title)}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0d0f14] text-slate-100 antialiased">
      <Nav
        title={title}
        model={activeModel}
        onModelChange={handleModelChange}
        onNewChat={handleNewChat}
        onClear={handleClearConversation}
        onExport={handleExport}
        onOpenMemory={onOpenMemory}
        onOpenSidebar={onOpenSidebar}
      />

      <MessageList
        messages={visibleMessages}
        isLoading={isLoading}
        onSuggestion={handleSend}
        onRegenerate={onRegenerate}
      />

      {error && (
        <div className="shrink-0 px-3 sm:px-4">
          <div className="mx-auto w-full max-w-3xl">
            <div
              role="alert"
              className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-[12px] leading-5 text-red-200"
            >
              {error}
            </div>
          </div>
        </div>
      )}

      <ChatInput onSend={handleSend} isLoading={isLoading} onStop={onStop} />
    </div>
  );
}

export default ChatArea;
