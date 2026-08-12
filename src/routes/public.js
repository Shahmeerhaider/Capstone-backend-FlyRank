const express = require("express");
const cors = require("cors");
const path = require("path");

// Public routes are reachable from any origin on purpose -- the whole
// point of an embeddable widget is that it runs on sites we don't
// control. CORS is applied explicitly here, not globally, so the
// authenticated management API is not accidentally opened up too.
const publicCors = cors({ origin: true, methods: ["GET", "POST", "OPTIONS"] });

// The submission body is small by design (a lead-capture form, not a
// file upload). A tighter JSON size limit than the rest of the app
// turns "someone posts a huge body" into a clean 413, not a hang.
const submissionBodyParser = express.json({ limit: "20kb" });

function createPublicRoutes(widgetService, submissionService, rateLimiter) {
  const router = express.Router();

  router.options("/widgets/:id/config", publicCors);
  router.get("/widgets/:id/config", publicCors, async (req, res, next) => {
    try {
      const config = await widgetService.getPublicConfig(req.params.id);
      if (!config) return res.status(404).json({ error: "Widget not found" });
      // Short cache: a title/field edit should be visible within a minute,
      // not require a hard refresh.
      res.set("Cache-Control", "public, max-age=60");
      res.json(config);
    } catch (err) {
      next(err);
    }
  });

  router.options("/widget/v1/widget.js", publicCors);
  router.get("/widget/v1/widget.js", publicCors, (req, res) => {
    res.set("Content-Type", "application/javascript; charset=utf-8");
    // Versioned path (v1) + long, immutable cache: this exact URL's
    // content never changes. A future edit ships as /widget/v2/widget.js
    // instead of invalidating this one.
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(path.join(__dirname, "..", "..", "public", "widget", "v1", "widget.js"));
  });

  router.options("/submissions", publicCors);
  router.post("/submissions", publicCors, submissionBodyParser, rateLimiter, async (req, res, next) => {
    try {
      const ip = req.ip || req.connection.remoteAddress;
      const result = await submissionService.submit({
        widgetId: req.body?.widget_id,
        body: req.body,
        ip,
      });
      res.status(result.status).json(result.body);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createPublicRoutes, publicCors };
