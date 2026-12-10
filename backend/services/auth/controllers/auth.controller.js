import { randomUUID } from "node:crypto";
import supabase from "../config/supabase.js";
import User from "../models/usermodel.js";
import redis from "../../../shared/redis/redis.js";

const isProduction = process.env.NODE_ENV === "production";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const sessionCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/",
  maxAge: SESSION_TTL_SECONDS * 1000,
};

const clearedSessionCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/",
};

const serializeUser = (dbUser) => ({
  id: dbUser._id.toString(),
  supabaseUid: dbUser.supabaseUid,
  email: dbUser.email,
  name: dbUser.name,
  avatar: dbUser.avatar,
});

// Upsert can race when two login calls arrive together (React StrictMode,
// token refresh). A duplicate-key error is not fatal: just read the winner.
const findOrCreateUser = async ({ supabaseUid, email, name, avatar }) => {
  try {
    return await User.findOneAndUpdate(
      { supabaseUid },
      {
        $setOnInsert: {
          supabaseUid,
          email,
          name,
          avatar,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    if (error?.code === 11000) {
      return User.findOne({ supabaseUid });
    }

    throw error;
  }
};

export const login = async (req, res) => {
  try {
    // Read token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authorization token is missing",
      });
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authorization token is missing",
      });
    }

    // Verify the Supabase access token
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired access token",
      });
    }

    const decoded = data.user;

    const supabaseUid = decoded.id;
    const email = decoded.email;
    const name =
      decoded.user_metadata?.full_name ||
      decoded.user_metadata?.name ||
      "";

    const avatar =
      decoded.user_metadata?.avatar_url ||
      decoded.user_metadata?.picture ||
      "";

    // Get login info from Redis cache, fall back to MongoDB
    const cacheKey = `user:${supabaseUid}`;

    let user = null;
    let cachedUser = null;

    try {
      cachedUser = await redis.get(cacheKey);
    } catch (error) {
      console.error("Redis user cache read failed:", error.message);
    }

    if (cachedUser) {
      try {
        user = JSON.parse(cachedUser);
      } catch {
        user = null;
      }
    }

    // Refetch when the cache is missing or holds an old/incomplete shape.
    if (!user?.id) {
      const dbUser = await findOrCreateUser({
        supabaseUid,
        email,
        name,
        avatar,
      });

      if (!dbUser) {
        return res.status(500).json({
          success: false,
          message: "Unable to load user account",
        });
      }

      user = serializeUser(dbUser);

      try {
        await redis.set(
          cacheKey,
          JSON.stringify(user),
          "EX",
          SESSION_TTL_SECONDS
        );
      } catch (error) {
        console.error("Redis user cache write failed:", error.message);
      }
    }

    // Reuse an existing valid session for the same user so repeated login
    // calls (React StrictMode, token refresh) do not create duplicate sessions.
    const existingSessionId = req.cookies?.session;

    if (existingSessionId) {
      let cachedSession = null;

      try {
        cachedSession = await redis.get(`session:${existingSessionId}`);
      } catch (error) {
        console.error("Redis session read failed:", error.message);
      }

      if (cachedSession) {
        let sessionUser = null;

        try {
          sessionUser = JSON.parse(cachedSession);
        } catch {
          sessionUser = null;
        }

        if (sessionUser?.supabaseUid === user.supabaseUid) {
          res.cookie("session", existingSessionId, sessionCookieOptions);

          return res.status(200).json({
            success: true,
            message: "Login successful",
            sessionId: existingSessionId,
            user,
          });
        }
      }
    }

    const sessionId = randomUUID();

    try {
      await redis.set(
        `session:${sessionId}`,
        JSON.stringify(user),
        "EX",
        SESSION_TTL_SECONDS
      );
    } catch (error) {
      console.error("Redis session write failed:", error.message);

      return res.status(503).json({
        success: false,
        message: "Session store is unavailable. Please try again",
      });
    }

    res.cookie("session", sessionId, sessionCookieOptions);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      sessionId,
      user,
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const logout = async (req, res) => {
  const sessionId = req.cookies?.session;

  if (sessionId) {
    try {
      await redis.del(`session:${sessionId}`);
    } catch (error) {
      // Even if Redis is down, the cookie must still be cleared on the client.
      console.error("Logout session delete failed:", error.message);
    }
  }

  res.clearCookie("session", clearedSessionCookieOptions);

  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
};
