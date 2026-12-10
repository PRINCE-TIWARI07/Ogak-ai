import {
  Coins,
  LogOut,
  MessageSquare,
  PanelLeftIcon,
  PenSquare,
  Plus,
  User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { createConversation } from "../features/createConversation";
import { getConversation } from "../features/getConversation";
import {
  addConversation,
  setConversations,
  setSelectedConversation,
} from "../redux/conversationSlice";

const iconButton =
  "p-2 rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white transition-all cursor-pointer";

const newChatButton =
  "w-full flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-br from-indigo-500 to-violet-700 rounded-xl py-[10px] border border-indigo-400/40 shadow-[0_0_10px_rgba(99,102,241,0.35),0_0_25px_rgba(139,92,246,0.2)] hover:shadow-[0_0_15px_rgba(99,102,241,0.65),0_0_35px_rgba(139,92,246,0.4)] hover:brightness-110 transition-all duration-300 cursor-pointer active:scale-[0.98]";

const conversationItem =
  "w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg text-sm transition-all truncate mb-1 border";

const conversationItemActive =
  "bg-indigo-500/15 text-white border-indigo-500/40 shadow-[0_0_12px_rgba(99,102,241,0.25)]";

const conversationItemIdle =
  "text-slate-300 border-transparent hover:bg-white/[0.08] hover:text-white";

function Sidebar({ onLogout, open = false, onClose }) {
  const [collapsed, setCollapsed] = useState(false);
  const [creating, setCreating] = useState(false);
  const dispatch = useDispatch();
  const [imageError, setImageError] = useState(false)
  const { conversations, selectedConversation } = useSelector(
    (state) => state.conversation
   
  );
   const { userData} = useSelector(
    (state) => state.user);

  const shell = `fixed inset-y-0 left-0 z-50 flex flex-col border-r border-white/[0.08] bg-[#13151c] transition-transform duration-300 md:static md:z-auto md:translate-x-0 ${
    open ? "translate-x-0" : "-translate-x-full"
  }`;

  useEffect(() => {
    let active = true;

    const loadConversations = async () => {
      try {
        const data = await getConversation();

        if (active) {
          dispatch(setConversations(data));
        }
      } catch (error) {
        console.error(
          "Failed to load conversations:",
          error.response?.data || error.message
        );
      }
    };

    loadConversations();

    return () => {
      active = false;
    };
  }, [dispatch]);

  const handleCreateConversation = async () => {
    if (creating) {
      return;
    }

    setCreating(true);

    try {
      const data = await createConversation();
      dispatch(addConversation(data));
      dispatch(setSelectedConversation(data));
      onClose?.();
    } catch (error) {
      console.error(
        "Failed to create conversation:",
        error.response?.data || error.message
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSelectConversation = (conversation) => {
    dispatch(setSelectedConversation(conversation));
    onClose?.();
  };

  if (collapsed) {
    return (
      <aside className={`${shell} w-16 items-center py-3 gap-1`}>
        <button
          className={iconButton}
          title="Expand sidebar"
          onClick={() => setCollapsed(false)}
        >
          <PanelLeftIcon size={19} strokeWidth={1.7} />
        </button>

        <button
          className={iconButton}
          title="New Chat"
          onClick={handleCreateConversation}
        >
          <Plus size={20} strokeWidth={1.9} />
        </button>

        {userData && (
          <div className="mt-1" title={userData?.name || "user"}>
            {userData?.avatar && !imageError ? (
              <img
                src={userData.avatar}
                alt="Profile"
                onError={() => setImageError(true)}
                className="h-[34px] w-[34px] rounded-full object-cover"
              />
            ) : (
              <div className="h-[34px] w-[34px] rounded-full bg-white/[0.08] flex items-center justify-center text-slate-300">
                <User size={18} />
              </div>
            )}
          </div>
        )}

        <button
          onClick={onLogout}
          title="Logout"
          className={`mt-auto ${iconButton} hover:text-red-400`}
        >
          <LogOut size={19} />
        </button>
      </aside>
    );
  }

  return (
    <aside
      className={`${shell} ${collapsed ? "w-16" : "w-64"}`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-3">
        <button
          className={iconButton}
          title="Collapse sidebar"
          onClick={() => setCollapsed((prev) => !prev)}
        >
          <PanelLeftIcon size={19} strokeWidth={1.7} />
        </button>

        {!collapsed && (
          <>
            <h2 className="text-lg font-semibold text-white">OgakAI</h2>

            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-1 rounded-md whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              Free Plan
            </span>

            <button
              className={`ml-auto ${iconButton}`}
              title="New Chat"
              onClick={handleCreateConversation}
            >
              <PenSquare size={18} />
            </button>
          </>
        )}
      </div>

      {/* New Chat */}
      {!collapsed && (
        <div className="px-3 py-3">
          <button className={newChatButton} onClick={handleCreateConversation}>
            <MessageSquare size={18} strokeWidth={1.8} />
            New Chat
          </button>
        </div>
      )}

      {/* Conversation History */}
      {!collapsed && (
        <div className="flex-1 overflow-y-auto px-3 py-3">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Recent Chats
          </h3>

          {conversations.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No recent conversations yet
            </p>
          ) : (
            conversations.map((conversation) => {
              const isActive =
                selectedConversation?._id === conversation._id;

              return (
                <button
                  key={conversation._id}
                  onClick={() => handleSelectConversation(conversation)}
                  className={`${conversationItem} ${
                    isActive ? conversationItemActive : conversationItemIdle
                  }`}
                >
                  <MessageSquare size={15} className="shrink-0" />
                  <span className={`text-[13px] font-medium truncate ${isActive ? 
                  "text-slate-100" : "text-slate-300"}`}>
                    {conversation.title || "New Chat"}
                  </span>
                </button> 
              );
            })
          )}
        </div>
      )}
      <div className="mx-2.5 h-px bg-white/[0.06]"/>
      <div className="mx-3.5 py-3.5">
        {userData ? (
          
            <div className={`flex items-center gap-2.5 cursor-pointer rounded-xl py-2
            hover:bg-white/[0.05] transition-colors duration-150 ${
              collapsed ? "justify-center px-0" : "px-3"
            }`}>
              <div className="relative shrink-0">
                {userData?.avatar && !imageError ? (
                  <img
                    src={userData.avatar}
                    alt="Profile"
                    onError={() => setImageError(true)}
                    className="h-[38px] w-[38px] rounded-full object-cover"
                  />
                ) : (
                  <div className="h-[38px] w-[38px] rounded-full bg-white/[0.08] flex items-center justify-center text-slate-300">
                    <User size={20} />
                  </div>
                )}
              </div>
              {!collapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-slate-100 truncate">{userData?.name || "user"}</p>
                    <p className="text-[12px] text-slate-600 mt-px">
                      {"Free Plan"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button className="flex items-center justify-center w-[30px] h-[30px] rounded-[7px]
                    border-none bg-transparent text-yellow-600 cursor-pointer hover:bg-white/[0.08]
                    hover:text-slate-400 transition-all duration-150">
                      <Coins size={18}/>
                    </button>
                    <button
                      onClick={onLogout}
                      title="Logout"
                      className="flex items-center justify-center w-[30px] h-[30px] rounded-[7px]
                      border-none bg-transparent text-slate-400 cursor-pointer hover:bg-white/[0.08]
                      hover:text-red-400 transition-all duration-150">
                      <LogOut size={18}/>
                    </button>
                  </div>
                </>
              )}
            </div>
        ):
        <button>
          Login
        </button>
      }
      </div>

    </aside>
  );
}


export default Sidebar;
