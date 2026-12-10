import proxy from "express-http-proxy";

export const proxyWithHeader = (serviceUrl, pathPrefix = "") => {
  return proxy(serviceUrl, {
    proxyReqPathResolver: (req) => `${pathPrefix}${req.url}`,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      if (srcReq.user) {
        proxyReqOpts.headers["x-user-id"] = srcReq.user.id;
      }

      return proxyReqOpts;
    },
    proxyErrorHandler: (error, res) => {
      console.error(`Proxy error for ${serviceUrl}:`, error.message);

      return res.status(502).json({
        success: false,
        message: "Upstream service is unavailable",
      });
    },
  });
};