import redis from "../../shared/redis/redis.js";

const protect = async (req, res, next) => {
  try {
    // 1. Get session ID from HTTP-only cookie
    const sessionId = req.cookies?.session;

    // 2. Reject if cookie is missing
    if (!sessionId) {
      return res.status(401).json({
        success: false,
        message: "Session cookie is missing. Please login",
      });
    }

    // 3. Find session in Redis
    const session = await redis.get(`session:${sessionId}`);

    // 4. Reject if session is invalid or expired
    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session. Please login again",
      });
    }

    // 5. Attach user information to request
    let user;

    try {
      user = JSON.parse(session);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or corrupted session. Please login again",
      });
    }

    if (!user?.id) {
      return res.status(401).json({
        success: false,
        message: "Session does not contain a user. Please login again",
      });
    }

    req.user = user;

    // 6. Continue to the controller
    next();

  } catch (error) {
    console.error("Authentication middleware error:", error);

    return res.status(503).json({
      success: false,
      message: "Authentication service is temporarily unavailable",
    });
  }
};

export default protect;