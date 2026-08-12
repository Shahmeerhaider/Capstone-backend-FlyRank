const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");

const { createApp } = require("../src/app");
const inMemoryRepository = require("../src/repositories/inMemoryRepository");
const { createGeoEnrichment } = require("../src/services/geoEnrichment");

async function startTestApp({ rateLimiterOptions, geoProviders, emailService } = {}) {
  inMemoryRepository.reset();
  const repository = inMemoryRepository;

  const geoEnrichment = createGeoEnrichment(geoProviders || []);
  const email = emailService || { sendConfirmation: async () => true };

  const app = createApp({
    repository,
    geoEnrichment,
    emailService: email,
    rateLimiterOptions: rateLimiterOptions || { windowMs: 60000, max: 1000 },
  });

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const port = server.address().port;

  return { server, baseUrl: `http://127.0.0.1:${port}`, repository };
}

async function seedTenantAndWidget(repository, fields) {
  const passwordHash = await bcrypt.hash("password123", 10);
  const tenant = await repository.createTenant({ email: "owner@example.com", passwordHash });
  const widget = await repository.createWidget({
    tenantId: tenant.id,
    type: "signup_form",
    title: "Join us",
    description: "Weekly updates",
    fields: fields || [{ name: "email", label: "Email", type: "email", required: true }],
    buttonText: "Subscribe",
    displayOptions: {},
  });
  return { tenant, widget };
}

test("CORS preflight on /submissions answers with the right headers", async () => {
  const { server, baseUrl } = await startTestApp();
  try {
    const res = await fetch(`${baseUrl}/submissions`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://a-customer-site.example",
        "Access-Control-Request-Method": "POST",
      },
    });
    assert.equal(res.headers.get("access-control-allow-origin"), "https://a-customer-site.example");
  } finally {
    server.close();
  }
});

test("an invalid payload (missing a required field) returns 400, not 500", async () => {
  const { server, baseUrl, repository } = await startTestApp();
  try {
    const { widget } = await seedTenantAndWidget(repository);
    const res = await fetch(`${baseUrl}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widget_id: widget.id, data: {} }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /email is required/);
  } finally {
    server.close();
  }
});

test("an oversized payload returns 413", async () => {
  const { server, baseUrl, repository } = await startTestApp();
  try {
    const { widget } = await seedTenantAndWidget(repository);
    const hugeValue = "x".repeat(50_000);
    const res = await fetch(`${baseUrl}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widget_id: widget.id, data: { email: hugeValue } }),
    });
    assert.equal(res.status, 413);
  } finally {
    server.close();
  }
});

test("rate limiting returns 429 after a burst, without taking the API down", async () => {
  const { server, baseUrl, repository } = await startTestApp({
    rateLimiterOptions: { windowMs: 60000, max: 2 },
  });
  try {
    const { widget } = await seedTenantAndWidget(repository);
    const submit = () =>
      fetch(`${baseUrl}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ widget_id: widget.id, data: { email: "a@example.com" } }),
      });

    const first = await submit();
    const second = await submit();
    const third = await submit();

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(third.status, 429);

    // the API itself must still be up and answering other requests
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
  } finally {
    server.close();
  }
});

test("a filled honeypot field is silently dropped, never stored", async () => {
  const { server, baseUrl, repository } = await startTestApp();
  try {
    const { widget, tenant } = await seedTenantAndWidget(repository);
    const before = await repository.countSubmissions(tenant.id);

    const res = await fetch(`${baseUrl}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widget_id: widget.id,
        data: { email: "bot@example.com" },
        hp_field: "a bot filled this in",
      }),
    });

    const after = await repository.countSubmissions(tenant.id);
    assert.equal(res.status, 201); // looks successful to the bot
    assert.equal(after, before); // but nothing was actually stored
  } finally {
    server.close();
  }
});

test("geo fallback: provider A down, provider B answers, submission is enriched", async () => {
  const providerDown = async () => {
    throw new Error("provider A is down");
  };
  const providerAnswers = async () => ({ country: "Pakistan", city: "Faisalabad", provider: "mock-b" });

  const { server, baseUrl, repository } = await startTestApp({
    geoProviders: [providerDown, providerAnswers],
  });
  try {
    const { widget, tenant } = await seedTenantAndWidget(repository);
    const res = await fetch(`${baseUrl}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widget_id: widget.id, data: { email: "a@example.com" } }),
    });
    assert.equal(res.status, 201);

    const submissions = await repository.listSubmissions(tenant.id);
    assert.equal(submissions[0].country, "Pakistan");
    assert.equal(submissions[0].geo_provider, "mock-b");
  } finally {
    server.close();
  }
});

test("geo fallback: both providers down, submission still succeeds without geo data", async () => {
  const alwaysDown = async () => {
    throw new Error("down");
  };

  const { server, baseUrl, repository } = await startTestApp({
    geoProviders: [alwaysDown, alwaysDown],
  });
  try {
    const { widget, tenant } = await seedTenantAndWidget(repository);
    const res = await fetch(`${baseUrl}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widget_id: widget.id, data: { email: "a@example.com" } }),
    });
    assert.equal(res.status, 201);

    const submissions = await repository.listSubmissions(tenant.id);
    assert.equal(submissions[0].country, null);
    assert.equal(submissions[0].geo_provider, null);
  } finally {
    server.close();
  }
});

test("a failing confirmation email side effect never blocks a successful submission", async () => {
  const throwingEmail = {
    sendConfirmation: async () => {
      throw new Error("simulated email provider outage");
    },
  };

  const { server, baseUrl, repository } = await startTestApp({ emailService: throwingEmail });
  try {
    const { widget, tenant } = await seedTenantAndWidget(repository);
    const res = await fetch(`${baseUrl}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ widget_id: widget.id, data: { email: "a@example.com" } }),
    });
    assert.equal(res.status, 201);

    const count = await repository.countSubmissions(tenant.id);
    assert.equal(count, 1);
  } finally {
    server.close();
  }
});

test("the public config endpoint serves everything the widget script needs to render", async () => {
  const { server, baseUrl, repository } = await startTestApp();
  try {
    const { widget } = await seedTenantAndWidget(repository, [
      { name: "name", label: "Your name", type: "text", required: true },
      { name: "email", label: "Your email", type: "email", required: true },
    ]);

    const res = await fetch(`${baseUrl}/widgets/${widget.id}/config`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "public, max-age=60");

    const config = await res.json();
    assert.equal(config.title, "Join us");
    assert.equal(config.buttonText, "Subscribe");
    assert.equal(config.fields.length, 2);
    assert.deepEqual(
      config.fields.map((f) => f.name),
      ["name", "email"]
    );
  } finally {
    server.close();
  }
});
