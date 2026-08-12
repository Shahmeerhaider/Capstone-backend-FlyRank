const express = require("express");

function createDashboardRoutes(dashboardService, requireAuth) {
  const router = express.Router();

  router.get("/api/dashboard/stats", requireAuth, async (req, res, next) => {
    try {
      res.json(await dashboardService.stats(req.tenantId));
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/dashboard/submissions", requireAuth, async (req, res, next) => {
    try {
      const widgetId = req.query.widget_id ? Number(req.query.widget_id) : undefined;
      res.json(await dashboardService.submissions(req.tenantId, { widgetId }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createDashboardRoutes };
