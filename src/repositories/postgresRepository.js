// Same interface as inMemoryRepository.js. This is the only module in
// the codebase that issues SQL. Every query is parameterized.

const fs = require("fs");
const path = require("path");
const pool = require("../db/pool");

async function init() {
  const schema = fs.readFileSync(path.join(__dirname, "..", "db", "schema.sql"), "utf8");
  await pool.query(schema);
}

async function createTenant({ email, passwordHash }) {
  const { rows } = await pool.query(
    "INSERT INTO tenants (email, password_hash) VALUES ($1, $2) RETURNING *",
    [email, passwordHash]
  );
  return rows[0];
}

async function findTenantByEmail(email) {
  const { rows } = await pool.query("SELECT * FROM tenants WHERE email = $1", [email]);
  return rows[0] || null;
}

async function findTenantById(id) {
  const { rows } = await pool.query("SELECT * FROM tenants WHERE id = $1", [id]);
  return rows[0] || null;
}

async function createWidget({ tenantId, type, title, description, fields, buttonText, displayOptions }) {
  const { rows } = await pool.query(
    `INSERT INTO widgets (tenant_id, type, title, description, fields, button_text, display_options)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [tenantId, type, title, description || null, JSON.stringify(fields || []), buttonText || "Submit", JSON.stringify(displayOptions || {})]
  );
  return rows[0];
}

async function listWidgets(tenantId) {
  const { rows } = await pool.query("SELECT * FROM widgets WHERE tenant_id = $1 ORDER BY id", [tenantId]);
  return rows;
}

async function findWidgetForTenant(id, tenantId) {
  const { rows } = await pool.query("SELECT * FROM widgets WHERE id = $1 AND tenant_id = $2", [id, tenantId]);
  return rows[0] || null;
}

async function findWidgetPublic(id) {
  const { rows } = await pool.query("SELECT * FROM widgets WHERE id = $1", [id]);
  return rows[0] || null;
}

async function updateWidget(id, tenantId, patch) {
  const existing = await findWidgetForTenant(id, tenantId);
  if (!existing) return null;

  const merged = {
    type: patch.type ?? existing.type,
    title: patch.title ?? existing.title,
    description: patch.description ?? existing.description,
    fields: patch.fields ?? existing.fields,
    button_text: patch.button_text ?? existing.button_text,
    display_options: patch.display_options ?? existing.display_options,
  };

  const { rows } = await pool.query(
    `UPDATE widgets
     SET type = $1, title = $2, description = $3, fields = $4, button_text = $5, display_options = $6, updated_at = NOW()
     WHERE id = $7 AND tenant_id = $8
     RETURNING *`,
    [merged.type, merged.title, merged.description, JSON.stringify(merged.fields), merged.button_text, JSON.stringify(merged.display_options), id, tenantId]
  );
  return rows[0] || null;
}

async function deleteWidget(id, tenantId) {
  const { rowCount } = await pool.query("DELETE FROM widgets WHERE id = $1 AND tenant_id = $2", [id, tenantId]);
  return rowCount > 0;
}

async function createSubmission({ widgetId, tenantId, data, ip, country, city, geoProvider }) {
  const { rows } = await pool.query(
    `INSERT INTO submissions (widget_id, tenant_id, data, ip, country, city, geo_provider)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [widgetId, tenantId, JSON.stringify(data), ip || null, country || null, city || null, geoProvider || null]
  );
  return rows[0];
}

async function listSubmissions(tenantId, { widgetId } = {}) {
  if (widgetId !== undefined) {
    const { rows } = await pool.query(
      "SELECT * FROM submissions WHERE tenant_id = $1 AND widget_id = $2 ORDER BY created_at DESC",
      [tenantId, widgetId]
    );
    return rows;
  }
  const { rows } = await pool.query("SELECT * FROM submissions WHERE tenant_id = $1 ORDER BY created_at DESC", [tenantId]);
  return rows;
}

async function statsByWidget(tenantId) {
  const { rows } = await pool.query(
    "SELECT widget_id, COUNT(*)::int AS count FROM submissions WHERE tenant_id = $1 GROUP BY widget_id",
    [tenantId]
  );
  return rows;
}

async function statsByGeo(tenantId) {
  const { rows } = await pool.query(
    "SELECT COALESCE(country, 'unknown') AS country, COUNT(*)::int AS count FROM submissions WHERE tenant_id = $1 GROUP BY country",
    [tenantId]
  );
  return rows;
}

async function countSubmissions(tenantId) {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM submissions WHERE tenant_id = $1", [tenantId]);
  return rows[0].count;
}

module.exports = {
  init,
  createTenant,
  findTenantByEmail,
  findTenantById,
  createWidget,
  listWidgets,
  findWidgetForTenant,
  findWidgetPublic,
  updateWidget,
  deleteWidget,
  createSubmission,
  listSubmissions,
  statsByWidget,
  statsByGeo,
  countSubmissions,
};
