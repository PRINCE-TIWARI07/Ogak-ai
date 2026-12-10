// Minimal Server-Sent Events writer. SSE is used instead of WebSockets so the
// existing HTTP gateway/proxy stack keeps working.

export function createSseStream(res, { heartbeatMs = 15_000 } = {}) {
  res.status(200);
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    // Tell nginx-style proxies not to buffer the stream.
    "X-Accel-Buffering": "no",
  });

  res.flushHeaders?.();
  res.socket?.setNoDelay?.(true);

  let closed = false;

  const heartbeat = setInterval(() => {
    if (!closed) {
      res.write(": ping\n\n");
    }
  }, heartbeatMs);

  heartbeat.unref?.();

  const write = (event, data) => {
    if (closed || res.writableEnded) {
      return false;
    }

    return res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const close = () => {
    if (closed) {
      return;
    }

    closed = true;
    clearInterval(heartbeat);

    if (!res.writableEnded) {
      res.end();
    }
  };

  return {
    write,
    close,
    isClosed: () => closed || res.writableEnded,
  };
}
