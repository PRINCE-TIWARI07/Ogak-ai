import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import {
  Check,
  Copy,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import "highlight.js/styles/github-dark.css";

const SUGGESTIONS = [
  "Explain a complex topic simply",
  "Write a product spec for a new feature",
  "Help me debug a React component",
  "Draft a professional email",
];

const copyText = async (text) => {
  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard API is not available");
  }

  await navigator.clipboard.writeText(text);
};

// ReactMarkdown passes a `node` prop to custom renderers. Strip it before
// spreading the remaining props onto a DOM element.
const clean = ({ node, ...props }) => {
  void node;
  return props;
};

function CodeBlock({ children }) {
  const preRef = useRef(null);
  const timerRef = useRef(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const codeChild = Array.isArray(children) ? children[0] : children;
  const className = codeChild?.props?.className ?? "";
  const language = /language-([\w-]+)/.exec(className)?.[1] ?? "code";

  const handleCopy = async () => {
    try {
      await copyText(preRef.current?.innerText ?? "");
      setCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error("Unable to copy code:", error.message);
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0d11]">
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-3 py-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          {language === "code" ? "Code" : language}
        </span>

        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
          aria-label="Copy code"
        >
          {copied ? (
            <Check size={12} className="text-emerald-400" />
          ) : (
            <Copy size={12} />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <pre
        ref={preRef}
        className="ogak-code overflow-x-auto p-4 text-[13px] leading-6"
      >
        {children}
      </pre>
    </div>
  );
}

const markdownComponents = {
  h1: (props) => (
    <h1
      {...clean(props)}
      className="mb-3 mt-7 text-2xl font-semibold tracking-tight text-slate-100 first:mt-0"
    />
  ),
  h2: (props) => (
    <h2
      {...clean(props)}
      className="mb-2.5 mt-6 text-xl font-semibold tracking-tight text-slate-100 first:mt-0"
    />
  ),
  h3: (props) => (
    <h3
      {...clean(props)}
      className="mb-2 mt-5 text-[17px] font-semibold text-slate-100 first:mt-0"
    />
  ),
  h4: (props) => (
    <h4
      {...clean(props)}
      className="mb-2 mt-4 text-[15px] font-semibold text-slate-100 first:mt-0"
    />
  ),
  p: (props) => (
    <p
      {...clean(props)}
      className="mb-3.5 leading-7 text-slate-200 last:mb-0"
    />
  ),
  strong: (props) => (
    <strong {...clean(props)} className="font-semibold text-white" />
  ),
  em: (props) => <em {...clean(props)} className="italic" />,
  ul: (props) => (
    <ul
      {...clean(props)}
      className="mb-3.5 list-disc space-y-1.5 pl-5 leading-7 marker:text-slate-500"
    />
  ),
  ol: (props) => (
    <ol
      {...clean(props)}
      className="mb-3.5 list-decimal space-y-1.5 pl-5 leading-7 marker:text-slate-500"
    />
  ),
  li: (props) => <li {...clean(props)} className="pl-0.5" />,
  a: (props) => (
    <a
      {...clean(props)}
      target="_blank"
      rel="noreferrer noopener"
      className="text-indigo-300 underline decoration-indigo-400/40 underline-offset-2 transition-colors hover:text-indigo-200"
    />
  ),
  blockquote: (props) => (
    <blockquote
      {...clean(props)}
      className="my-4 border-l-2 border-indigo-400/40 pl-4 italic text-slate-400"
    />
  ),
  hr: (props) => (
    <hr {...clean(props)} className="my-6 border-white/[0.08]" />
  ),
  table: (props) => (
    <div className="my-4 overflow-x-auto rounded-xl border border-white/[0.08]">
      <table
        {...clean(props)}
        className="w-full border-collapse text-left text-[13px]"
      />
    </div>
  ),
  thead: (props) => <thead {...clean(props)} className="bg-white/[0.03]" />,
  th: (props) => (
    <th
      {...clean(props)}
      className="border-b border-white/[0.08] px-3 py-2 font-semibold text-slate-200"
    />
  ),
  td: (props) => (
    <td
      {...clean(props)}
      className="border-b border-white/[0.05] px-3 py-2 text-slate-300 last:border-b-0"
    />
  ),
  pre: CodeBlock,
  code: (props) => <code {...clean(props)} />,
  img: (props) => (
    <img
      {...clean(props)}
      className="my-3 max-h-96 max-w-full rounded-lg border border-white/[0.08]"
    />
  ),
};

function MarkdownMessage({ content }) {
  return (
    <div className="ogak-markdown min-w-0 text-[15px] leading-7 text-slate-200 [word-break:break-word]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function ActionButton({ label, onClick, active = false, children }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/[0.06] hover:text-slate-200 ${
        active ? "text-indigo-300" : ""
      }`}
    >
      {children}
    </button>
  );
}

function MessageActions({ message, content, onRegenerate }) {
  const timerRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    try {
      await copyText(content);
      setCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error("Unable to copy response:", error.message);
    }
  };

  return (
    <div className="mt-1.5 flex items-center gap-0.5 text-slate-500 opacity-100 transition-opacity duration-150 sm:opacity-0 sm:group-hover/msg:opacity-100 sm:group-focus-within/msg:opacity-100">
      <ActionButton label="Copy response" onClick={handleCopy}>
        {copied ? (
          <Check size={14} className="text-emerald-400" />
        ) : (
          <Copy size={14} />
        )}
      </ActionButton>

      <ActionButton
        label="Regenerate response"
        onClick={() => onRegenerate?.(message)}
      >
        <RotateCcw size={14} />
      </ActionButton>

      <ActionButton
        label="Good response"
        active={feedback === "up"}
        onClick={() =>
          setFeedback((previous) => (previous === "up" ? null : "up"))
        }
      >
        <ThumbsUp
          size={14}
          fill={feedback === "up" ? "currentColor" : "none"}
        />
      </ActionButton>

      <ActionButton
        label="Bad response"
        active={feedback === "down"}
        onClick={() =>
          setFeedback((previous) => (previous === "down" ? null : "down"))
        }
      >
        <ThumbsDown
          size={14}
          fill={feedback === "down" ? "currentColor" : "none"}
        />
      </ActionButton>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-400/20 bg-gradient-to-br from-indigo-500/20 to-violet-600/20 text-indigo-300">
      <Sparkles size={14} strokeWidth={2} />
    </span>
  );
}

function MessageItem({ message, onRegenerate }) {
  if (message.role === "user") {
    return (
      <article className="group/msg flex justify-end py-2.5">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-[18px] rounded-br-md bg-[#252932] px-4 py-2.5 text-[15px] leading-7 text-slate-100 sm:max-w-[75%]">
          {message.content}
        </div>
      </article>
    );
  }

  return (
    <article className="group/msg flex gap-3 py-2.5">
      <AssistantAvatar />

      <div className="min-w-0 flex-1 pt-0.5">
        <MarkdownMessage content={message.content} />

        {message.content?.trim() && (
          <MessageActions
            message={message}
            content={message.content}
            onRegenerate={onRegenerate}
          />
        )}
      </div>
    </article>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3 py-2.5" aria-live="polite" aria-label="OgakAI is typing">
      <AssistantAvatar />

      <div className="flex items-center gap-1 pt-2">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-500"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

function Welcome({ onSuggestion }) {
  return (
    <div className="flex w-full flex-col items-center py-10 text-center sm:py-14">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/20 to-violet-600/20 text-indigo-300 shadow-[0_0_35px_rgba(99,102,241,0.16)]">
        <Sparkles size={24} strokeWidth={1.8} />
      </div>

      <h1 className="text-[26px] font-semibold tracking-tight text-slate-100 sm:text-[32px]">
        What can I help with?
      </h1>

      <p className="mt-2 max-w-md text-[14px] leading-6 text-slate-500">
        Ask anything — from a quick question to deep work. OgakAI is here to
        help you think, write and build.
      </p>

      <div className="mt-8 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestion?.(suggestion)}
            className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-left text-[13px] leading-5 text-slate-400 transition-colors hover:border-white/[0.13] hover:bg-white/[0.05] hover:text-slate-200"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

function MessageList({
  messages = [],
  isLoading = false,
  onSuggestion,
  onRegenerate,
}) {
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const pinnedRef = useRef(true);
  const previousCountRef = useRef(0);

  const lastMessage = messages[messages.length - 1];
  const isEmpty = messages.length === 0 && !isLoading;
  const isInitialLoad = isLoading && messages.length === 0;

  const handleScroll = () => {
    const element = scrollRef.current;

    if (!element) {
      return;
    }

    pinnedRef.current =
      element.scrollHeight - element.scrollTop - element.clientHeight < 140;
  };

  useEffect(() => {
    if (!messages.length && !isLoading) {
      return;
    }

    const countChanged = messages.length !== previousCountRef.current;
    previousCountRef.current = messages.length;

    // Always follow a newly sent user message, even if the reader had
    // scrolled up. Streamed assistant tokens only follow when pinned.
    if (countChanged && lastMessage?.role === "user") {
      pinnedRef.current = true;
    }

    if (!pinnedRef.current) {
      return;
    }

    bottomRef.current?.scrollIntoView({
      behavior: countChanged ? "smooth" : "auto",
      block: "end",
    });
  }, [messages.length, lastMessage?.content, lastMessage?.role, isLoading]);

  if (isEmpty) {
    return (
      <div className="ogak-scrollbar flex-1 min-h-0 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-4 py-8 sm:px-6">
          <Welcome onSuggestion={onSuggestion} />
        </div>
      </div>
    );
  }

  if (isInitialLoad) {
    return (
      <div className="flex flex-1 min-h-0 items-center justify-center">
        <div className="flex items-center gap-2 text-[12px] text-slate-500">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-400" />
          Loading conversation…
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="ogak-scrollbar flex-1 min-h-0 overflow-y-auto"
    >
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        {messages.map((message) => (
          <MessageItem
            key={message.id}
            message={message}
            onRegenerate={onRegenerate}
          />
        ))}

        {isLoading && <TypingIndicator />}

        <div ref={bottomRef} className="h-px w-full" />
      </div>
    </div>
  );
}

export default MessageList;
