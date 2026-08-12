# Embeddable Widget & Lead-Capture Platform

A platform that lets a customer create an embeddable widget, hand out a
single `<script>` tag, and safely accept submissions from any website on
the public internet — validated, spam-filtered, geo-enriched, and
dashboarded. This is a FlyRank Backend Track capstone.

## Architecture

Three separate request paths, kept separate in the code as well as on paper:

```
Widget Owner (authenticated, JWT)
  |
  v
Widget Management API --> Widget Service --> Repository --> Postgres/in-memory
  |
  v
embed snippet: <script src=".../widget/v1/widget.js?id=123"></script>


Customer Website (any origin)
  |
  v
<script src="widget.js?id=123">
  |
  v
GET /widgets/:id/config  (public, CORS, short cache)
  |
  v
renders a form in the visitor's browser


Website Visitor
  |
  v
POST /submissions  (public, CORS, rate-limited)
  |
  v
honeypot check -----------------> spam? --> 201 (fake success), never stored
  |
  v (not spam)
validate against widget.fields -> invalid? --> 400, never a 500
  |
  v (valid)
geo enrichment: Provider A --(fails)--> Provider B --(fails)--> store anyway, no geo
  |
  v
store submission (Repository)
  |
  v
confirmation email side effect --(fails)--> logged, submission still succeeds


Widget Owner (authenticated)
  |
  v
GET /api/dashboard/stats, /api/dashboard/submissions
```

## Layers

```
server.js                          entry point: build repository, geo enrichment, app, listen
src/app.js                         wires every service and route together (dependency injection)
src/repositories/index.js          the only place that decides Postgres vs in-memory
src/repositories/postgresRepository.js   real backend, parameterized SQL only
src/repositories/inMemoryRepository.js   used automatically by every test, and when DATABASE_URL is unset
src/services/authService.js        signup, login, JWT issuing and verification
src/services/widgetService.js      widget CRUD, validation, embed snippet generation
src/services/submissionService.js  the hardened public submission path: spam, validation, geo, storage, side effect
src/services/geoEnrichment.js      provider fallback chain, providers are injected (testable without real network)
src/services/emailService.js       the safe side effect; can be forced to fail for testing
src/services/rateLimiter.js        in-memory sliding-window limiter, keyed by IP + widget
src/services/spamFilter.js         honeypot field check
src/services/dashboardService.js   aggregate stats for the owner dashboard
src/middleware/authMiddleware.js   verifies the bearer JWT, attaches req.tenantId, never trusts a client-supplied id
src/routes/                        thin HTTP layer; every route calls a service, never touches SQL or business rules directly
public/widget/v1/widget.js         the embeddable client-side bundle, versioned and long-cached
customer-site/index.html           a plain HTML page on a different origin, for the real embed test
test/api.test.js                   9 automated tests, run against the in-memory repository
```

This layering is what makes the architecture rubric's claim literal, not
aspirational: the entire test suite runs against `inMemoryRepository`
while `postgresRepository` implements the exact same function signatures
against real SQL. Swapping which one is active is one line in
`src/repositories/index.js`, driven by whether `DATABASE_URL` is set.

## Running it

### With Docker (recommended)

```bash
cp .env.example .env
# edit .env: set a real JWT_SECRET
docker compose up
```

This starts Postgres (with a volume, so data survives restarts) and the
API, with `api` waiting until `db` reports healthy before starting.

```bash
npm run seed
```

Seeds one demo tenant (`demo@example.com` / `demo1234`) and one demo
widget, and prints its id and embed snippet.

### Without Docker

```bash
npm install
cp .env.example .env
npm start
```

If `DATABASE_URL` is left unset, storage falls back to in-memory
automatically — useful for a quick look, though data will not persist
between restarts in that mode.

### Trying the actual embed

1. Run `npm run seed` (requires Postgres/Docker) and copy the widget id
   it prints.
2. Open `customer-site/index.html` and replace `WIDGET_ID` in the
   `<script>` tag with that id.
3. Serve that file from a **different port** than the API, so the
   browser genuinely treats it as a different origin:
   ```bash
   cd customer-site
   npx serve -l 5500
   ```
4. Open `http://localhost:5500` in a browser. The form renders from the
   embedded script; submitting it posts cross-origin to the API on port
   3000, which only works because CORS is configured correctly on the
   public routes.

