import { FcGoogle } from "react-icons/fc";
import { useSelector } from "react-redux";
import { supabase } from "../utils/supabase.js";
import api from "../utils/axios.js";
import Sidebar from "../components/Sidebar.jsx";
import ChatArea from "../components/ChatArea.jsx";
import Artifact from "../components/Artifact.jsx";

function Home() {
  const user = useSelector((state) => state.user.userData);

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

  if (user) {
    return (
      <div className="h-screen flex bg-[#0d0f14] text-white overflow-hidden">
        <Sidebar onLogout={logout} />
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
            <h1 className="text-sm font-semibold">
              Welcome, {user.name || user.email}
            </h1>
          </header>
          <div className="flex-1 min-h-0 flex">
            <ChatArea />
            <Artifact />
          </div>
        </div>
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
