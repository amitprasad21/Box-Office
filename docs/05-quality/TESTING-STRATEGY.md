# Testing Strategy

How the Event Ticket Booking System is tested: the test levels, the tools and their configuration, the TDD procedure, concurrency testing, frontend and E2E approach, coverage, the generated test report, entry and exit criteria, test data, flaky tests and the commands to run everything.

This document merges the planned TESTING-STRATEGY, TEST-PLAN and TDD-WORKFLOW documents. It says **how** testing is done. **What** is tested (the individual cases with IDs `TC-<LAYER>-<AREA>-nn`) is in [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md); the behaviours those cases prove are in [ACCEPTANCE-CRITERIA.md](../01-product/ACCEPTANCE-CRITERIA.md) (`AC-<AREA>-nn`). This document does not repeat either list.

| Source | What it governs here |
|---|---|
| REQ-02 | Tests run against a real PostgreSQL database, never an in-memory substitute |
| REQ-24 | Tests first, visible Red-Green-Refactor, high and meaningful coverage |
| DEL-03 | A test report showing real results |
| DEC-011 | Server is the source of truth; backend carries most of the test weight |
| DEC-042 | Backend strict TDD with `test:` / `feat:` / `refactor:` commits; frontend tests-first for Book button states, cancel eligibility and the booking dialog |
| DEC-043 | Separate test DB, sequential API test files, truncate between tests, parallel-request concurrency tests |
| DEC-044 | ≥ 90% lines on backend services and middleware as a guide; `docs/TEST-REPORT.md` generated from real runs |
| DEC-045 | Three Playwright flows |
| DEC-056 | DB time read once per transaction with `SELECT now()`; event row locked before booking rows |
| DEC-060 | `backend/.env.test` with its own `DATABASE_URL`; bcrypt cost 4 in tests; E2E uses the test DB, reset and seeded in Playwright global setup |
| DEC-061 | `fetch` stubbed with `vi.stubGlobal` (no MSW); jsdom `<dialog>` polyfill; `@axe-core/playwright` |
| DEC-062 | `scripts/generate-test-report.mjs` |

Related: [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) (the transactions and the concurrency situations under test), [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md), [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md), [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md), [FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md), [RESPONSIVE-AND-ACCESSIBILITY.md](../04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md), [DEVELOPMENT-WORKFLOW.md](../06-delivery/DEVELOPMENT-WORKFLOW.md), [DEPLOYMENT-GUIDE.md](../06-delivery/DEPLOYMENT-GUIDE.md), [QUALITY-CHECKLIST.md](./QUALITY-CHECKLIST.md).

All configuration and helper code below is **proposed**. Exact file names are fixed when the scaffold is created; the behaviour described here is what matters.

---

## 1. Test pyramid

The weight sits on backend API integration tests, because almost every rule in this system (seat counts, started checks, ownership, check order, error codes) lives in the API and the database (DEC-011). Pure unit tests are used only where there is logic without I/O.

```mermaid
flowchart TB
    E2E["E2E (Playwright) - 3 flows + axe checks"]
    UI["Frontend component tests (RTL + Vitest) - about 50-70"]
    FU["Frontend pure logic tests (Vitest) - about 25-35"]
    CONC["Concurrency tests (Vitest + Supertest, real DB) - about 8-12"]
    API["Backend API integration tests (Vitest + Supertest, real DB) - about 150-200"]
    BU["Backend unit tests (Vitest, no DB) - about 20-40"]
    E2E --> UI --> FU --> CONC --> API --> BU
```

| Layer | `TC-` prefix | Rough count | Runs in | Typical time per test |
|---|---|---|---|---|
| Backend unit | `TC-UNIT-*` | 20–40 | Node, no DB | < 5 ms |
| Backend API integration | `TC-API-*` | 150–200 | Node + Supertest + test DB | 20–100 ms |
| Concurrency | `TC-CONC-*` | 8–12 | Node + Supertest + test DB, parallel requests | 0.3–3 s |
| Frontend pure logic and component | `TC-UNIT-*` (pure functions), `TC-UI-*` | 75–105 | Vitest + jsdom | 5–100 ms |
| E2E | `TC-E2E-*` | 3 flows | Playwright, Chromium, real API + test DB | 5–20 s |

The counts are estimates to show the shape. The actual numbers are whatever [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md) lists and [TEST-REPORT.md](../TEST-REPORT.md) reports; this document never states results.

### 1.1 What each layer tests and what it must not

