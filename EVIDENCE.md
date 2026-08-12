# Evidence

One proof per Definition-of-Done checkbox, captured from real runs of
this codebase against the in-memory repository with injected mock geo
providers and an injected email service (so the transcripts below are
deterministic and reproducible — run the commands yourself to regenerate
them exactly).

## Widget management

**Authenticated CRUD; requests without valid auth are rejected**

```
GET /api/widgets with no token -> 401 {"error":"Access token required"}
```

**Multi-tenant isolation proven: tenant A cannot read or modify tenant B's data**

```
Tenant isolation: tenant B reading tenant A widget -> 404 {"error":"Widget not found"}
```

Not a 403 — the repository query itself is scoped by `tenant_id`
(`findWidgetForTenant(id, tenantId)` in both repositories), so a widget
belonging to another tenant does not exist from this tenant's point of
view at the query level, not just at a permission check layered on top.

**Embed snippet generated per widget**

```
GET /api/widgets/:id/embed -> 200 {"snippet":"<script src=\"http://127.0.0.1:45001/widget/v1/widget.js?id=1\"></script>"}
```

## Widget delivery

**Public config endpoint serves a small payload with correct cache headers**

```
GET /widgets/:id/config (public, no auth) -> 200 Cache-Control: public, max-age=60
```

**Widget JavaScript served as a versioned bundle**

```
GET /widget/v1/widget.js -> 200
Cache-Control: public, max-age=31536000, immutable
Content-Type: application/javascript; charset=utf-8
bundle length: 3539 bytes
```

Path itself carries the version (`/widget/v1/`); a future breaking
change ships at `/widget/v2/widget.js` instead of invalidating this URL.

**Widget renders on a page served from a different origin than the API**

See `customer-site/index.html` — plain HTML on a separate local port,
loading `widget.js` from the API's origin (port 3000) and rendering the
form entirely client-side. Automated proxy for this in the test suite:
test 9, "the public config endpoint serves everything the widget script
needs to render", asserts the config response contains the exact fields
`widget.js` iterates over to build the form (`title`, `buttonText`,
`fields`).

## Public submission API

**Cross-origin submissions work: CORS headers correct, preflight handled**

```
npm test -> ok 1 - CORS preflight on /submissions answers with the right headers
```
Asserts `Access-Control-Allow-Origin` echoes the request's `Origin`
header on an `OPTIONS` request with `Access-Control-Request-Method: POST`.

**All incoming input validated; malformed and oversized payloads rejected with 4xx**

```
npm test -> ok 2 - an invalid payload (missing a required field) returns 400, not 500
npm test -> ok 3 - an oversized payload returns 413
```

**Valid submissions stored safely, linked to the right widget and tenant**

```
POST /submissions -> 201 {"id":1,"widget_id":1,"tenant_id":1,"data":{"email":"visitor@example.com"},"ip":"127.0.0.1","country":"Pakistan","city":"Faisalabad","geo_provider":"mock","created_at":"..."}
```

## Abuse protection

**Rate limiting per IP and/or per widget returns 429 under a burst, API keeps serving legitimate traffic**

```
npm test -> ok 4 - rate limiting returns 429 after a burst, without taking the API down
```
The test sends 3 requests with `max: 2` configured; the third returns
429, and `GET /health` immediately after still returns 200 — the process
itself never goes down.

**At least one spam-prevention technique demonstrably blocks a spam submission**

```
npm test -> ok 5 - a filled honeypot field is silently dropped, never stored
```
The response is a normal-looking 201 (so a bot has no signal it was
caught), while `repository.countSubmissions()` before and after the
call are asserted equal — nothing was actually written.

## Enrichment & safe side effects

**IP -> geo enrichment uses a provider fallback chain: A down -> B answers -> enriched**

```
npm test -> ok 6 - geo fallback: provider A down, provider B answers, submission is enriched
```
Provider A is a mock function that always throws; provider B is a mock
that always resolves. The stored submission's `country`/`geo_provider`
come from provider B.

**All providers down -> submission still succeeds, without geo**

```
npm test -> ok 7 - geo fallback: both providers down, submission still succeeds without geo data
```

**A failing confirmation email/webhook does not prevent the submission from being stored**

```
npm test -> ok 8 - a failing confirmation email side effect never blocks a successful submission
```
The injected email service always throws
`"simulated email provider outage"`; the submission still returns 201
and is present in the repository afterward. This is also reproducible
manually with `FORCE_EMAIL_FAILURE=1 npm start`.

## Tests & documentation

**Automated tests cover CORS preflight, invalid payload, oversized payload, rate limiting, spam control, provider fallback, and successful widget rendering**

```
$ npm test

ok 1 - CORS preflight on /submissions answers with the right headers
ok 2 - an invalid payload (missing a required field) returns 400, not 500
ok 3 - an oversized payload returns 413
ok 4 - rate limiting returns 429 after a burst, without taking the API down
ok 5 - a filled honeypot field is silently dropped, never stored
ok 6 - geo fallback: provider A down, provider B answers, submission is enriched
ok 7 - geo fallback: both providers down, submission still succeeds without geo data
ok 8 - a failing confirmation email side effect never blocks a successful submission
ok 9 - the public config endpoint serves everything the widget script needs to render

# tests 9
# pass 9
# fail 0
```

**README with architecture diagram, setup instructions, and API documentation**

See `README.md` — ASCII architecture diagram, Docker and non-Docker run
instructions, full endpoint table with auth requirements, and a
documented known-limitations section.

## What is not yet covered by a live run

The transcripts above come from the in-memory repository, which every
automated test uses on purpose, so the suite is deterministic and needs
no live database or network. Running `docker compose up` against real
Postgres and hitting the endpoints with real geo providers (no mocks)
has not been captured here yet — do that once, and append the real
`docker compose up` log and one real cross-origin `curl` transcript
below this line before final submission.

### Your real Postgres + live-provider run goes here

```
paste your own docker compose up log and one real curl transcript here
```
