# Architecture Decision Records

The most significant architectural decisions for the Event Ticket Booking System, in standard ADR form.
Every ADR condenses one or more approved entries of [../discovery/DECISION-LOG.md](../discovery/DECISION-LOG.md); the Decision Log remains the formal register. Requirement IDs refer to [../discovery/REQUIREMENTS-REGISTER.md](../discovery/REQUIREMENTS-REGISTER.md).

Architecture overview: [SYSTEM-ARCHITECTURE.md](./SYSTEM-ARCHITECTURE.md). Data model: [DATABASE-DESIGN.md](./DATABASE-DESIGN.md).

| ADR | Title | Status | Decision IDs |
|---|---|---|---|
| [ADR-001](#adr-001-express-over-nestjs) | Express over NestJS | Accepted | DEC-007 |
| [ADR-002](#adr-002-postgresql-16-with-prisma) | PostgreSQL 16 with Prisma | Accepted | DEC-008, DEC-052 |
| [ADR-003](#adr-003-conditional-atomic-updates-for-inventory) | Conditional atomic updates for inventory | Accepted | DEC-008, DEC-017, DEC-018, DEC-055, DEC-056 |
| [ADR-004](#adr-004-soft-delete-events-and-cancel-their-bookings) | Soft delete events and cancel their bookings | Accepted | DEC-014, DEC-057 |
| [ADR-005](#adr-005-money-as-integer-paise) | Money as integer paise | Accepted | DEC-015, DEC-055 |
| [ADR-006](#adr-006-bearer-jwt-stored-in-localstorage) | Bearer JWT stored in localStorage | Accepted | DEC-009, DEC-032 |
| [ADR-007](#adr-007-database-user-lookup-on-every-authenticated-request) | Database user lookup on every authenticated request | Accepted | DEC-029 |
| [ADR-008](#adr-008-capacity-and-seatsavailable-with-a-check-constraint) | `capacity` and `seatsAvailable` with a CHECK constraint | Accepted | DEC-012 |
| [ADR-009](#adr-009-put-cannot-change-seats) | PUT cannot change seats | Accepted | DEC-013 |
| [ADR-010](#adr-010-tanstack-query-and-no-global-state-library) | TanStack Query and no global state library | Accepted | DEC-010 |
| [ADR-011](#adr-011-no-repository-layer) | No repository layer | Accepted | DEC-046 |
| [ADR-012](#adr-012-api-tests-against-a-real-postgresql-database) | API tests against a real PostgreSQL database | Accepted | DEC-011, DEC-043 |
| [ADR-013](#adr-013-css-only-motion) | CSS-only motion | Accepted | DEC-037 |
| [ADR-014](#adr-014-booking-dialog-instead-of-an-event-details-page) | Booking dialog instead of an event details page | Accepted | DEC-003, DEC-026 |
| [ADR-015](#adr-015-database-clock-and-lock-ordering) | Database clock and lock ordering | Accepted | DEC-056 |

All records were accepted on 2026-12-11 during discovery. ADR-003, ADR-004 and ADR-005 were amended and ADR-015 added after the open-point resolutions DEC-055 to DEC-057.

---

## ADR-001: Express over NestJS

**Status:** Accepted

**Context.** The PDF allows Node.js/TypeScript with Express or NestJS (REQ-01) and asks for clean code following SOLID (REQ-25). The API has 11 required endpoints plus `GET /api/health`. Reviewers need to see the structure and the TDD steps in our own code.

**Decision.** Use Express 5 with TypeScript, layered by hand as routes → controllers → services → Prisma client. Cross-cutting behaviour is plain middleware (`authenticate`, `requireAdmin`, `validate`, `rateLimit`, `errorHandler`). Express 5's handling of rejected promises in async handlers removes the need for an async wrapper.

**Consequences.**
- Positive: few concepts; every request path is readable top to bottom in `app.ts` and `*.routes.ts`; Supertest drives the exported `app` directly.
- Negative: we write the error handler, validation middleware and module conventions ourselves (see [SYSTEM-ARCHITECTURE.md](./SYSTEM-ARCHITECTURE.md) §3). Discipline about layer boundaries is enforced by review, not by the framework.

**Alternatives considered.**
- NestJS: rejected. Modules, decorators, DI container, pipes and guards are heavy for ~12 endpoints and hide the layering we want to show; more framework knowledge needed to explain the code.

**Related.** DEC-007; REQ-01, REQ-25.

---

## ADR-002: PostgreSQL 16 with Prisma

**Status:** Accepted

**Context.** A real, non-in-memory database is required (REQ-02). Booking and cancellation must be concurrency-safe (REQ-11, BR-02, BR-05). PostgreSQL is not installed locally; Docker is.

**Decision.** PostgreSQL 16 running in Docker Compose (separate dev and test databases), accessed through Prisma (schema, migrations, typed client). Invariants are also enforced in the database: unique `code` and `email`, CHECK constraints, foreign keys with `onDelete: Restrict`.

**Consequences.**
- Positive: real transactions and row-level locking on `UPDATE`; `timestamptz`; CHECK constraints; typed queries and versioned migrations; conditional `updateMany` without raw SQL.
- Negative: Prisma adds a generate step and a sizeable dependency; Docker is required to run the app and the tests (DEC-052).

**Alternatives considered.**
- Drizzle: rejected; viable, but less familiar migration workflow and no decisive benefit here.
- Raw `pg`: rejected; hand-written SQL and mapping, no migrations, more surface for injection mistakes.
- SQLite / MongoDB: rejected; weaker concurrency semantics for the inventory requirement (SQLite) or no relational constraints (MongoDB).

**Related.** DEC-008, DEC-052; REQ-02.

---

## ADR-003: Conditional atomic updates for inventory

**Status:** Accepted

**Context.** Seats must never go negative, a ticket request above the seats available must leave seats unchanged (BR-02), a started event cannot be booked (BR-03), and a booking cannot be cancelled twice or after the event starts (BR-05). Concurrent requests for the last seats must not oversell.

**Decision.** Each inventory change is a single conditional statement inside a Prisma transaction, and the row count decides the outcome:
- Book: `UPDATE events SET seatsAvailable = seatsAvailable - n WHERE id = :id AND deletedAt IS NULL AND startsAt > now AND seatsAvailable >= n`; 1 row → insert the booking with the frozen price; 0 rows → diagnose 404 / 409 `EVENT_STARTED` / 409 `INSUFFICIENT_SEATS` and roll back.
- Cancel: first a no-op `UPDATE events SET seatsAvailable = seatsAvailable WHERE id = :eventId` to lock the event row (ADR-015), then `UPDATE bookings SET status = 'CANCELLED', cancelledAt = now WHERE id = :id AND status = 'CONFIRMED' AND event not started`; 1 row → increment `seatsAvailable` by `tickets`; 0 rows → 409 `ALREADY_CANCELLED` or `EVENT_STARTED`.
- Add seats: `UPDATE events SET capacity = capacity + s, seatsAvailable = seatsAvailable + s WHERE id = :id AND deletedAt IS NULL AND startsAt > now AND capacity <= 100000 - s`; 0 rows → 404 / 409 `EVENT_STARTED` / 400 `VALIDATION_ERROR` when total capacity would exceed 100,000 (DEC-055).

`now` is the database time read once per transaction (`SELECT now()`), passed into the Prisma filters (ADR-015, DEC-056).
Detail and test plan: [../03-backend/INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md).

**Consequences.**
- Positive: PostgreSQL serialises concurrent `UPDATE`s on the same row and re-evaluates the `WHERE` after the lock, so check and write cannot be separated; no explicit locks, no retries, default isolation level suffices. Concurrency tests (20 parallel single-ticket bookings against 5 seats → exactly 5 succeed) prove it (DEC-043).
- Negative: an extra diagnostic read is needed to turn "0 rows" into a precise error code; the diagnosis can only explain, never authorise, a change. Each transaction also runs one extra `SELECT now()` statement, and cancellation one extra no-op event update (ADR-015).

**Alternatives considered.**
- Read-then-write in application code: rejected; races and oversells under concurrency.
- `SELECT ... FOR UPDATE` pessimistic locking: rejected; correct but needs raw SQL in Prisma and more code for the same guarantee.
- Optimistic version column with retries: rejected; retry loops add complexity with no benefit over a conditional decrement.
- `SERIALIZABLE` isolation: rejected; requires retry handling for serialisation failures.

**Related.** DEC-008, DEC-017, DEC-018, DEC-019, DEC-055, DEC-056; ADR-015; REQ-11, REQ-12, REQ-14, BR-02, BR-03, BR-05.

---

## ADR-004: Soft delete events and cancel their bookings

**Status:** Accepted

**Context.** `DELETE /api/events/:id` is required (REQ-10), but booking records must be stored (BR-04) and users must still see their bookings.

**Decision.** Deleting sets `deletedAt = now` on the event. If the event is upcoming, the same transaction sets all its `CONFIRMED` bookings to `CANCELLED` with `cancelledAt`; seats are not restored. If the event has already started, its bookings are left unchanged as history (DEC-057). Deleted events are excluded from list, search, booking, update and add-seats (404). Deleting an already deleted event returns 404; started events can be deleted. Codes of soft-deleted events stay reserved: reusing one → 409 `EVENT_CODE_TAKEN` (DEC-057). Bookings keep showing the event, with `event.isDeleted: true`. Response: 204.

**Consequences.**
- Positive: booking history and totals survive; statuses stay truthful (bookings of an event that already happened are not rewritten as cancelled); foreign keys can use `onDelete: Restrict`; the plain unique index on `code` suffices, no partial index or migration SQL is needed.
- Negative: every event query must filter `deletedAt IS NULL`; a missed filter is a bug class, covered by tests on each endpoint. A deleted event's code can never be reused (see [DATABASE-DESIGN.md](./DATABASE-DESIGN.md)). The delete transaction must branch on `startsAt` versus the DB time and lock the event row before booking rows (ADR-015).

**Alternatives considered.**
- Block delete with 409 when bookings exist: rejected; makes the required endpoint unusable for any event that sold a ticket.
- Hard delete with cascade: rejected; destroys booking records required by BR-04.

**Related.** DEC-014, DEC-057; ADR-015; REQ-10, REQ-13, BR-01, BR-04.

---

## ADR-005: Money as integer paise

**Status:** Accepted

**Context.** Total price = ticket price at booking time × tickets (BR-04). Binary floating point cannot represent most decimal amounts exactly.

**Decision.** All amounts are integers in paise, single currency INR. `ticketPriceCents` and `unitPriceCents` are Postgres `INTEGER`; `totalPriceCents` is `BIGINT` (Prisma `BigInt`) because 100,000 tickets × 10,000,000 paise = 10¹² exceeds `INTEGER`, and it is serialised as a JSON number (DEC-055). The booking stores `unitPriceCents` and `totalPriceCents` at creation, so later price edits do not affect it. The frontend formats with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`.

**Consequences.**
- Positive: exact arithmetic; plain JSON numbers (10¹² is below 2⁵³, so `Number()` conversion is exact); simple TypeScript types on the client; price-change-after-booking test is trivial; every allowed input is correct without changing the approved price or ticket limits.
- Negative: API consumers must divide by 100 for display; the `Cents` suffix is a naming compromise for paise. Prisma returns `bigint` for `totalPriceCents`, which `JSON.stringify` cannot serialise, so the booking response mapper must convert it with `Number()` (covered by an API test at the maximum total).

**Alternatives considered.**
- `NUMERIC(10,2)` with Prisma `Decimal`: rejected; Decimal objects serialise as strings and complicate JSON, TypeScript and tests for no benefit with a single currency.
- Floats: rejected; inexact.

**Related.** DEC-015, DEC-055; BR-04, REQ-15.

---

## ADR-006: Bearer JWT stored in localStorage

**Status:** Accepted

**Context.** The PDF requires token-based authentication, e.g. JWT (REQ-05). The SPA and API share an origin in development via the Vite proxy.

**Decision.** HS256 JWT signed with `JWT_SECRET` (≥ 32 characters, startup fails otherwise), payload `{ sub }`, 24h expiry, no refresh token. Sent as `Authorization: Bearer <token>`. The SPA stores token and user in `localStorage`; any 401 logs out.

**Consequences.**
- Positive: the most direct reading of the requirement; no CSRF handling, cookie flags or credentialed CORS; trivial to use in Supertest.
- Negative: a token is readable by injected script if an XSS bug existed. Mitigations: React escaping, no `dangerouslySetInnerHTML`, helmet headers, short-ish expiry. Users sign in again after 24h. Tokens cannot be revoked before expiry, but ADR-007 makes deleted users fail immediately.

**Alternatives considered.**
- httpOnly cookie with CSRF protection: rejected; more moving parts (CSRF tokens, SameSite, CORS credentials) than the assessment warrants.
- Refresh tokens: rejected; extra endpoint and storage not required.

**Related.** DEC-009, DEC-032; REQ-04, REQ-05. Detail: [../03-backend/AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md).

---

## ADR-007: Database user lookup on every authenticated request

**Status:** Accepted

**Context.** Role claims inside a token can go stale (role change, deleted account) for up to 24h.

**Decision.** The token carries only `sub`. `authenticate` verifies the token, then loads the user by primary key on every request; a missing user → 401 `UNAUTHENTICATED`. `requireAdmin` uses the role from the database row.

**Consequences.**
- Positive: role changes and deletions take effect immediately; the token holds no authorisation data to tamper with or leak.
- Negative: one indexed primary-key query per authenticated request, negligible at this scale. The SPA's stored `user` may show a stale role until next login; the server remains authoritative.

**Alternatives considered.**
- Trust a `role` claim in the token: rejected; stale for up to 24h and makes demotion ineffective.
- In-memory user cache: rejected; invalidation complexity for no measurable gain.

**Related.** DEC-029, DEC-026; REQ-05.

---

## ADR-008: `capacity` and `seatsAvailable` with a CHECK constraint

**Status:** Accepted

**Context.** The PDF requires "seats available" and an add-seats operation (REQ-12, REQ-15). The UI benefits from "x of y left", and the database should reject impossible inventory states even if application code is wrong.

**Decision.** Event stores both `capacity` (1..100,000 at create) and `seatsAvailable` (= `capacity` at create), with DB CHECK `0 <= seatsAvailable <= capacity`. Add-seats increments both in one atomic statement. Seats change only through booking, cancellation and add-seats.

**Consequences.**
- Positive: the invariant is enforced by PostgreSQL, not only by code; overselling or over-restoring fails loudly; UI can show sold proportion.
- Negative: one extra column that must only be changed by atomic statements.

**Alternatives considered.**
- `seatsAvailable` only: rejected; no upper bound to check against and no "of y" display.
- Derive availability from `capacity − SUM(confirmed tickets)`: rejected; aggregate per read and a harder concurrency story.

**Related.** DEC-012, DEC-022; REQ-11, REQ-12, REQ-15, BR-02.

---

## ADR-009: PUT cannot change seats

**Status:** Accepted

**Context.** `PUT /api/events/:id` updates event details (REQ-09). Allowing seat edits there would create a second path that could contradict sold inventory.

**Decision.** The PUT body schema is strict and contains only `code, name, venue, category, startsAt, ticketPriceCents, description?, imageUrl?`. Sending `capacity` or `seatsAvailable` returns 400 `VALIDATION_ERROR`. Started events cannot be updated (409 `EVENT_STARTED`); a changed `startsAt` must be in the future; duplicate code → 409 `EVENT_CODE_TAKEN`.

**Consequences.**
- Positive: every seat change has exactly one tested path; no reconciliation logic.
- Negative: an admin cannot reduce capacity. Accepted: not required by the PDF.

**Alternatives considered.**
- Allow `capacity` changes not below the booked count: rejected; needs a booked-count computation inside the update and more edge cases for no stated requirement.
- Silently ignore seat fields: rejected; strict schemas reject unknown fields everywhere (DEC-032), and silent ignore hides client bugs.

**Related.** DEC-013, DEC-020, DEC-032; REQ-09, BR-01.

---

## ADR-010: TanStack Query and no global state library

**Status:** Accepted

**Context.** After a booking or cancellation, both the events list (seats) and My Bookings must refresh. Every screen needs loading, empty, error and success states (DEC-036).

**Decision.** TanStack Query owns all server state. Query keys: `['events', filters]`, `['bookings','me']`. Book and cancel invalidate both; admin mutations invalidate `['events']`. The only client-global state is `AuthContext` (token + user). No Redux, Zustand or similar.

**Consequences.**
- Positive: loading/error states, caching and invalidation with little code; no hand-written synchronisation between pages.
- Negative: one more dependency and its concepts (keys, invalidation) to learn and test.

**Alternatives considered.**
- `fetch` + `useEffect`: rejected; repeated loading/error/refetch code and stale lists after mutations.
- Redux / Zustand: rejected; server state does not belong in a client store, and there is too little client state to justify one.

**Related.** DEC-010, DEC-041; REQ-18, REQ-20, REQ-21. Detail: [../04-frontend/FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md).

---

## ADR-011: No repository layer

**Status:** Accepted

**Context.** SOLID is required (REQ-25). A common pattern adds repository interfaces between services and the ORM.

**Decision.** Services call the shared Prisma client directly; layering is routes → controllers → services → Prisma.

**Consequences.**
- Positive: fewer files; transactions and conditional updates are visible in the service that owns the rule; no pass-through methods.
- Negative: services are coupled to Prisma. Accepted because Prisma Client is already a typed data-access abstraction, the correctness of inventory logic depends on PostgreSQL behaviour that a fake repository cannot reproduce, and tests run against a real database (ADR-012). Swapping ORMs is not a goal.

**Alternatives considered.**
- Repository interfaces with Prisma implementations: rejected; doubles data-access code and invites mocking the very behaviour (locks, constraints) we must verify.

**Related.** DEC-046, DEC-007; REQ-25. See [SYSTEM-ARCHITECTURE.md](./SYSTEM-ARCHITECTURE.md) §3.6.

---

## ADR-012: API tests against a real PostgreSQL database

**Status:** Accepted

**Context.** TDD with meaningful coverage is mandatory (REQ-24). The riskiest behaviour (atomic decrements, rollbacks, unique and CHECK constraints, concurrency) lives in the database.

**Decision.** Backend API tests use Vitest + Supertest against a separate PostgreSQL test database (Docker Compose). API test files run sequentially; tables are truncated between tests. Concurrency tests fire parallel requests (20 single-ticket bookings against 5 seats → exactly 5 succeed, `seatsAvailable = 0`, 5 booking rows). Coverage target ≥ 90% lines on services and middleware as a guide; the test report is generated from real runs (DEC-044).

**Consequences.**
- Positive: tests prove the real transaction and constraint behaviour; no mock drift; refactors of services do not break tests.
- Negative: slower than mocked unit tests; Docker must be running; sequential execution.

**Alternatives considered.**
- Mocked Prisma: rejected; cannot prove atomicity or constraint behaviour.
- SQLite or in-memory database for tests: rejected; different locking and constraint semantics from production.
- Testcontainers per run: rejected; Docker Compose test DB is simpler and already required.

**Related.** DEC-011, DEC-042, DEC-043, DEC-044; REQ-24, DEL-03. Detail: [../05-quality/TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md).

---

## ADR-013: CSS-only motion

**Status:** Accepted

**Context.** The UI should feel polished (REQ-23) without decorative animation, extra dependencies or accessibility regressions.

**Decision.** Motion uses CSS transitions following transitions.dev patterns and motion tokens: dialog open/close, toasts, skeleton reveal, error shake, booking success check. All motion honours `prefers-reduced-motion`. No GSAP, no React Bits.

**Consequences.**
- Positive: zero animation dependencies; motion is cheap (transform/opacity) and easy to disable.
- Negative: no elaborate hero or scroll-driven animation.

**Alternatives considered.**
- GSAP: rejected; a runtime dependency for effects the design does not need.
- React Bits components: rejected; copy-in components with a licence (MIT + Commons Clause) and visual style that do not fit "Box Office Editorial" (DEC-033).

**Related.** DEC-037, DEC-033; REQ-23.

---

## ADR-014: Booking dialog instead of an event details page

**Status:** Accepted

**Context.** The PDF requires a "Book" button on each event that lets the user choose a ticket count (REQ-20), but lists no `GET /api/events/:id` endpoint.

**Decision.** Event cards on `/events` open a native `<dialog>` with a ticket stepper (max = `seatsAvailable`), a live total and a success state. No `/events/:id` page and no `GET /api/events/:id` endpoint; the dialog uses the event already in the list cache.

**Consequences.**
- Positive: fewer screens; no extra endpoint, tests or authorisation rules; booking happens in context.
- Negative: little room for long descriptions; the dialog shows list data that may be slightly stale, so the server's conditional update is the authority and a 409 is shown in the dialog.

**Alternatives considered.**
- Dedicated `/events/:id` page with a new endpoint: rejected; extra API surface beyond the PDF for no required behaviour.

**Related.** DEC-003, DEC-026, DEC-036, DEC-039; REQ-18, REQ-20.

---

## ADR-015: Database clock and lock ordering

**Status:** Accepted

**Context.** "Started" must be judged by one trusted clock (DEC-017, DEC-018), but Prisma `updateMany` filters cannot call SQL `now()`; passing `new Date()` would use the API server clock. Separately, cancellation updated the booking row before the event row while event delete updated the event row before booking rows, so the two could deadlock when run concurrently on the same event.

**Decision.**
- Every service transaction reads the database time once with a parameterless `tx.$queryRaw\`SELECT now()\`` and passes that value into every Prisma filter (`startsAt: { gt: now }`) and timestamp write (`cancelledAt`, `deletedAt`) in the transaction. In Postgres `now()` is constant within a transaction. Non-transactional reads (list, search) read it the same way.
- Every transaction locks the event row before any booking row. Book, add-seats and delete already update the event first. Cancellation first runs a no-op update on its event row (`seatsAvailable = seatsAvailable`), then the conditional booking update, then the seat increment.

**Consequences.**
- Positive: one clock for all business rules, so API/DB clock skew cannot move the cutoff; the fixed SQL has no user input (no injection surface); a single global lock order removes the cancel/delete deadlock.
- Negative: one extra statement per transaction, and one extra no-op update per cancellation. Tests that need "just started" events must create them relative to the DB time, not the test runner's clock.

**Alternatives considered.**
- API server clock (`new Date()`): rejected; clock skew between processes could let a booking or cancellation slip past `startsAt`.
- Raw `$executeRaw` conditional statements using SQL `now()`: rejected; moves the core inventory statements out of typed Prisma calls for a benefit the single `SELECT now()` already gives.
- Retry on deadlock (`40P01`): rejected; ordering locks avoids the deadlock instead of recovering from it.

**Related.** DEC-017, DEC-018, DEC-056; ADR-003, ADR-004; BR-03, BR-05. Detail: [../03-backend/INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md).

---

## Open points

None. The former open points (the `totalPriceCents` column type for ADR-005 and the source of "now" for ADR-003) are resolved by DEC-055 and DEC-056 respectively.
