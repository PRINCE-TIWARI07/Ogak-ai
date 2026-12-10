import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import Home from "./pages/Home.jsx";
import { supabase } from "./utils/supabase.js";
import getCurrentUser from "./features/getCurrentUser.js";
import syncSession, { resetSessionSync } from "./features/syncSession.js";
import { setUserdata } from "./redux/userSlice.js";

function App() {
 
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    // 1. Create the backend Redis session, then 2. fetch the user.
    // GET /me must never run before POST /auth/login succeeds.
    const loadUser = async (session) => {
      if (!session) {
        if (active) {
          dispatch(setUserdata(null));
          setLoading(false);
        }
        return;
      }

      try {
        await syncSession(session);
        const data = await getCurrentUser();

        if (active) {
          dispatch(setUserdata(data.user));
        }
      } catch (error) {
        console.error(
          "Authentication check failed:",
          error.response?.data || error.message
        );

        if (active) {
          dispatch(setUserdata(null));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error("Supabase session error:", error.message);
      }

      await loadUser(data?.session ?? null);
    };

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        resetSessionSync();

        if (active) {
          dispatch(setUserdata(null));
        }

        return;
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        loadUser(session);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [dispatch]);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#0d0f14] text-slate-400">
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-600 border-t-indigo-400" />
          <span className="text-sm">Checking authentication...</span>
        </div>
      </div>
    );
  }

  return <Home />;
}

export default App;