| Layer | Tests | Must not |
|---|---|---|
| Backend unit | Pure functions with branching logic: Zod schemas (code trim + uppercase, `tickets` integer ≥ 1, strict unknown-key rejection, `from > to`, `minPriceCents > maxPriceCents`, password 8–72 bytes), env validation (`JWT_SECRET` ≥ 32 chars refuses startup), error-to-envelope mapping (`ZodError`, Prisma `P2002`, unknown error → 500 generic message), total price computation | Touch the database; mock Prisma to "test" a service (a mocked `updateMany` proves nothing about SQL guards or locks); re-test what an API test already proves end to end |
| Backend API integration | Every endpoint through HTTP via Supertest on the real Express app and the real test DB: status codes, the error envelope, the check order (401 → 403 → 400 → 404 → 409, with the DEC-059 orders for cancel and PUT and the DEC-063 order for the add-seats ceiling), response shapes (no `passwordHash`, `isDeleted` on booking events), DB side effects (seat counts, booking status, `cancelledAt`, `deletedAt`), DB CHECK constraints | Mock Prisma, the clock or the auth middleware; depend on seed data or on another test's data; depend on test order; assert on illustrative error messages (only `status`, `error.code`, `details[].field` and the exact login message, per [API-SPECIFICATION.md §2.2](../03-backend/API-SPECIFICATION.md#22-error-code-table)) |
| Concurrency | The races in [INVENTORY-AND-CONCURRENCY.md §9](../03-backend/INVENTORY-AND-CONCURRENCY.md#9-concurrency-and-integrity-situations): last seats, double and concurrent cancel, delete racing bookings, add-seats racing bookings, rollback after a failed insert | Use sleeps or timing to force an interleaving; assert on which request won (only on counts and final DB state) |
| Frontend pure logic | `getBookState(event, now)`, `canCancel(booking, now)`, `lib/format.ts` (`formatPrice` in `en-IN` INR, `rupeesToPaise`, date conversion of local day bounds to ISO UTC per DEC-061), filter normalisation, `fieldErrors()` | Render components |
| Frontend component | Behaviour a user sees: labels and disabled state of the Book button, booking dialog stepper and live total, error code → message mapping, server `details` shown under the matching field, loading / empty / error / success states, route guards, global 401 → logout (except the login form's own 401, DEC-060), query invalidation after mutations | Hit a real network; assert on Tailwind classes, DOM structure or snapshots; test focus trapping or real `<dialog>` modality (jsdom does not implement it; E2E covers it) |
| E2E | The three DEC-045 flows across the real SPA, API and DB, plus automated axe checks on each screen | Repeat validation permutations or every error code (API and component tests own those); run against the dev DB |

---

## 2. Tools and configuration

| Tool | Used for | Where |
|---|---|---|
| Vitest | Test runner for backend and frontend; coverage via `@vitest/coverage-v8` | `backend/`, `frontend/` |
| Supertest | HTTP requests against an Express app built with `createApp()` from `src/app.ts` (no port opened; DEC-063) | `backend/` |
| PostgreSQL 16 test database | Real DB for API and concurrency tests (REQ-02, DEC-043); `event_booking_test` in the same Docker Compose Postgres as dev | Docker Compose |
| Prisma client | Test helpers: truncate, factories, direct inserts of past events, invariant checks | `backend/tests/helpers/` |
| React Testing Library, `@testing-library/user-event`, `@testing-library/jest-dom` | Component tests | `frontend/` |
| jsdom | DOM environment for component tests | `frontend/` |
| Playwright (Chromium only) | E2E flows | `frontend/e2e/` |
| `@axe-core/playwright` | Automated accessibility checks in E2E (DEC-061) | `frontend/e2e/` |

### 2.1 Backend test environment: `backend/.env.test`

Tests read their settings from `backend/.env.test` (DEC-060). It has its **own** `DATABASE_URL` pointing at the test database; there is no `TEST_DATABASE_URL`. The file is git-ignored like every `.env.*` file except `.env.example`; its template `backend/.env.test.example` with placeholders is committed through a `.gitignore` exception (`!backend/.env.test.example`) so a fresh clone knows what to create (DEC-063).

```dotenv
# backend/.env.test (values are local test placeholders, never real secrets)
NODE_ENV=test
PORT=4000
DATABASE_URL=postgresql://<db-user>:<db-password>@localhost:5432/event_booking_test?schema=public&connection_limit=10
JWT_SECRET=<test-only-random-string-of-at-least-32-characters>
FRONTEND_ORIGIN=http://localhost:5173
ADMIN_EMAIL=<e2e-admin-email>
ADMIN_PASSWORD=<e2e-admin-password>
```

What `NODE_ENV=test` changes in the app (and nothing else): bcrypt cost 4 instead of 12 (DEC-060), auth rate limiter disabled (DEC-030), logger level lowered so test output stays readable.

**Test seams (DEC-063).** The app is built by a factory, `createApp({ rateLimit })`; `rateLimit` defaults to off when `NODE_ENV=test`, and the one rate-limit test (TC-API-AUTH-16) builds its own app with `createApp({ rateLimit: true })`. The health-failure test (TC-API-NFR-02) stubs the Prisma `$queryRaw` call with `vi.spyOn(...).mockRejectedValueOnce(...)` and restores it after the test; no unreachable database URL is needed.

`ADMIN_EMAIL` / `ADMIN_PASSWORD` are used only by the E2E seed (section 7); API tests create their admin with a factory.

**Safety guard.** The Vitest global setup refuses to run if the database name in `DATABASE_URL` does not end in `_test`. This makes it impossible for a test run to truncate the dev database.

### 2.2 Backend Vitest configuration

One config for the backend. Files run **sequentially** (`fileParallelism: false`) because every API test file truncates the same tables (DEC-043); tests inside a file are sequential by default in Vitest. The few unit test files lose almost nothing by also running sequentially, so there is no separate unit project (simplest working setup).

```ts
// backend/vitest.config.ts (proposed)
import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;

export default defineConfig({
  test: {
    environment: 'node',
    env: testEnv,                       // applied to every worker before modules load
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/globalSetup.ts'],   // guard + prisma migrate deploy, once per run
    setupFiles: ['tests/helpers/setupDb.ts'],        // truncate before each test, disconnect after
    fileParallelism: false,             // API files share one DB (DEC-043)
    testTimeout: 15_000,                // concurrency tests with 20 transactions
    hookTimeout: 30_000,                // migrate deploy in global setup
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
```

```ts
// backend/tests/helpers/globalSetup.ts (proposed)
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export default function setup() {
  const env = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;
  const dbName = new URL(env.DATABASE_URL).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run tests against database "${dbName}"`);
  }
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, ...env } });
}
```

### 2.3 Truncate between tests

```ts
// backend/tests/helpers/setupDb.ts (proposed)
import { beforeEach, afterAll } from 'vitest';
import { prisma } from '../../src/db/prisma';

