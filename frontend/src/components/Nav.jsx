import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Database,
  Download,
  Menu,
  MoreHorizontal,
  Plus,
  Share,
  Sparkles,
  Trash2,
} from "lucide-react";

const MODELS = [
  {
    id: "ogakai-1",
    name: "OgakAI 1.0",
    description: "Balanced everyday model",
  },
  {
    id: "ogakai-fast",
    name: "OgakAI Fast",
    description: "Quick, concise answers",
  },
  {
    id: "ogakai-reasoning",
    name: "OgakAI Reasoning",
    description: "Deeper, step-by-step thinking",
  },
];

function MenuItem({ icon: Icon, children, onClick, danger = false }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
        danger
          ? "text-red-300/90 hover:bg-red-500/10 hover:text-red-200"
          : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
      }`}
    >
      <Icon size={15} strokeWidth={1.8} />
      <span>{children}</span>
    </button>
  );
}

function Nav({
  title = "New chat",
  model = "OgakAI 1.0",
  onModelChange,
  onNewChat,
  onClear,
  onExport,
  onOpenMemory,
  onOpenSidebar,
}) {
  const [modelOpen, setModelOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shared, setShared] = useState(false);

  const modelRef = useRef(null);
  const menuRef = useRef(null);
  const shareTimer = useRef(null);

  const activeModel = MODELS.find((item) => item.id === model || item.name === model) ?? MODELS[0];

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (modelRef.current && !modelRef.current.contains(event.target)) {
        setModelOpen(false);
      }

      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setModelOpen(false);
        setMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => () => clearTimeout(shareTimer.current), []);

  const handleSelectModel = (nextModel) => {
    onModelChange?.(nextModel.name);
    setModelOpen(false);
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared(true);
      clearTimeout(shareTimer.current);
      shareTimer.current = setTimeout(() => setShared(false), 1600);
    } catch (error) {
      console.error("Unable to copy share link:", error.message);
    }
  };

  const handleAction = (action) => {
    setMenuOpen(false);
    action?.();
  };

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 border-b border-white/[0.07] bg-[#0d0f14] px-3 sm:px-4">
      {/* Mobile sidebar toggle */}
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Open sidebar"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white md:hidden"
      >
        <Menu size={18} />
      </button>

      {/* Brand */}
      <button
        type="button"
        onClick={onNewChat}
        className="flex min-w-0 items-center gap-2 rounded-lg py-1 pr-1 text-left transition-opacity hover:opacity-80"
        aria-label="OgakAI home"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-indigo-400/25 bg-gradient-to-br from-indigo-500/25 to-violet-600/25 text-indigo-300 shadow-[0_0_18px_rgba(99,102,241,0.18)]">
          <Sparkles size={14} strokeWidth={2} />
        </span>
        <span className="text-[14px] font-semibold tracking-tight text-slate-100 sm:text-[15px]">
          OgakAI
        </span>
      </button>

      {/* Model selector */}
      <div
        ref={modelRef}
        className="absolute left-1/2 top-1/2 w-max -translate-x-1/2 -translate-y-1/2"
      >
        <button
          type="button"
          onClick={() => setModelOpen((previous) => !previous)}
          aria-haspopup="menu"
          aria-expanded={modelOpen}
          className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50"
        >
          <span className="max-w-[128px] truncate">{activeModel.name}</span>
          <ChevronDown
            size={14}
            className={`shrink-0 text-slate-500 transition-transform duration-200 ${
              modelOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {modelOpen && (
          <div
            role="menu"
            className="absolute left-1/2 top-full z-50 mt-2 w-64 -translate-x-1/2 rounded-xl border border-white/[0.08] bg-[#171a21] p-1.5 shadow-2xl shadow-black/60 sm:w-72"
          >
            <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Model
            </p>

            {MODELS.map((item) => {
              const isActive = item.id === activeModel.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  onClick={() => handleSelectModel(item)}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    isActive ? "bg-white/[0.06]" : "hover:bg-white/[0.05]"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-slate-100">
                      {item.name}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-500">
                      {item.description}
                    </span>
                  </span>

                  {isActive && (
                    <Check size={15} className="mt-0.5 shrink-0 text-indigo-300" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={handleShare}
          className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white sm:px-2.5"
          aria-label="Copy share link"
        >
          {shared ? (
            <Check size={15} className="text-emerald-400" />
          ) : (
            <Share size={15} strokeWidth={1.8} />
          )}
          <span className="hidden sm:inline">{shared ? "Copied" : "Share"}</span>
        </button>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((previous) => !previous)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="More conversation actions"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <MoreHorizontal size={18} />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-white/[0.08] bg-[#171a21] p-1.5 shadow-2xl shadow-black/60"
            >
              <div className="px-2.5 pb-1.5 pt-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Conversation
                </p>
                <p className="mt-0.5 truncate text-[12px] text-slate-400">{title}</p>
              </div>

              <MenuItem
                icon={Plus}
                onClick={() => handleAction(onNewChat)}
              >
                New chat
              </MenuItem>

              <MenuItem
                icon={Database}
                onClick={() => handleAction(onOpenMemory)}
              >
                Memory
              </MenuItem>

              <MenuItem
                icon={Download}
                onClick={() => handleAction(onExport)}
              >
                Export as Markdown
              </MenuItem>

              <MenuItem
                icon={Trash2}
                danger
                onClick={() => handleAction(onClear)}
              >
                Clear conversation
              </MenuItem>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Nav;
