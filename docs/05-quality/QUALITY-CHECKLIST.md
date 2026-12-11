# Quality Checklist

Definitions of Done, the code-review checklist, performance requirements and how to check them, and the accessibility, security and documentation checks for the Event Ticket Booking System.

This document merges the planned QUALITY-CHECKLIST and PERFORMANCE-REQUIREMENTS documents. Testing technique lives in [TESTING-STRATEGY.md](./TESTING-STRATEGY.md); the test cases in [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md); acceptance criteria in [ACCEPTANCE-CRITERIA.md](../01-product/ACCEPTANCE-CRITERIA.md); final submission steps in [SUBMISSION-CHECKLIST.md](../06-delivery/SUBMISSION-CHECKLIST.md).

| Source | What it governs here |
|---|---|
| REQ-23 | Visually appealing, responsive, great UX |
| REQ-24, REQ-25 | TDD, clean code, meaningful naming and comments |
| DEC-042..DEC-048 | TDD commits, test DB, coverage guide, E2E, layering, logging, lint and strict TS |
| DEC-062 | NFR targets: list/search p95 < 300 ms locally on seed data; WCAG 2.2 AA; 360–1440 px; latest two evergreen browsers; indexes `Booking(userId, createdAt)`, `Booking(eventId)` |
| SEC-01..SEC-19 | Security baseline in [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md) |

Items marked **target** are goals checked by hand and recorded; they do not block a commit. Items marked **proposed** depend on tooling or script names fixed at scaffold time.

---

## 1. Definition of Done

### 1.1 Backend task (one behaviour or endpoint)

