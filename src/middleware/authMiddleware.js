// Every authenticated route uses this. It never trusts a tenant_id from
// the request body or query string -- only from a verified JWT.

function createAuthMiddleware(authService) {
  return function requireAuth(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Access token required" });
    }
    const token = header.slice("Bearer ".length).trim();
    try {
      const payload = authService.verifyToken(token);
      req.tenantId = payload.tenantId;
      next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
  };
}

module.exports = { createAuthMiddleware };
