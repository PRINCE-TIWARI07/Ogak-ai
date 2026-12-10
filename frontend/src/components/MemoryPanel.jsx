import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Database,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createMemory,
  getMemories,
  removeAllMemories,
  removeMemory,
  updateMemory,
} from "../features/memoryApi.js";

const TYPES = ["preference", "project", "stack", "goal", "workflow", "fact"];

const friendlyError = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

function MemoryPanel({ onClose }) {
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [newType, setNewType] = useState("preference");
  const [newValue, setNewValue] = useState("");
  const [creating, setCreating] = useState(false);

  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    try {
      const rows = await getMemories();

      if (requestRef.current === requestId) {
        setMemories(rows);
        setError(null);
      }
    } catch (loadError) {
      if (requestRef.current === requestId) {
        setError(friendlyError(loadError));
      }
    } finally {
      if (requestRef.current === requestId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    getMemories()
      .then((rows) => {
        if (active && requestRef.current === requestId) {
          setMemories(rows);
          setError(null);
        }
      })
      .catch((loadError) => {
        if (active && requestRef.current === requestId) {
          setError(friendlyError(loadError));
        }
      })
      .finally(() => {
        if (active && requestRef.current === requestId) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const refresh = () => {
    setLoading(true);
    setError(null);
    void load();
  };

  const startEdit = (memory) => {
    setEditingId(memory.id);
    setDraft(memory.value);
    setError(null);
  };

  const saveEdit = async (memory) => {
    const value = draft.trim();

    if (!value) {
      return;
    }

    setBusyId(memory.id);

    try {
      const updated = await updateMemory(memory.id, { value });
      setMemories((rows) =>
        rows.map((row) => (row.id === memory.id ? updated : row))
      );
      setEditingId(null);
      setDraft("");
    } catch (saveError) {
      setError(friendlyError(saveError));
    } finally {
      setBusyId(null);
    }
  };

  const deleteOne = async (memory) => {
    if (!window.confirm("Delete this memory?")) {
      return;
    }

    setBusyId(memory.id);

    try {
      await removeMemory(memory.id);
      setMemories((rows) => rows.filter((row) => row.id !== memory.id));
    } catch (deleteError) {
      setError(friendlyError(deleteError));
    } finally {
      setBusyId(null);
    }
  };

  const deleteAll = async () => {
    if (!window.confirm("Delete every saved memory? This cannot be undone.")) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await removeAllMemories();
      setMemories([]);
    } catch (deleteError) {
      setError(friendlyError(deleteError));
    } finally {
      setLoading(false);
    }
  };

  const addMemory = async (event) => {
    event.preventDefault();
    const value = newValue.trim();

    if (!value || creating) {
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const created = await createMemory({
        type: newType,
        value,
        importance: 3,
      });

      setMemories((rows) => [created, ...rows]);
      setNewValue("");
    } catch (createError) {
      setError(friendlyError(createError));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-panel-title"
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-white/[0.08] bg-[#13151c] shadow-2xl shadow-black/60 sm:rounded-2xl"
      >
        <header className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/20 bg-indigo-500/10 text-indigo-300">
            <Database size={16} />
          </span>

          <div className="min-w-0 flex-1">
            <h2
              id="memory-panel-title"
              className="text-[14px] font-semibold text-slate-100"
            >
              Memory
            </h2>
            <p className="text-[11px] text-slate-500">
              OgakAI only keeps durable facts you can edit or remove.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close memory panel"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <X size={16} />
          </button>
        </header>

        <div className="ogak-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <form
            onSubmit={addMemory}
            className="mb-4 flex flex-col gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 sm:flex-row sm:items-center"
          >
            <select
              value={newType}
              onChange={(event) => setNewType(event.target.value)}
              aria-label="Memory type"
              className="h-8 shrink-0 rounded-lg border border-white/[0.08] bg-[#0f1116] px-2 text-[12px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-400/50"
            >
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <input
              value={newValue}
              onChange={(event) => setNewValue(event.target.value)}
              placeholder="Add a durable fact…"
              aria-label="New memory"
              maxLength={500}
              className="min-w-0 flex-1 bg-transparent px-1 text-[13px] text-slate-200 placeholder:text-slate-500 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!newValue.trim() || creating}
              className="flex h-8 items-center justify-center gap-1 rounded-lg bg-indigo-500 px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-white/[0.07] disabled:text-white/30"
            >
              {creating ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Plus size={13} />
              )}
              Add
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-[12px] text-red-200"
            >
              {error}
            </div>
          )}

          {loading && !memories.length ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-slate-500">
              <Loader2 size={14} className="animate-spin" />
              Loading memories…
            </div>
          ) : memories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[13px] text-slate-400">No memories yet.</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Tell OgakAI something durable — like your stack or preferences —
                and it will appear here.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {memories.map((memory) => {
                const isEditing = editingId === memory.id;

                return (
                  <li
                    key={memory.id}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded-md border border-indigo-400/20 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300">
                        {memory.type}
                      </span>

                      {isEditing ? (
                        <input
                          autoFocus
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          maxLength={500}
                          aria-label={`Edit ${memory.type} memory`}
                          className="min-w-0 flex-1 rounded-md border border-white/[0.1] bg-[#0f1116] px-2 py-1 text-[13px] text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-400/50"
                        />
                      ) : (
                        <p className="min-w-0 flex-1 text-[13px] leading-5 text-slate-200">
                          {memory.value}
                        </p>
                      )}

                      <div className="flex shrink-0 items-center gap-0.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(memory)}
                              disabled={busyId === memory.id || !draft.trim()}
                              aria-label="Save memory"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-emerald-400 transition-colors hover:bg-white/[0.06] disabled:opacity-40"
                            >
                              {busyId === memory.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Check size={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setDraft("");
                              }}
                              aria-label="Cancel editing"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                            >
                              <X size={14} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(memory)}
                              aria-label="Edit memory"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteOne(memory)}
                              disabled={busyId === memory.id}
                              aria-label="Delete memory"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-40"
                            >
                              {busyId === memory.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Trash2 size={13} />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-white/[0.07] px-4 py-3">
          <span className="text-[11px] text-slate-500">
            {memories.length} {memories.length === 1 ? "memory" : "memories"}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="rounded-lg px-2.5 py-1.5 text-[12px] text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200 disabled:opacity-50"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={deleteAll}
              disabled={!memories.length || loading}
              className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-red-300/90 transition-colors hover:bg-red-500/10 hover:text-red-200 disabled:cursor-not-allowed disabled:text-slate-600"
            >
              Delete all
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default MemoryPanel;
