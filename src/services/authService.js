const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

function createAuthService(repository) {
  const secret = process.env.JWT_SECRET || "dev_secret_change_me";

  return {
    async signup(email, password) {
      const existing = await repository.findTenantByEmail(email);
      if (existing) {
        return { error: "An account with this email already exists" };
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const tenant = await repository.createTenant({ email, passwordHash });
      return { tenant: { id: tenant.id, email: tenant.email, created_at: tenant.created_at } };
    },

    async login(email, password) {
      const tenant = await repository.findTenantByEmail(email);
      if (!tenant) {
        return { error: "Invalid email or password" };
      }
      const valid = await bcrypt.compare(password, tenant.password_hash);
      if (!valid) {
        return { error: "Invalid email or password" };
      }
      const token = jwt.sign({ tenantId: tenant.id, email: tenant.email }, secret, { expiresIn: "1h" });
      return { token };
    },

    verifyToken(token) {
      return jwt.verify(token, secret);
    },
  };
}

module.exports = { createAuthService };