- [ ] The behaviour maps to a row in [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md) and, through it, to an AC, REQ/BR and DEC ID.
- [ ] A `test:` commit exists in which the new test fails for the expected reason, followed by a `feat:` / `fix:` commit that makes it pass (DEC-042). A `refactor:` commit follows only if something was worth improving.
- [ ] Tests assert `status`, `error.code` (and `details[].field` for validation), the response shape and the DB side effect, against the real test DB (DEC-043).
- [ ] Error responses use the envelope `{ "error": { "code", "message", "details"? } }` with a canonical code only; the check order matches [API-SPECIFICATION.md §1](../03-backend/API-SPECIFICATION.md#1-conventions) (and DEC-059 for cancel and PUT).
- [ ] Zod schemas are strict for body, query and params; `:id` validated as UUID.
- [ ] Anything that writes `capacity` or `seatsAvailable` follows [INVENTORY-AND-CONCURRENCY.md §2.1](../03-backend/INVENTORY-AND-CONCURRENCY.md#21-every-operation-that-touches-seats) and has a concurrency test ending with the inventory invariant.
- [ ] Transactions read DB time once with `SELECT now()` and lock the event row before booking rows (DEC-056).
- [ ] `passwordHash` and `deletedAt` never appear in a response.
- [ ] Whole backend suite green; `npm run lint` and `npm run typecheck` clean.
- [ ] The commit message follows [DEVELOPMENT-WORKFLOW.md §3](../06-delivery/DEVELOPMENT-WORKFLOW.md#3-commit-message-rules) including the AI trailer with two empty lines before it.
- [ ] AI-usage journal row added ([DEVELOPMENT-WORKFLOW.md §7.4](../06-delivery/DEVELOPMENT-WORKFLOW.md#74-running-ai-usage-journal)).

### 1.2 Frontend task (one component or screen)

- [ ] For `getBookState` / `BookButton`, `canCancel` / `BookingCard`, and `BookingDialog`: tests committed before the implementation (DEC-042).
- [ ] Loading (skeleton), empty, error (with Try again) and success states exist and are covered by component tests (DEC-036).
- [ ] Tests query by role and label; no assertions on CSS classes or snapshots.
- [ ] API calls go only through the feature hooks and `lib/api.ts`; query keys and invalidations match [FRONTEND-ARCHITECTURE.md §6](../04-frontend/FRONTEND-ARCHITECTURE.md#6-tanstack-query).
- [ ] Server `VALIDATION_ERROR` details appear under the matching field; other codes show the UI's own copy from [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md), with the server `message` only as a fallback for an unmapped code (DEC-063).
- [ ] Money formatted with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` from integer paise; dates shown in local time.
- [ ] Keyboard-only walkthrough of the new UI done; visible focus; after `dialog.close()` focus is explicitly returned to the trigger or its fallback (DEC-063).
- [ ] Layout checked at 360 px, 768 px and 1440 px; `prefers-reduced-motion` honoured (DEC-037).
- [ ] Visual result matches "Box Office Editorial" (DEC-033) per [DESIGN-SYSTEM.md](../04-frontend/DESIGN-SYSTEM.md).
- [ ] Frontend suite green; lint and type-check clean; commit message and journal as for backend.

### 1.3 Release

- [ ] All backend, frontend and E2E suites green from a clean working tree on one commit.
- [ ] `docs/TEST-REPORT.md` regenerated from that run by `scripts/generate-test-report.mjs` and committed; nothing in it edited by hand (DEC-044).
- [ ] Backend services + middleware line coverage reviewed against the ≥ 90% guide; every uncovered region below the guide either gained a meaningful test or has a written reason in the release notes or README.
- [ ] No `.only` / `.skip` / flaky `.todo` in tests ([TESTING-STRATEGY.md §11](./TESTING-STRATEGY.md#11-flaky-test-policy)).
- [ ] Performance targets measured and recorded (section 3).
- [ ] Accessibility checks done (section 4); zero axe violations in E2E.
- [ ] Security checks done (section 5).
- [ ] Documentation checks done (section 6).
- [ ] [SUBMISSION-CHECKLIST.md](../06-delivery/SUBMISSION-CHECKLIST.md) completed.

---

## 2. Code-review checklist

Applied to every diff before committing, by the developer, and for security-relevant code also by a fresh reviewer given only the diff ([DEVELOPMENT-WORKFLOW.md §7.3](../06-delivery/DEVELOPMENT-WORKFLOW.md#73-human-review-responsibilities)).

### 2.1 Correctness

- [ ] Endpoint paths, fields, enum values and error codes exist in [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md); nothing invented.
- [ ] Money is integer paise end to end; `totalPriceCents = unitPriceCents × tickets` computed once at booking time and never recomputed (DEC-015, DEC-055: BIGINT serialised as a JSON number).
- [ ] Every seat change is a conditional `updateMany` (or equivalent single-statement guard) inside a transaction; no read-then-write in TypeScript.
- [ ] "Started" and "upcoming" use DB now, with `>` for allowed and `<=` for started.
- [ ] List and search exclude soft-deleted events; sort is `startsAt` ascending; `pageSize` ≤ 50.
- [ ] A user may hold several bookings for the same event; no code assumes one.

### 2.2 Security

- [ ] Admin routes use `requireAdmin`; ownership checked on cancel (admins included); My Bookings filters by the caller's id (SEC-06, SEC-08).
- [ ] No raw SQL with user input; the only raw statements are the parameterless `SELECT now()` and the test `TRUNCATE` (SEC-05).
- [ ] Strict schemas reject `role`, `capacity`, `seatsAvailable`, `userId` where not allowed, and any field in a cancel body (SEC-04, DEC-063); `tickets` is limited to 1–100,000 (DEC-063).
- [ ] No password, token or `Authorization` header in logs, errors or test output; pino-http redaction covers them (SEC-14, DEC-047).
- [ ] 500 responses carry only the generic message (SEC-13).
- [ ] No `dangerouslySetInnerHTML`; `imageUrl` rendered only as an `<img src>` with http/https URLs (SEC-17).
- [ ] No secrets or real credentials in code, tests, seed, docs or commit messages (SEC-11).

### 2.3 Error handling

- [ ] Services throw the typed `AppError` with a canonical code; only the error middleware builds the envelope.
- [ ] No swallowed errors (`catch {}` without rethrow or deliberate handling and a comment).
- [ ] Prisma `P2002` mapped to `EVENT_CODE_TAKEN` / `EMAIL_TAKEN`; other Prisma errors fall through to 500.
- [ ] Frontend: every mutation handles `ApiError` codes it can receive and `NetworkError`; mutations never auto-retry.

### 2.4 Naming, comments, structure

- [ ] Names say what a thing is in domain terms (`seatsAvailable`, `bookTickets`, `canCancel`), not how it is implemented.
- [ ] Layering respected: routes → controllers → services → Prisma client; no repository layer (DEC-046); controllers hold no business rules.
- [ ] Comments explain **why** (a lock order, a rule source such as `BR-05`), not what the next line does.
- [ ] No dead code: no commented-out blocks, unused exports, unused dependencies, leftover `console.log`.
- [ ] TypeScript `strict` passes with no `any` and no `@ts-ignore` without a reason comment (DEC-048).
- [ ] Tests read as specifications: one behaviour per test, title states the behaviour (prefixed with its `TC-` ID where one exists), arrange-act-assert visible.

### 2.5 Ponytail ladder check

For every new file, dependency, abstraction or option, walk the ladder ([SKILL-APPLICABILITY-MATRIX.md](../discovery/SKILL-APPLICABILITY-MATRIX.md)) and stop at the first rung that works:

1. **Does it need to exist?** Is there a requirement (REQ/BR/AC) or decision behind it? If not, remove it.
2. **Can existing code be reused?** (an existing helper, schema or component).
3. **Does the platform already provide it?** (native `<dialog>` DEC-039, HTML validation DEC-040, Postgres constraints, `Intl.NumberFormat`).
4. **What is the minimum that fully works?**

The ladder never removes validation, data integrity, concurrency safety, security, accessibility or meaningful tests. A reviewer who finds a generic wrapper with one caller, a configuration option nobody sets, or a library for a few lines of code asks for it to be removed.

---

## 3. Performance requirements

The application is small; these checks prove there is no obvious inefficiency rather than tune for scale. All are measured locally against the dev DB with the seed data, API started with `npm run build && npm start` (not watch mode).

| ID | Requirement | Status | Source | Acceptance criterion (DEC-063) |
|---|---|---|---|---|
| PERF-01 | `GET /api/events` and `GET /api/events/search` p95 latency < 300 ms locally on the seed dataset | Requirement (measurement method proposed) | DEC-062 | AC-NFR-06 |
| PERF-02 | Event list, search and My Bookings queries use the indexes `events(startsAt)`, `events(category)`, `bookings(userId, createdAt)` where the planner would benefit | Requirement | DEC-062, [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md) | AC-NFR-06 (supports) |
| PERF-03 | Page sizes are bounded: default 12, max 50; larger values → 400 | Requirement (tested) | DEC-024, DEC-058 | AC-NFR-06 (supports); tested by AC-EVT-09, AC-SRCH-06 |
| PERF-04 | No N+1 queries in `GET /api/bookings/me` | Requirement | DEC-027 | AC-NFR-06 (supports) |
| PERF-05 | Initial JavaScript < 250 kB gzipped | **Target** | this document | AC-NFR-06 (frontend target; not a gate) |
| PERF-06 | Lighthouse Performance ≥ 90 and Accessibility ≥ 90 on `/events` | **Target** | this document | AC-NFR-06 (performance score), AC-NFR-01 (accessibility score); not a gate |

### 3.1 PERF-01: latency

**Proposed method A (autocannon).** Log in once to get a token into a shell variable (never pasted into docs or prompts), then:

```bash
# backend running with npm start; TOKEN obtained from POST /api/auth/login
npx autocannon -c 10 -d 20 -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4000/api/events?page=1&pageSize=12"
npx autocannon -c 10 -d 20 -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4000/api/events/search?name=live&category=CONCERT&minPriceCents=0&maxPriceCents=500000"
```

autocannon reports the 97.5th and 99th latency percentiles, not the 95th. If p97.5 < 300 ms, p95 is also below 300 ms; that is the pass rule.

**Proposed method B (timed script).** A small Node script (for example `scripts/measure-latency.mjs`, proposed) sends 200 sequential requests per endpoint with `fetch`, records `performance.now()` deltas, sorts them and reports the value at index `ceil(0.95 × n) − 1`. Use it if autocannon is not wanted as a tool.

Record: date, commit, machine (CPU and RAM in general terms), number of seeded events, p95 or p97.5 per endpoint. If the seed has too few events for a meaningful measurement, say so in the record rather than inventing a larger dataset.

### 3.2 PERF-02: index use

Run in `psql` against the dev DB (`docker compose exec db psql -U <db-user> event_booking`). Index names are Prisma's defaults and are confirmed from the migration SQL.

```sql
EXPLAIN ANALYZE
SELECT * FROM events
WHERE "deletedAt" IS NULL AND "startsAt" > now()
ORDER BY "startsAt" ASC
LIMIT 12 OFFSET 0;

EXPLAIN ANALYZE
SELECT * FROM events
WHERE "deletedAt" IS NULL AND "startsAt" > now() AND category = 'CONCERT'
ORDER BY "startsAt" ASC
LIMIT 12;

EXPLAIN ANALYZE
SELECT * FROM bookings
WHERE "userId" = '<an existing user id>'
ORDER BY "createdAt" DESC, id DESC;
```

With only seed data, PostgreSQL may correctly choose a sequential scan because the table fits in one page. To prove the index is **usable** for that query shape, repeat in the same session after `SET enable_seqscan = off;` and confirm an `Index Scan` (or `Bitmap Index Scan`) on `events_startsAt_idx`, `events_category_idx` or `bookings_userId_createdAt_idx`. Name and venue partial matches (`ILIKE '%…%'`) are not indexed by decision (DEC-062: no text-search index).

### 3.3 PERF-03: bounded pages

Covered by API tests: `pageSize=51` → 400 `VALIDATION_ERROR`; default page size 12. `GET /api/bookings/me` is unpaginated by design (DEC-027); a user's booking list is expected to stay small for this application.

### 3.4 PERF-04: My Bookings without N+1

The service uses one Prisma call:

```ts
prisma.booking.findMany({
  where: { userId },
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  include: { event: { select: { id: true, code: true, name: true, venue: true, startsAt: true, deletedAt: true } } },
});
```

Prisma resolves `include` with a fixed number of SQL statements (a bookings query plus one batched event query, or a single join), independent of how many bookings are returned. **Check:** in a test or a local run with Prisma query logging on (`new PrismaClient({ log: ['query'] })` or a `$on('query')` counter), the number of SQL statements for a user with 1 booking equals the number for a user with 10 bookings across 10 events. No loop in the service or controller loads events one by one.

### 3.5 PERF-05: bundle size (target)

```bash
cd frontend && npm run build
```

Vite prints each output chunk with its gzip size. Sum the gzip sizes of the JavaScript chunks referenced by `dist/index.html` (the entry chunk and its static imports; lazily loaded chunks are excluded). Target < 250 kB. If over, check for an accidental heavy import (for example a whole icon set instead of individual `lucide-react` icons) before considering code splitting.

### 3.6 PERF-06: Lighthouse (target)

1. `npm run build && npm run preview` in `frontend/` (port 4173) with the API running and `FRONTEND_ORIGIN=http://localhost:4173` for that run ([DEPLOYMENT-GUIDE.md §9](../06-delivery/DEPLOYMENT-GUIDE.md#9-ports-and-urls-dec-060)).
2. In Chrome, log in, open `/events` (the token stays in `localStorage`), open DevTools → Lighthouse, mode Navigation, categories Performance and Accessibility, device Mobile and then Desktop.
3. Record both scores per device with date and commit. Target ≥ 90 for each. Lighthouse against `/events` without logging in would measure the `/login` redirect instead, so the logged-in DevTools run is required.

---

## 4. Accessibility checks

Target: WCAG 2.2 AA (DEC-062). The full per-screen checklist is in [RESPONSIVE-AND-ACCESSIBILITY.md §4](../04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md#4-wcag-22-aa-checklist-for-these-screens).

| Check | How | When |
|---|---|---|
| Automated rules | `@axe-core/playwright` with WCAG 2.0/2.1/2.2 A and AA tags on `/login`, `/events`, `/bookings`, `/admin/events` and each dialog open; zero violations | Every E2E run |
| Accessible names | Component tests find controls by role and label; a control that cannot be found that way is a defect | Every frontend test run |
| Keyboard | Tab through each screen: skip link first, logical order, visible focus, every action reachable; Escape closes dialogs (unless busy); focus returns to the trigger | Each frontend task, and once per screen before release |
| Disabled Book reason | "Sold out" / "Started" visible as text, not colour or tooltip only | Component tests + manual |
| Status messages | Toasts use `role="status"`; errors use `role="alert"` or are linked by `aria-describedby` | Component tests |
| Contrast | Tokens in [DESIGN-SYSTEM.md](../04-frontend/DESIGN-SYSTEM.md) meet 4.5:1 for text, 3:1 for UI components; axe confirms on real pages | Design review + E2E |
| Reduced motion | OS "reduce motion" on: no transforms or slides, only instant or opacity changes (DEC-037) | Manual, once per screen |
| Zoom and reflow | 200% zoom and 320 CSS px width without horizontal scrolling of content | Manual, once per screen |
| Responsive | 360, 768, 1024, 1440 px | Manual, each frontend task |
| Screen reader smoke test | NVDA (Windows) or VoiceOver: log in, book, cancel | Once before release |

---

## 5. Security checks

| Check | Command or method | Pass rule | Source |
|---|---|---|---|
| Dependency audit | `npm audit --omit=dev --audit-level=high` in `backend/` and `frontend/` | No high or critical advisories in production dependencies; any accepted dev-only advisory is noted with a reason | SEC-16 |
| Tracked env files | `git ls-files \| grep -E '(^\|/)\.env' \| grep -vE '\.example$'` | No output | SEC-11 |
| Secrets in history | Commands in [SUBMISSION-CHECKLIST.md §5](../06-delivery/SUBMISSION-CHECKLIST.md#5-no-secrets-committed) | No output | SEC-11 |
| Secrets in `prompts/` | Redaction search in [DEVELOPMENT-WORKFLOW.md §9.5](../06-delivery/DEVELOPMENT-WORKFLOW.md#95-allowed-redactions) | No credentials, JWTs or personal paths | DEL-04, SEC-14 |
| Startup guard | Start the API with a `JWT_SECRET` shorter than 32 characters | Process exits with a clear message | SEC-11 |
| Auth and authorisation | API tests for missing, tampered, `alg: none`, expired tokens and deleted users (401); non-admin on admin routes and non-owner cancel (403) | All green | SEC-06, SEC-07, SEC-08, SEC-15 |
| Mass assignment | API tests: `role` on register, `capacity` / `seatsAvailable` on PUT → 400 | All green | SEC-04 |
| Headers and CORS | `curl -si http://localhost:4000/api/health` shows helmet headers and no `X-Powered-By`; a request with a foreign `Origin` gets no `Access-Control-Allow-Origin` | As stated | SEC-09, SEC-10 |
| Rate limit | With `NODE_ENV=development`, 11 login attempts in a minute → the 11th is 429 `RATE_LIMITED` | As stated | SEC-03 |
| Log redaction | Trigger a failed login and a booking in dev; read the log output | No password, token or `Authorization` value | SEC-14 |
| Error leakage | Force a 500 in a local experiment (not committed) | Body is the generic `INTERNAL_ERROR` message; stack only in the log | SEC-13 |

---

## 6. Documentation checks

- [ ] README covers project explanation, local setup for backend and frontend, how to run tests, screenshots in `docs/screenshots/`, and the "My AI Usage" section (DEL-02, REQ-28).
- [ ] README links `docs/TEST-REPORT.md` (DEL-03) and states honestly which frontend parts were not test-first (DEC-042).
- [ ] Every endpoint, field and error code in code matches [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md); any deliberate change is made in the doc in the same commit.
- [ ] Every `TC-` ID in [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md) has an implemented test (or is marked as not implemented with a reason), and test titles carry the IDs.
- [ ] `.env.example` files list every variable the code reads, with placeholders only.
- [ ] Relative links in `docs/` resolve (a quick check: `grep -rhoE '\]\(\.[^)]+\)' docs | sort -u`, then open each target).
- [ ] No document states a test result, coverage figure, latency or URL that was not measured; measured performance and Lighthouse figures carry date and commit.
- [ ] AI-usage journal is up to date; `prompts/` index lists every session ([DEVELOPMENT-WORKFLOW.md §9.6](../06-delivery/DEVELOPMENT-WORKFLOW.md#96-index-file-promptsreadmemd)).

---

## Open points

1. **PERF IDs.** Resolved by DEC-063: `PERF-01..PERF-06` stay here and map to `AC-NFR` criteria (last column of the table in §3); AC-NFR-06 points back to this section.
2. **Bundle and Lighthouse targets** (< 250 kB gzipped initial JS; ≥ 90 Performance and Accessibility on `/events`) are proposed here, not decided in the DECISION-LOG. Confirm they are targets, not gates.
3. **Latency tooling.** autocannon (run via `npx`) or a proposed `scripts/measure-latency.mjs`; choose one at implementation time. Neither is a project dependency yet.
4. **Seed dataset size.** The number of demo events in the seed is defined at implementation time ([DEPLOYMENT-GUIDE.md §5](../06-delivery/DEPLOYMENT-GUIDE.md#5-seed-data)). If it is very small, PERF-01 proves little; the record must state the event count used.
5. **N+1 check as a test.** PERF-04 can be an automated API test (query count for 1 vs 10 bookings) or a one-off manual check. Proposed as a test if Prisma query events are easy to count in the test setup; otherwise manual.