export async function resetDb() {
  // Fixed statement, no user input (DEC-032). RESTART IDENTITY is harmless with uuid keys
  // and keeps the helper correct if a sequence is ever added.
  await prisma.$executeRaw`TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE`;
}

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());
```

Truncating **before** each test (not after) means a failed test leaves its data in place for inspection with `psql` until the next test starts.

### 2.4 Factories and builders

Each test creates exactly the data it needs. Helpers live in `backend/tests/helpers/` (names proposed).

| Helper | Does | Notes |
|---|---|---|
| `dbNow()` | `SELECT now()` through Prisma | Same clock the services use (DEC-056) |
| `createUser(overrides?)` | `prisma.user.create` with a unique email (`user-<n>@example.test`), name, role `USER`, and `TEST_PASSWORD_HASH` | The hash of `TEST_PASSWORD` (a test-only constant) is computed once per file with bcrypt cost 4, so 20 users cost one hash |
| `createAdmin(overrides?)` | `createUser({ role: 'ADMIN' })` | API tests never depend on the seed script |
| `tokenFor(user)` | `jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '24h' })` | Same signing rules as the app (DEC-009) |
| `expiredTokenFor(user)`, `tokenSignedWith(secret, user)`, `noneAlgToken(user)` | Invalid-token variants | For the SEC-07 cases |
| `authHeader(user)` | `{ Authorization: 'Bearer ' + tokenFor(user) }` | Used with `.set(...)` |
| `buildEventInput(overrides?)` | A valid `POST /api/events` body: unique `code` (`EVT-<n>`), category `CONCERT`, `ticketPriceCents: 50000`, `capacity: 10`, `startsAt` = DB now + 1 h as ISO string | For tests of create and update through the API |
| `createEvent(overrides?)` | `prisma.event.create` with the same defaults and `seatsAvailable = capacity` | Fast path for tests that are not about creation |
| `createPastEvent(overrides?)` | `createEvent({ startsAt: DB now − 60 s, ... })` | The API forbids creating past events (BR-06), so they are inserted directly |
| `moveEventToPast(eventId)` | `prisma.event.update({ data: { startsAt: DB now − 1 s } })` | For "booked, then the event started" cases |
| `bookViaApi(user, eventId, tickets)` | `POST /api/events/:id/book` | Keeps the inventory invariant true; used by My Bookings, cancel and delete tests |
| `expectInventoryInvariant(eventId)` | Asserts `0 ≤ seatsAvailable ≤ capacity` and, for non-deleted events, `seatsAvailable = capacity − SUM(CONFIRMED tickets)` | Defined in [INVENTORY-AND-CONCURRENCY.md §9](../03-backend/INVENTORY-AND-CONCURRENCY.md#9-concurrency-and-integrity-situations) |

Counters for unique emails and codes are per file and reset with the data, so values are readable in failures (`EVT-1`, `EVT-2`).

Login and register themselves are tested through the API with real bcrypt (cost 4). Every other test mints tokens with `tokenFor`, which keeps 20-user concurrency tests fast.

### 2.5 Time handling

There is no clock mocking in backend tests (the services use the DB clock, DEC-056).

| Need | Technique |
|---|---|
| Upcoming event | `startsAt` = DB now + 1 hour |
| Started or past event | Insert with `createPastEvent` (DB now − 60 s) |
| Booked, then started | Book through the API, then `moveEventToPast`, then cancel → 409 `EVENT_STARTED` |
| Exact `startsAt = now()` boundary | Not tested by timing. Covered by the operators (`gt` for allowed, `<=` for started) and code review ([INVENTORY-AND-CONCURRENCY.md §8](../03-backend/INVENTORY-AND-CONCURRENCY.md#8-time-source)) |
| Search date ranges | Fixed offsets from DB now (+1 day, +2 days, +10 days) so inclusive `from` / `to` bounds are tested without wall-clock dates |

Frontend pure functions take `now` as a parameter; components accept an optional `now` prop or use `vi.setSystemTime`. Vitest runs the frontend with `TZ=Asia/Kolkata` and Playwright with `timezoneId: 'Asia/Kolkata'`, `locale: 'en-IN'`, so date formatting is deterministic ([FRONTEND-ARCHITECTURE.md §9](../04-frontend/FRONTEND-ARCHITECTURE.md#9-frontend-testing-hooks)).

### 2.6 Frontend Vitest configuration

```ts
// frontend/vitest.config.ts (proposed; may be merged into vite.config.ts)
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

