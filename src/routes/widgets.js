const express = require("express");

function createWidgetRoutes(widgetService, requireAuth) {
  const router = express.Router();
  const jsonBody = express.json({ limit: "1mb" });

  router.post("/api/widgets", requireAuth, jsonBody, async (req, res, next) => {
    try {
      const result = await widgetService.create(req.tenantId, req.body);
      if (result.error) return res.status(400).json({ error: result.error });
      res.status(201).json(result.widget);
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/widgets", requireAuth, async (req, res, next) => {
    try {
      res.json(await widgetService.list(req.tenantId));
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/widgets/:id", requireAuth, async (req, res, next) => {
    try {
      const widget = await widgetService.get(req.tenantId, req.params.id);
      if (!widget) return res.status(404).json({ error: "Widget not found" });
      res.json(widget);
    } catch (err) {
      next(err);
    }
  });

  router.put("/api/widgets/:id", requireAuth, jsonBody, async (req, res, next) => {
    try {
      const result = await widgetService.update(req.tenantId, req.params.id, req.body);
      if (result.error) return res.status(result.notFound ? 404 : 400).json({ error: result.error });
      res.json(result.widget);
    } catch (err) {
      next(err);
    }
  });

  router.delete("/api/widgets/:id", requireAuth, async (req, res, next) => {
    try {
      const deleted = await widgetService.remove(req.tenantId, req.params.id);
      if (!deleted) return res.status(404).json({ error: "Widget not found" });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/widgets/:id/embed", requireAuth, async (req, res, next) => {
    try {
      const widget = await widgetService.get(req.tenantId, req.params.id);
      if (!widget) return res.status(404).json({ error: "Widget not found" });
      const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
      res.json({ snippet: widgetService.embedSnippet(widget.id, baseUrl) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createWidgetRoutes };
