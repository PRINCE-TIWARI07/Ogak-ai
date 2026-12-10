import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, Paperclip, Plus, Square } from "lucide-react";

const MAX_TEXTAREA_HEIGHT = 200;

function IconButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
    >
      {children}
    </button>
  );
}

function ChatInput({ onSend, isLoading = false, onStop }) {
  const [value, setValue] = useState("");
  const textareaRef = useRef(null);

  // Auto-grow the textarea up to a maximum height, then let it scroll.
  useEffect(() => {
    const element = textareaRef.current;

    if (!element) {
      return;
    }

    element.style.height = "auto";

    const nextHeight = Math.min(element.scrollHeight, MAX_TEXTAREA_HEIGHT);

    element.style.height = `${nextHeight}px`;
    element.style.overflowY =
      element.scrollHeight > MAX_TEXTAREA_HEIGHT ? "auto" : "hidden";
  }, [value]);

  const submit = () => {
    const text = value.trim();

    if (!text || isLoading) {
      return;
    }

    onSend?.(text);
    setValue("");
    textareaRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  };

  const canSend = value.trim().length > 0 && !isLoading;

  return (
    <div className="shrink-0 px-3 pb-3 pt-1 sm:px-4 sm:pb-4">
      <div className="mx-auto w-full max-w-3xl">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="rounded-[26px] border border-white/[0.08] bg-[#1c1f26] px-2 py-2 shadow-[0_10px_35px_rgba(0,0,0,0.28)] transition-all duration-200 focus-within:border-white/[0.16] focus-within:bg-[#1f232b] focus-within:shadow-[0_0_0_3px_rgba(139,92,246,0.07),0_10px_35px_rgba(0,0,0,0.3)] sm:px-2.5"
        >
          <div className="flex items-end gap-0.5 sm:gap-1">
            <div className="flex items-center">
              <IconButton label="Attach file">
                <Paperclip size={18} strokeWidth={1.8} />
              </IconButton>

              <IconButton label="Add content">
                <Plus size={18} strokeWidth={1.8} />
              </IconButton>
            </div>

            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message OgakAI"
              aria-label="Message OgakAI"
              className="max-h-[200px] min-h-9 flex-1 resize-none bg-transparent px-1 py-[7px] text-[15px] leading-6 text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />

            <div className="flex items-center">
              <IconButton label="Voice input">
                <Mic size={18} strokeWidth={1.8} />
              </IconButton>

              {isLoading && onStop ? (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="Stop generating"
                  className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-all hover:bg-slate-200 active:scale-95"
                >
                  <Square size={12} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="Send message"
                  className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-all hover:bg-slate-200 active:scale-95 disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-white/30 disabled:active:scale-100"
                >
                  <ArrowUp size={18} strokeWidth={2.4} />
                </button>
              )}
            </div>
          </div>
        </form>

        <p className="mt-2 text-center text-[11px] leading-4 text-slate-500">
          OgakAI can make mistakes. Check important information.
        </p>
      </div>
    </div>
  );
}

export default ChatInput;
