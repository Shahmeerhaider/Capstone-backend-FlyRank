// Same interface as postgresRepository.js. Used automatically when
// DATABASE_URL is not set, and always used in tests, so the test suite
// never depends on a live database.

let tenants = [];
let widgets = [];
let submissions = [];
let nextTenantId = 1;
let nextWidgetId = 1;
let nextSubmissionId = 1;

function reset() {
  tenants = [];
  widgets = [];
  submissions = [];
  nextTenantId = 1;
  nextWidgetId = 1;
  nextSubmissionId = 1;
}

async function init() {}

async function createTenant({ email, passwordHash }) {
  const tenant = { id: nextTenantId++, email, password_hash: passwordHash, created_at: new Date().toISOString() };
  tenants.push(tenant);
  return tenant;
}

async function findTenantByEmail(email) {
  return tenants.find((t) => t.email === email) || null;
}

async function findTenantById(id) {
  return tenants.find((t) => t.id === Number(id)) || null;
}

async function createWidget({ tenantId, type, title, description, fields, buttonText, displayOptions }) {
  const now = new Date().toISOString();
  const widget = {
    id: nextWidgetId++,
    tenant_id: Number(tenantId),
    type,
    title,
    description: description || null,
    fields: fields || [],
    button_text: buttonText || "Submit",
    display_options: displayOptions || {},
    created_at: now,
    updated_at: now,
  };
  widgets.push(widget);
  return widget;
}

async function listWidgets(tenantId) {
  return widgets.filter((w) => w.tenant_id === Number(tenantId));
}

async function findWidgetForTenant(id, tenantId) {
  return widgets.find((w) => w.id === Number(id) && w.tenant_id === Number(tenantId)) || null;
}

async function findWidgetPublic(id) {
  return widgets.find((w) => w.id === Number(id)) || null;
}

async function updateWidget(id, tenantId, patch) {
  const widget = await findWidgetForTenant(id, tenantId);
  if (!widget) return null;
  Object.assign(widget, patch, { updated_at: new Date().toISOString() });
  return widget;
}

async function deleteWidget(id, tenantId) {
  const index = widgets.findIndex((w) => w.id === Number(id) && w.tenant_id === Number(tenantId));
  if (index === -1) return false;
  widgets.splice(index, 1);
  return true;
}

async function createSubmission({ widgetId, tenantId, data, ip, country, city, geoProvider }) {
  const submission = {
    id: nextSubmissionId++,
    widget_id: Number(widgetId),
    tenant_id: Number(tenantId),
    data,
    ip: ip || null,
    country: country || null,
    city: city || null,
    geo_provider: geoProvider || null,
    created_at: new Date().toISOString(),
  };
  submissions.push(submission);
  return submission;
}

async function listSubmissions(tenantId, { widgetId } = {}) {
  return submissions.filter(
    (s) => s.tenant_id === Number(tenantId) && (widgetId === undefined || s.widget_id === Number(widgetId))
  );
}

async function statsByWidget(tenantId) {
  const rows = await listSubmissions(tenantId);
  const counts = new Map();
  for (const row of rows) {
    counts.set(row.widget_id, (counts.get(row.widget_id) || 0) + 1);
  }
  return [...counts.entries()].map(([widgetId, count]) => ({ widget_id: widgetId, count }));
}

async function statsByGeo(tenantId) {
  const rows = await listSubmissions(tenantId);
  const counts = new Map();
  for (const row of rows) {
    const key = row.country || "unknown";
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].map(([country, count]) => ({ country, count }));
}

async function countSubmissions(tenantId) {
  return (await listSubmissions(tenantId)).length;
}

module.exports = {
  reset,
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
