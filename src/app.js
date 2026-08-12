const express = require("express");
const { createAuthService } = require("./services/authService");
const { createAuthMiddleware } = require("./middleware/authMiddleware");
const { createWidgetService } = require("./services/widgetService");
const { createSubmissionService } = require("./services/submissionService");
const { createDashboardService } = require("./services/dashboardService");
const { createRateLimiter } = require("./services/rateLimiter");
const { createAuthRoutes } = require("./routes/auth");
const { createWidgetRoutes } = require("./routes/widgets");
const { createPublicRoutes } = require("./routes/public");
const { createDashboardRoutes } = require("./routes/dashboard");

function createApp({ repository, geoEnrichment, emailService, rateLimiterOptions }) {
  const app = express();
  app.set("trust proxy", true);

  const authService = createAuthService(repository);
  const requireAuth = createAuthMiddleware(authService);
  const widgetService = createWidgetService(repository);
  const submissionService = createSubmissionService(repository, geoEnrichment, emailService);
  const dashboardService = createDashboardService(repository);
  const rateLimiter = createRateLimiter(rateLimiterOptions);

  app.get("/", (req, res) => {
    res.json({
      name: "Embeddable Widget & Lead-Capture Platform",
      version: "1.0.0",
      endpoints: [
        "/api/auth/signup",
        "/api/auth/login",
        "/api/widgets",
        "/api/widgets/:id",
        "/api/widgets/:id/embed",
        "/api/dashboard/stats",
        "/api/dashboard/submissions",
        "/widgets/:id/config",
        "/widget/v1/widget.js",
        "/submissions",
      ],
    });
  });

  app.get("/health", (req, res) => res.json({ status: "ok" }));

  app.use(createAuthRoutes(authService));
  app.use(createWidgetRoutes(widgetService, requireAuth));
  app.use(createDashboardRoutes(dashboardService, requireAuth));
  app.use(createPublicRoutes(widgetService, submissionService, rateLimiter));

  app.use((req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err, req, res, next) => {
    if (err.type === "entity.too.large" || err.status === 413) {
      return res.status(413).json({ error: "Payload too large" });
    }
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Malformed JSON body" });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

module.exports = { createApp };