## API reference

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/auth/signup` | none | `{ email, password }` -> 201 |
| POST | `/api/auth/login` | none | `{ email, password }` -> 200, `{ token }` |
| POST | `/api/widgets` | bearer | create a widget, tenant-scoped |
| GET | `/api/widgets` | bearer | list this tenant's widgets only |
| GET | `/api/widgets/:id` | bearer | 404 if it belongs to another tenant |
| PUT | `/api/widgets/:id` | bearer | update, tenant-scoped |
| DELETE | `/api/widgets/:id` | bearer | 204, tenant-scoped |
| GET | `/api/widgets/:id/embed` | bearer | returns the `<script>` snippet |
| GET | `/api/dashboard/stats` | bearer | totals, per-widget, per-country |
| GET | `/api/dashboard/submissions` | bearer | optionally filtered by `?widget_id=` |
| GET | `/widgets/:id/config` | none, CORS | public config the widget script renders from; `Cache-Control: public, max-age=60` |
| GET | `/widget/v1/widget.js` | none, CORS | the embeddable bundle; `Cache-Control: public, max-age=31536000, immutable` |
| POST | `/submissions` | none, CORS, rate-limited | the hardened public path described above |
| GET | `/health` | none | liveness check |

## Abuse protection

- **Rate limiting**: an in-memory sliding window keyed by `IP + widget id`. A
  burst above the configured threshold gets `429`; the API keeps serving
  everyone else.
- **Spam control**: a honeypot field (`hp_field`) hidden from real
  visitors via CSS in `widget.js`, but present in the DOM. A form-filling
  bot fills it; a real visitor never sees it. A filled honeypot is
  answered with a normal-looking `201` so the bot has no signal it was
  caught, but nothing is stored.

## Enrichment and safe side effects

- `src/services/geoEnrichment.js` tries an ordered list of providers.
  The first one that answers wins; a thrown error or timeout moves to
  the next provider instead of failing the request. If every provider is
  down, the submission is still stored, just without `country`/`city`.
  Providers are passed in as a list, which is what makes the fallback
  chain fully mockable in tests without a real network call.
- The confirmation email in `src/services/emailService.js` is a side
  effect wrapped in try/catch at the call site
  (`submissionService.js`): its failure is logged and the submission's
  success response is never affected. Set `FORCE_EMAIL_FAILURE=1` to
  prove this on demand.

## Tests

```bash
npm test
```

9 tests, all run against `inMemoryRepository` with injected mock geo
providers and email services, so the suite is deterministic and needs no
live network or database:

1. CORS preflight on `/submissions` answers with the right
   `Access-Control-Allow-Origin` header
2. an invalid payload (missing a required field) returns 400, not 500
3. an oversized payload returns 413
4. rate limiting returns 429 after a burst, and the API stays up for
   other requests
5. a filled honeypot field is silently dropped and never stored
6. geo fallback: provider A down, provider B answers, submission is
   enriched
7. geo fallback: both providers down, submission still succeeds without
   geo data
8. a failing confirmation email side effect never blocks a successful
   submission
9. the public config endpoint serves everything the widget script needs
   to render

All 9 currently pass. One genuine bug was caught and fixed while writing
this suite: Express's global body parser was consuming the request body
under a 1MB limit before the submission route's stricter 20KB limit ever
got a chance to run, so oversized payloads were silently accepted
instead of rejected. The fix, and why, is in `BUILDLOG.md`.

## Realistic scope taken

Per the brief's own guidance on where "enough" is:

- One widget type actively used in the demo (`signup_form`); `cta` and
  `popover` are accepted by validation but not styled differently.
- The widget UI is a plain form, unstyled beyond basic CSS in the
  customer-site test page — the grading surface is the backend.
- Email is logged to the console, not actually sent. What is graded is
  that its failure cannot block a submission, which is demonstrated in
  test 8 and reproducible with `FORCE_EMAIL_FAILURE=1`.
- Geo providers are mocked in the automated test suite; the real free
  APIs (ip-api.com, ipapi.co) are wired up for manual/local development
  and are what runs when you hit `/submissions` from `npm start` without
  overriding the providers.

## Known limitations

- Geo lookups on `127.0.0.1`/`::1` (which is what every local visitor
  is) will not return real location data from either free provider —
  this is expected locally; the fallback chain and graceful
  degradation are what's actually being demonstrated, not real
  geolocation accuracy.
- The rate limiter is in-memory and per-process. Running more than one
  API instance behind a load balancer would need a shared store (e.g.
  Redis) instead — noted here rather than silently ignored.
- `ip-api.com`'s free tier is HTTP-only, not HTTPS; this is a constraint
  of the free provider itself, not a choice made in this codebase.
