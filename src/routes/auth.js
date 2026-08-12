const express = require("express");

function createAuthRoutes(authService) {
  const router = express.Router();
  const jsonBody = express.json({ limit: "1mb" });

  router.post("/api/auth/signup", jsonBody, async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: "email and password are required" });
      }
      const result = await authService.signup(email, password);
      if (result.error) return res.status(400).json({ error: result.error });
      res.status(201).json(result.tenant);
    } catch (err) {
      next(err);
    }
  });

  router.post("/api/auth/login", jsonBody, async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: "email and password are required" });
      }
      const result = await authService.login(email, password);
      if (result.error) return res.status(401).json({ error: result.error });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createAuthRoutes };
