# Build Log

Honest record of where AI (Claude) helped building this capstone, where
it was wrong, and what changed as a result. Per the ground rules: "the
AI wrote it" is not an answer at the demo — this file is what makes that
possible.

## What AI helped with

- Generated the initial layered architecture (repository / service /
  route separation) and the full implementation of each layer: auth,
  widget CRUD, submission handling, geo enrichment, rate limiting, spam
  filtering, dashboard aggregation.
- Wrote the embeddable `widget.js` client-side bundle.
- Wrote the automated test suite (9 tests) and the fixtures/mocks used
  to make geo-provider fallback and rate limiting deterministic without
  live network calls.
- Wrote this documentation set (README, EVIDENCE, capstone.yaml).

## Where AI was wrong, and what changed

**Body-size limit bypass (a real bug, caught by actually running the tests, not by inspection).**

The original design applied a global `express.json({ limit: "1mb" })`
in `app.js`, then a stricter `express.json({ limit: "20kb" })` on the
public `/submissions` route specifically, expecting the stricter limit
to apply there. When the "oversized payload returns 413" test was run,
it returned 201 instead. Root cause: Express's `body-parser` marks a
request as already parsed (`req._body`) the first time a JSON parser
middleware runs on it. The global 1MB parser ran first for every
request, including `/submissions`, so by the time the route-specific
20KB parser executed, it silently skipped re-parsing and re-checking the
size — the stricter limit never actually had a chance to apply.

First fix attempt was incomplete: removing the single global
`app.use(express.json(...))` from `app.js` but adding an *unconditional*
`router.use(express.json(...))` inside the auth/widgets/dashboard
routers reintroduced the identical bug, because `router.use()` with no
path still runs for every request that reaches that router — including
ones destined for a completely different router mounted later, since
Express evaluates each mounted router's own middleware stack before
checking whether any of its specific routes match.

The actual fix: apply `express.json(...)` as a parameter on each
individual route (`router.post("/api/widgets", requireAuth, jsonBody,
handler)`), never unconditionally on a whole router. This was only
caught because the test suite was actually executed (`node --test`)
after writing it, not assumed correct from reading the code. Both the
bug and the fix are captured in `EVIDENCE.md` and in this file so the
lesson isn't lost.

**Geo provider real endpoints, verified rather than assumed.**

Before writing `geoEnrichment.js`, the actual response shapes of
`ip-api.com` and `ipapi.co` were checked (their documented JSON fields,
error indicators, and free-tier constraints — e.g. `ip-api.com`'s free
tier is HTTP-only, not HTTPS) rather than guessed from memory, since
getting the failure-detection condition wrong (`data.status !==
"success"` for provider A, `data.error` for provider B) would silently
break the entire fallback chain the capstone is graded on.

## What a human (you) still needs to do

- Run `docker compose up` against real Postgres and confirm the schema
  migrates cleanly on a totally fresh volume.
- Run the app with the real (unmocked) geo providers at least once from
  a real network location, and note in `EVIDENCE.md` what they actually
  returned for your IP (local/loopback IPs will not resolve to a real
  location — this is expected, not a bug).
- Actually load `customer-site/index.html` in a real browser from a
  second origin and watch the widget render and submit — the automated
  tests prove the API contract the widget script depends on, but only a
  real browser proves the browser-side CORS behavior end-to-end the way
  a human evaluator will check it.
- Decide whether to keep, extend, or replace the two chosen widget
  types (`cta`, `popover`) beyond the fields the schema already accepts.