process.env.TZ = 'Asia/Kolkata'; // inherited by the worker processes

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    unstubGlobals: true,   // undo vi.stubGlobal('fetch', ...) after each test
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
```

Frontend files run in parallel (no shared state). Details of the component-test helpers are in section 5.

### 2.7 Optional root runner

If a root `package.json` is created at scaffold time (see [DEPLOYMENT-GUIDE.md Open points](../06-delivery/DEPLOYMENT-GUIDE.md#open-points)), a root `vitest.config.ts` with `test.projects: ['backend', 'frontend']` lets one `npx vitest run` execute both suites with their own configs. Without it, each app is run from its own folder. Both work; nothing else depends on the choice.

---

## 3. TDD procedure (Red-Green-Refactor)

The git side (commit types, message format, the two empty lines before the trailer) is in [DEVELOPMENT-WORKFLOW.md §2](../06-delivery/DEVELOPMENT-WORKFLOW.md#2-red-green-refactor-as-it-appears-in-git). This section is the testing side.

### 3.1 Backend features (strict, DEC-042)

| Step | Action | Done when | Commit |
|---|---|---|---|
| 0 | Pick the next behaviour: one row of [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md). Postgres running, working tree clean | The behaviour can be stated as one sentence with an expected status and DB effect | none |
| 1. Red | Write one test (or one table-driven test for the same behaviour with different inputs) in the endpoint's test file. Arrange with factories, act with Supertest, assert `status`, `error.code` and the DB state | The test exists | none yet |
| 2. Check the red | Run only that file (`npx vitest run tests/bookings.test.ts`). Read the failure | It fails **on the behaviour assertion** (for example `expected 409, received 201`), not on an import error, typo, missing helper or DB connection error | `test(<scope>): <behaviour>` |
| 3. Green | Write the smallest change in schema / controller / service that passes | The new test passes | none yet |
| 4. Check the green | Run the whole backend suite, `npm run lint`, `npm run typecheck` | All green, no lint or type errors | `feat(<scope>): ...` or `fix(<scope>): ...` |
| 5. Refactor | Only if there is duplication, an unclear name or a long function. Structure changes only | Whole suite still green; no test edited (unless the refactor is of test code, stated in the message) | `refactor(<scope>): ...` (skipped when there is nothing to improve) |

If the "red" test passes immediately, the behaviour already exists: the test is still committed (as `test:` for an existing behaviour, saying so in the body) and no green commit follows. A test that never failed proves less, so the author temporarily breaks the production line it covers to see it fail, then restores it.

### 3.2 Frontend logic components (tests first, DEC-042)

Scope: `getBookState` + `BookButton`, `canCancel` + `BookingCard` Cancel visibility, and `BookingDialog` (stepper clamp, live total, 409 messages, success state). Other components get tests written alongside or after the code; purely presentational markup may be committed as `feat:` / `style:` without a preceding `test:` commit ([DEVELOPMENT-WORKFLOW.md §1](../06-delivery/DEVELOPMENT-WORKFLOW.md#1-daily-loop)).

| Step | Action |
|---|---|
| 1. Red | Write the test for the pure function first (a table of inputs → expected state), then the component test that uses role and label queries. Run with `npx vitest run src/features/events/bookState.test.ts`; confirm the failure is the assertion, not a missing module (create an empty exported stub first if needed so the failure is meaningful). Commit `test(ui): ...` |
| 2. Green | Implement the function, then the component. Run the whole frontend suite, lint and type-check. Commit `feat(ui): ...` |
| 3. Refactor | Extract shared pieces (for example the Book-button label map) with tests green. Commit `refactor(ui): ...` |

### 3.3 Worked example: cancelling a booking restores seats (BR-05, REQ-14)

The booking example ("rejects booking more tickets than available") is already walked through in [DEVELOPMENT-WORKFLOW.md §2.2](../06-delivery/DEVELOPMENT-WORKFLOW.md#22-worked-example-rejects-booking-more-tickets-than-available). This second example shows a cycle whose red step fails on a DB side effect rather than a status code.

Starting point: `POST /api/bookings/:id/cancel` already exists from earlier cycles and sets `status = CANCELLED`, but does not yet restore seats.

**Red.** Test added to `backend/tests/bookings.cancel.test.ts`:

```ts
it('restores the booked tickets to seatsAvailable when the owner cancels', async () => {
  const user = await createUser();
  const event = await createEvent({ capacity: 5 });
  const booking = await bookViaApi(user, event.id, 2);          // seats 5 -> 3

  const res = await request(app)
    .post(`/api/bookings/${booking.id}/cancel`)
    .set(authHeader(user));

  expect(res.status).toBe(200);
  expect(res.body.status).toBe('CANCELLED');
  expect(res.body.cancelledAt).not.toBeNull();

  const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
  expect(after.seatsAvailable).toBe(5);
  await expectInventoryInvariant(event.id);
});
```

Run: `npx vitest run tests/bookings.cancel.test.ts`. Expected failure: `expected 3 to be 5` on `seatsAvailable`. The status assertions already pass, which confirms the test reaches the right code path. Commit: `test(bookings): restore seats when a booking is cancelled`.

**Green.** In `bookings.service.ts`, after the conditional status update succeeds, add `tx.event.update({ where: { id: booking.eventId }, data: { seatsAvailable: { increment: booking.tickets } } })` inside the same transaction ([INVENTORY-AND-CONCURRENCY.md §5.3](../03-backend/INVENTORY-AND-CONCURRENCY.md#53-prisma-sketch)). Run the whole backend suite, lint, type-check. Commit: `feat(bookings): restore seats when cancelling a booking`.

**Refactor.** The `event: { select: { id, code, name, venue, startsAt, deletedAt } }` include is now duplicated in booking, cancellation and My Bookings. Extract it into one `bookingEventSelect` constant in the bookings module. Suite green. Commit: `refactor(bookings): share booking event select`.

The next cycle then adds the double-cancel case (409 `ALREADY_CANCELLED`, seats restored only once), which is a new red.

---

## 4. Concurrency testing

The situations and their exact assertions are in [INVENTORY-AND-CONCURRENCY.md §9](../03-backend/INVENTORY-AND-CONCURRENCY.md#9-concurrency-and-integrity-situations) and carry `TC-CONC-*` IDs in the matrix. This section fixes the technique.

### 4.1 Technique

```ts
it('lets exactly 5 of 20 parallel single-ticket bookings succeed against 5 seats', async () => {
  for (let round = 0; round < 5; round++) {               // fresh event each round
    const event = await createEvent({ capacity: 5 });
    const users = await Promise.all(Array.from({ length: 20 }, () => createUser()));

    const responses = await Promise.all(
      users.map((u) =>
        request(app).post(`/api/events/${event.id}/book`).set(authHeader(u)).send({ tickets: 1 }),
      ),
    );

    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 409)).toHaveLength(15);
    expect(responses.filter((r) => r.status === 409).every((r) => r.body.error.code === 'INSUFFICIENT_SEATS')).toBe(true);

    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(after.seatsAvailable).toBe(0);
    expect(await prisma.booking.count({ where: { eventId: event.id, status: 'CONFIRMED' } })).toBe(5);
    await expectInventoryInvariant(event.id);
  }
});
```

Rules:

1. **One app instance, many requests.** `request(app)` calls all target the same in-process Express app. Each call opens its own ephemeral server and HTTP connection, and Node runs their handlers interleaved, so the contention really happens in PostgreSQL (row lock and READ COMMITTED recheck), which is what is being tested.
2. **Assert counts and final state, never order.** Which user wins is not deterministic and is never asserted.
3. **No status outside the expected set.** A 500 in a concurrency test means a deadlock, a CHECK violation from a double restore, or a pool timeout. The test fails on it.
4. **Always finish with the DB invariant**: `0 ≤ seatsAvailable ≤ capacity` for every event and, for non-deleted events only (DEC-063), `seatsAvailable = capacity − SUM(tickets of CONFIRMED bookings)`.
5. **Repeat to catch rare interleavings**: the main races run in a 5-round loop with a fresh event each round.
6. **No sleeps, no artificial delays** in production code or tests.

### 4.2 Prisma connection pool and transaction limits

This resolves Open point 4 of [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md#10-open-points).

| Setting | Value | Why |
|---|---|---|
| `connection_limit` in the test `DATABASE_URL` | `10` | Must be > 1, otherwise transactions run one at a time and no contention happens. 10 lets 10 transactions contend for the same row while the rest queue for a connection |
| Interactive transaction `maxWait` (wait for a connection) | Prisma default (2 s) | Each booking transaction holds its connection for a few milliseconds, so 20 queued transactions clear well inside 2 s on a local machine |
| Interactive transaction `timeout` (run time) | Prisma default (5 s) | Same reasoning |
| Postgres `max_connections` | Docker default (100) | 10 test connections plus a dev server fit easily |

If a concurrency test fails with Prisma `P2024` (pool timeout) or `P2028` (transaction API error), the first step is to read the timing, not to raise limits blindly: a transaction holding its connection for longer than a few milliseconds indicates a bug (for example an awaited call outside the DB inside the transaction). Raising `maxWait` for tests only is acceptable as a documented, last-resort change.

### 4.3 Rollback test

Situation 2 ("failure after the inventory check") is a **service-level** test, because no HTTP request can make the booking insert fail after the decrement. It calls the booking service function directly with a random, non-existent `userId`, so the insert fails on the foreign key, and asserts that `seatsAvailable` is unchanged and no booking exists. This is the only place a test calls a service directly against the DB.

---

## 5. Frontend testing approach

### 5.1 Helpers

```tsx
// frontend/src/test/renderWithProviders.tsx (proposed)
export function renderWithProviders(
  ui: React.ReactElement,
  { route = '/events', auth }: { route?: string; auth?: { token: string; user: User } } = {},
) {
  if (auth) {
    localStorage.setItem('auth.token', auth.token);
    localStorage.setItem('auth.user', JSON.stringify(auth.user));
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider><ToastProvider>{ui}</ToastProvider></AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

// frontend/src/test/fetchStub.ts (proposed)
export function stubFetch(...responses: Array<{ status: number; body?: unknown }>) {
  const fn = vi.fn();
  for (const r of responses) {
    fn.mockResolvedValueOnce(
      new Response(r.body === undefined ? null : JSON.stringify(r.body), {
        status: r.status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
  vi.stubGlobal('fetch', fn);   // DEC-061: no MSW
  return fn;                    // assert on URL, method, Authorization header and body
}
```

- A **new `QueryClient` per test**, retries off, so no cache leaks between tests and failures surface immediately.
- `fetch` is stubbed with `vi.stubGlobal`; `unstubGlobals: true` in the config restores it after each test. Error responses use the real envelope `{ error: { code, message, details? } }`.
- `localStorage.clear()` runs in `afterEach` (setup file).

### 5.2 Setup file

```ts
// frontend/src/test/setup.ts (proposed)
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom may lack <dialog> methods (DEC-061). Minimal polyfill: open/close and the close event only.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});
```

The polyfill does not make the rest of the page inert and does not trap focus, so component tests assert only what the app code controls (initial focus target, Escape handling, busy blocking close, and the explicit `focus()` on the trigger or its fallback after `dialog.close()`, DEC-063; TC-UI-NFR-02). Real modality is checked in E2E.

### 5.3 Query rules

- Query by role and accessible name first (`getByRole('button', { name: 'Sold out' })`), then by label (`getByLabelText('Tickets')`), then by text. `data-testid` only where no role or label exists, with a comment ([FRONTEND-ARCHITECTURE.md §9](../04-frontend/FRONTEND-ARCHITECTURE.md#9-frontend-testing-hooks)). A test that cannot find an element by role or label usually reveals an accessibility defect.
- Interact with `userEvent` (`await user.click(...)`, `await user.type(...)`), not `fireEvent`.
- Scope to one card with `within(getByRole('article', { name: '<event name>' }))`.
- Await async UI with `findBy*`; never `setTimeout`.

---

## 6. E2E approach

### 6.1 Flows (DEC-045)

| File | Flow | Key assertions |
|---|---|---|
| `e2e/book-and-cancel.spec.ts` | Register a new user → see events → open booking dialog → book 2 tickets → success state → My Bookings shows the booking → cancel → status Cancelled | Seat count on the card drops by 2 after booking and returns after cancel; total shown equals the server's `totalPriceCents` formatted in INR |
| `e2e/admin-event-lifecycle.spec.ts` | Log in as the seeded admin → create an event → add seats → delete it (confirm) | Row appears with its capacity; capacity and seats increase after add-seats; row disappears after delete; the event is gone from `/events` |
| `e2e/sold-out.spec.ts` | Log in as a user → find the sold-out fixture event | Its Book button is disabled with the visible label "Sold out" |

Each flow also runs `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()` on every screen it visits and with each dialog open, and expects zero violations. Flow 1 additionally checks that focus moves into the booking dialog and returns to the Book button on close (real `<dialog>` behaviour that jsdom cannot prove).

### 6.2 Database and servers

E2E uses the **test database** (DEC-060), never the dev DB.

```mermaid
sequenceDiagram
    participant PW as Playwright
    participant GS as globalSetup
    participant BE as backend (NODE_ENV=test, .env.test)
    participant DB as event_booking_test
    PW->>GS: run once before all specs
    GS->>BE: npm --prefix ../backend run db:e2e-reset (DEC-063)
    BE->>DB: prisma migrate deploy
    BE->>DB: TRUNCATE bookings, events, users RESTART IDENTITY CASCADE
    BE->>DB: seed: admin from ADMIN_EMAIL/ADMIN_PASSWORD + demo events
    BE->>DB: fixture: sold-out event (capacity 2) + fixture user + CONFIRMED booking of 2 tickets
    PW->>BE: webServer: API on :4000 with .env.test
    PW->>PW: webServer: Vite dev server on :5173 (proxy /api -> :4000)
    PW->>PW: run 3 specs, workers: 1
```

- The sold-out fixture is created with a real `CONFIRMED` booking that consumes all seats, so the inventory invariant holds even in E2E data. It is not created through the UI to keep flow 3 short and deterministic.
- The reset lives in a backend script because only the backend has Prisma; the frontend never imports backend code (DEC-011).
- The API's server holds no state, so it does not matter whether Playwright starts the web servers before or after global setup.
- `webServer.reuseExistingServer: false` for both servers. If dev servers are already running on 4000 / 5173, Playwright fails fast with "port already used" instead of silently running E2E against the **dev** API and dev DB. Stop dev servers before `npm run e2e`.
- E2E and backend API tests share the test DB, so they are never run at the same time.
- Rate limiting is off because the API runs with `NODE_ENV=test`.

```ts
// frontend/playwright.config.ts (proposed)
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'reports/playwright.json' }]],
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm --prefix ../backend run start:e2e', url: 'http://localhost:4000/api/health', reuseExistingServer: false },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: false },
  ],
});
```

Each spec registers or creates its own uniquely named data (for example an email with a timestamp suffix, an event code `E2E-<timestamp>`), so the three specs do not depend on each other's order.

---

## 7. Test data and seed policy

| Context | Data source | Rule |
|---|---|---|
| Backend unit tests | Literals in the test | No DB |
| Backend API and concurrency tests | Factories (section 2.4) after truncation | Never rely on `prisma/seed.ts` or on data from another test |
| Frontend tests | Object builders in `src/test/` producing API-shaped `event`, `booking`, `user`, `page` objects | Shapes match [API-SPECIFICATION.md §4](../03-backend/API-SPECIFICATION.md#4-shared-resource-shapes); money in paise |
| E2E | Seed (admin + demo events) + sold-out fixture, created by global setup in the test DB | Reset on every run |
| Manual dev use | `npx prisma db seed` into the dev DB | Idempotent on admin email and event code ([DEPLOYMENT-GUIDE.md §5](../06-delivery/DEPLOYMENT-GUIDE.md#5-seed-data)) |

Rules for all test data:

- Emails use the reserved `.test` domain (`user-1@example.test`); no real people, names or addresses.
- Passwords and JWT secrets in tests are test-only constants or come from `backend/.env.test`; they are never real credentials and are never printed in test output.
- Event data uses neutral invented names and venues.
- Past events exist only as direct Prisma inserts, because the API rejects them.

---

## 8. Coverage policy

| App | Measured | Guide | Excluded and why |
|---|---|---|---|
| backend | `src/**/*.ts` with the v8 provider | ≥ 90% lines on `src/modules/**/*.service.ts` and `src/middleware/**` (DEC-044) | `src/server.ts` (only calls `listen`; exercised by running the app), `prisma/seed.ts` (exercised by E2E global setup, not by Vitest), the generated Prisma client, type-only files, test files |
| frontend | `src/**/*.{ts,tsx}` | No numeric target; every logic module named in DEC-042 has tests | `src/main.tsx` (bootstrapping), `src/test/**` |

- The 90% figure is a **guide, not a gate** (DEC-044): no `thresholds` are configured that fail the run. The release checklist ([QUALITY-CHECKLIST.md](./QUALITY-CHECKLIST.md)) requires anyone looking at a figure below 90% to read the uncovered lines and either add a meaningful test or accept the gap with a reason.
- **Why not 100%.** Some branches can only be reached by faults that tests cannot cause cleanly: the generic 500 path for an unexpected error type, a lost DB connection inside a transaction, a process crash. Forcing them through mocks would test the mock, not the system, and would couple tests to implementation details. Coverage measures what was executed, not what was checked; assertions on status, error code and DB state matter more than the percentage.
- Lines covered only by a test with no meaningful assertion do not count as tested in review.

---

## 9. Test report generation (DEL-03)

`docs/TEST-REPORT.md` is **generated from real runs, never written or edited by hand** (DEC-044). No number in it may be typed manually.

```mermaid
flowchart LR
    A["backend: vitest run --coverage<br/>reporters: default, json, junit"] --> D
    B["frontend: vitest run --coverage<br/>reporters: default, json, junit"] --> D
    C["frontend: playwright test<br/>reporters: list, json"] --> D
    D["node scripts/generate-test-report.mjs"] --> E["docs/TEST-REPORT.md"]
```

| Input | Written by | Path (git-ignored) |
|---|---|---|
| Vitest JSON results | `--reporter=json --outputFile.json=reports/vitest.json` | `backend/reports/vitest.json`, `frontend/reports/vitest.json` |
| Vitest JUnit XML | `--reporter=junit --outputFile.junit=reports/junit.xml` | `backend/reports/junit.xml`, `frontend/reports/junit.xml` (for CI tools; the script does not need them) |
| Coverage summary | `json-summary` coverage reporter | `backend/coverage/coverage-summary.json`, `frontend/coverage/coverage-summary.json` |
| Playwright JSON | `json` reporter in the config | `frontend/reports/playwright.json` |

`scripts/generate-test-report.mjs` (DEC-062) reads those files and writes:

1. Generation timestamp, commit hash (`git rev-parse --short HEAD`), whether the working tree was clean, Node version.
2. Per suite: passed, failed, skipped, duration.
3. Test names grouped by file, with status. Test titles start with their `TC-` ID where one exists, so the report links back to [TEST-CASE-MATRIX.md](./TEST-CASE-MATRIX.md).
4. Coverage table (lines, branches, functions, statements) per app, plus the backend services + middleware subtotal compared with the 90% guide.
5. A failure section listing every failed test with its message, if any.

The script fails (non-zero exit, no report written) if any input file is missing, so a partial run cannot produce a report that looks complete. The report is committed as `docs(test-report): regenerate from test run at <short-sha>` ([DEPLOYMENT-GUIDE.md §7.1](../06-delivery/DEPLOYMENT-GUIDE.md#71-generating-docstest-reportmd-del-03)).

---

## 10. Entry and exit criteria per phase

| Phase | Entry criteria | Exit criteria |
|---|---|---|
| Scaffold and test harness | Docs approved; `git init` done (DEC-049) | `docker compose up -d` healthy; `backend/.env.test` present; one trivial API test (`GET /api/health` → 200) runs green against the test DB; truncate helper and DB-name guard proven (a run with a non-`_test` URL is refused); frontend Vitest runs one test |
| Backend behaviours (auth, events, search, booking, cancellation, admin) | Harness green; matrix rows for the area exist | Every `TC-API-*` row for the area implemented through Red-Green(-Refactor) commits; suite green; lint and type-check clean |
| Concurrency and integrity | Booking, cancel, delete and add-seats behaviours green | All `TC-CONC-*` rows green over their repeat loops; no 500 in any concurrency run; invariant helper passes after each |
| Frontend | API complete for the screens being built | Tests-first components (DEC-042) committed red then green; every screen's loading, empty, error and success states covered by component tests; frontend suite green |
| E2E | Backend and frontend suites green; seed script works | 3 flows green on a fresh reset, 3 consecutive runs without a failure; zero axe violations |
| Release | All above | Full run of all suites green on a clean working tree; `docs/TEST-REPORT.md` regenerated from that run and committed; coverage reviewed against the guide; no `.only` / `.skip` left; [QUALITY-CHECKLIST.md](./QUALITY-CHECKLIST.md) release Definition of Done met |

---

## 11. Flaky-test policy

A flaky test is treated as a bug, either in the test or in the product (a flaky concurrency test may be a real race).

1. **No automatic retries.** Vitest runs with no `retry`; Playwright with `retries: 0`. A test that passes only on retry hides the problem.
2. **Reproduce.** Run the test in a loop: `npx vitest run tests/<file> -t "<name>"` repeatedly, or temporarily raise its repeat loop. For E2E, `npx playwright test <spec> --repeat-each=10`.
3. **Classify the cause.** Shared data between tests (missing truncation, non-unique codes), time (a date computed from the app clock instead of DB now, a timezone), ordering assumptions in a parallel test, or a real race in the product.
4. **Fix the cause.** Never by adding a sleep, never by widening an assertion to accept a wrong result (for example allowing a 500 in a concurrency test).
5. **If it cannot be fixed in the same session**, mark it `it.todo('<name>: flaky, see <reason>')` in its own commit whose message names the cause found so far, and record it in the AI-usage journal. A `.skip` or `.todo` caused by flakiness blocks the release until resolved.
6. **Release check**: `grep -rnE "\.(only|skip)\(" backend/tests frontend/src frontend/e2e` returns nothing.

---

## 12. How to run everything

Postgres must be running: `docker compose up -d` (repository root). Script names are proposed in [DEPLOYMENT-GUIDE.md §4](../06-delivery/DEPLOYMENT-GUIDE.md#4-local-setup-step-by-step).

| What | Command | Run from |
|---|---|---|
| All backend tests (unit, API, concurrency) | `npm test` | `backend/` |
| One backend file during a red step | `npx vitest run tests/bookings.test.ts` | `backend/` |
| One backend test by name | `npx vitest run tests/bookings.test.ts -t "rejects booking more tickets"` | `backend/` |
| Backend watch mode | `npx vitest tests/bookings.test.ts` | `backend/` |
| Backend coverage | `npm run test:coverage` | `backend/` |
| All frontend tests | `npm test` | `frontend/` |
| Frontend coverage | `npm run test:coverage` | `frontend/` |
| Install the E2E browser (once) | `npx playwright install chromium` | `frontend/` |
| E2E (stop dev servers first) | `npm run e2e` | `frontend/` |
| One E2E spec, headed | `npx playwright test e2e/sold-out.spec.ts --headed` | `frontend/` |
| Lint and types | `npm run lint` and `npm run typecheck` | each app |
| Full run + report | backend `npm run test:coverage -- --reporter=default --reporter=json --reporter=junit --outputFile.json=reports/vitest.json --outputFile.junit=reports/junit.xml`; same for frontend; then `npm run e2e`; then `node scripts/generate-test-report.mjs` | `backend/`, `frontend/`, root |

A proposed root script `npm run test:report` chains the full run in that order (backend, frontend, E2E, generator), stopping at the first failure.

---

## Open points

1. **`backend/.env.test.example`.** Resolved by DEC-063 (committed with a `.gitignore` exception).
2. **DEPLOYMENT-GUIDE alignment.** Resolved: [DEPLOYMENT-GUIDE.md](../06-delivery/DEPLOYMENT-GUIDE.md) now uses `backend/.env.test` with its own `DATABASE_URL` and `VITE_API_URL` (DEC-060).
3. **Backend scripts for E2E.** Resolved by DEC-063: `db:e2e-reset` (migrate deploy, truncate, seed, sold-out fixture against `.env.test`) and `start:e2e` (start the API with `.env.test`). The fixture file name (for example `backend/prisma/e2e-fixtures.ts`) is chosen at scaffold time.
4. **Pool size.** `connection_limit=10` and the Prisma default transaction limits are proposed from reasoning, not measurement. Confirm on the first green run of the 20-vs-5 test; adjust only with a recorded reason.
5. **Vitest `parseEnv`.** `node:util` `parseEnv` is used to load `.env.test` without a `dotenv` dependency (Node 24). If the backend's own `src/config/env.ts` loads env files differently (for example `--env-file`), the test config should use the same mechanism.
6. **Lighthouse and bundle-size checks** are manual targets in [QUALITY-CHECKLIST.md](./QUALITY-CHECKLIST.md), not automated tests. Confirm that is sufficient.
7. **Test seams.** Resolved by DEC-063 (`createApp({ rateLimit })`; `vi.spyOn` on the Prisma call for the health-failure test).
