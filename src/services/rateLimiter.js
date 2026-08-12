// A small, dependency-free, in-memory sliding-window limiter keyed by
// IP + widget. Built as a factory so tests can use a tiny window and
// low max for fast, deterministic 429 checks.

function createRateLimiter({ windowMs = 60000, max = 30 } = {}) {
  const hits = new Map(); // key -> array of timestamps

  return function rateLimit(req, res, next) {
    const ip = req.ip || req.connection.remoteAddress || "unknown";
    const widgetId = req.body?.widget_id || req.query?.widget_id || "global";
    const key = `${ip}:${widgetId}`;
    const now = Date.now();

    const timestamps = (hits.get(key) || []).filter((t) => now - t < windowMs);
    timestamps.push(now);
    hits.set(key, timestamps);

    if (timestamps.length > max) {
      return res.status(429).json({ error: "Too many requests, slow down" });
    }
    next();
  };
}

module.exports = { createRateLimiter };
