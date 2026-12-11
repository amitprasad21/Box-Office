# Implementation Plan

This plan covers how the Event Ticket Booking System will be built. It replaces the three separate documents that were planned (IMPLEMENTATION-PLAN, IMPLEMENTATION-ROADMAP and TASK-BREAKDOWN). It says what is built, in what order, which tests are written first, and how to tell that each task is finished.

> **Stop.** This is a plan only. Implementation starts when the project owner says so, and not before. Until then nobody runs `git init`, installs dependencies, starts Docker, runs migrations or writes application code. See [section 7](#7-stop-implementation-starts-only-when-the-owner-initiates-it).

Sources: the assessment PDF, the [Requirements Register](../discovery/REQUIREMENTS-REGISTER.md) (REQ, BR-01..BR-05, DEL), the [Decision Log](../discovery/DECISION-LOG.md) (DEC-001..DEC-062) and the [Open Questions](../discovery/OPEN-QUESTIONS.md) (OQ-01..OQ-03).

Related documents:

| Topic | Document |
|---|---|
| Endpoints, shapes, error codes | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) |
| BR-06 onward and the workflows | [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) |
| Transactions, locks, concurrency tests | [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) |
| JWT, hashing, rate limiting, SEC-xx | [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md) |
| Layers, middleware order, `AppError` | [SYSTEM-ARCHITECTURE.md](../02-architecture/SYSTEM-ARCHITECTURE.md) |
| Schema, CHECKs, indexes, seed | [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md) |
| Frontend structure, `api.ts`, AuthContext, query keys | [FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md) |
| Screens, states, copy | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) |
| Tokens and components | [DESIGN-SYSTEM.md](../04-frontend/DESIGN-SYSTEM.md) |
| Motion M1..M14 | [ANIMATION-AND-INTERACTION-GUIDELINES.md](../04-frontend/ANIMATION-AND-INTERACTION-GUIDELINES.md) |
| Breakpoints, WCAG 2.2 AA checks | [RESPONSIVE-AND-ACCESSIBILITY.md](../04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md) |
| Acceptance criteria (AC-&lt;AREA&gt;-nn) | [ACCEPTANCE-CRITERIA.md](../01-product/ACCEPTANCE-CRITERIA.md) |
| Test strategy and test cases (TC-&lt;LAYER&gt;-&lt;AREA&gt;-nn) | [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| TDD loop, commits, trailer, `prompts/` | [DEVELOPMENT-WORKFLOW.md](./DEVELOPMENT-WORKFLOW.md) |
| Docker, env files, running tests | [DEPLOYMENT-GUIDE.md](./DEPLOYMENT-GUIDE.md) |
| Final gate | [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md) |

**How references are written.** The acceptance criteria and test case documents are being written in parallel with this one. Tasks therefore cite them **by area**, with a wildcard (for example `AC-BOOK-*`, `TC-API-BOOK-*`, `TC-CONC-BOOK-*`), and name the behaviour in words. Exact numbers are filled in when each task starts. Areas are AUTH, EVT, SRCH, BOOK, MYB, CAN, ADM, UI and NFR. Layers are API, UNIT, UI, E2E and CONC.

---

## 1. Approach and principles

### 1.1 Order of work

1. **Tests first.** Each behaviour starts with one failing test. Commit it as `test:`, then make it pass with the smallest change and commit that as `feat:` or `fix:`. Refactor only while the tests are green, and commit that as `refactor:` (REQ-24, DEC-042). The loop is described in [DEVELOPMENT-WORKFLOW.md §1–2](./DEVELOPMENT-WORKFLOW.md#1-daily-loop).
2. **Smallest vertical slices.** A slice is one behaviour, end to end through the layers it needs: route → `validate` → controller → service → Prisma. Examples: "register returns 201 with token", "book rejects more tickets than available". A whole endpoint is not built in one go. Happy path first, then validation, then existence, then state conflicts, matching the check order 401 → 403 → 400 → 404 → 409 and the DEC-059 exceptions.
3. **Backend before UI, per feature.** The UI for a feature starts only after the API behaviour it calls exists and is green. The UI then tests against `fetch` stubs that use the real response shapes (DEC-061).
4. **Commit after each green and after each worthwhile refactor.** Never batch several behaviours into one commit. Several small commits an hour is the expected rhythm (REQ-26). Refactor commits are made only when there is something to improve.
5. **Lint and type-check before every green and every refactor commit.** Run `npm run lint` and `npm run typecheck` in the affected app.
6. **Journal as you go.** After each behaviour, add one row to `docs/06-delivery/AI-USAGE-JOURNAL.md` (DEC-062, [DEVELOPMENT-WORKFLOW.md §7.4](./DEVELOPMENT-WORKFLOW.md#74-running-ai-usage-journal)). At the end of each Claude Code session, copy its transcript into `prompts/` ([§9](./DEVELOPMENT-WORKFLOW.md#9-prompts-folder-procedure-del-04-dec-051)).

### 1.2 Ponytail ladder (applied as a principle, not installed)

Before any new file, dependency or abstraction is added, it goes through four questions, in order:

| Step | Question | Example in this plan |
|---|---|---|
| 1 | Does it need to exist at all? | No repository layer (DEC-046). No `/api/auth/me` (DEC-026). No generic `ConfirmDialog` or `Table` primitive. |
| 2 | Can something that already exists be reused? | One `validate` middleware for body, query and params. One `dbNow` helper. One `expectInventoryInvariant` test helper. |
| 3 | Can a platform feature do it? | Native `<dialog>` (DEC-039). The Constraint Validation API instead of a form library (DEC-040). CSS transitions instead of GSAP (DEC-037). Postgres row locks and CHECK constraints. |
| 4 | What is the minimum that works? | Conditional `updateMany` instead of `SELECT … FOR UPDATE` plus a separate update. `fetch` stubs instead of MSW. |

The ladder never cuts data integrity, concurrency safety, security, accessibility or meaningful tests. Those items are explicit tasks below.

### 1.3 Frontend TDD scope

DEC-042 requires tests first for the logic-heavy parts of the frontend:

- the Book button states (`getBookState`, `BookButton`),
- cancel eligibility (`canCancel`),
- the booking dialog,
- plus `lib/api.ts`, `lib/format.ts` and `AuthContext`, which hold logic.

Purely presentational markup and styling may be committed as `feat:` or `style:` without a preceding `test:` commit. The README says so (DEVELOPMENT-WORKFLOW Open point 5).

### 1.4 Standard Definition of Done (applies to every task)

A task is done only when all of these hold. Task-specific DoD items are listed under each task.

1. Every named behaviour has a test. Each test was seen failing for the expected reason before the code that makes it pass was written. This is evidenced by the `test:` commit for backend tasks and for frontend logic tasks.
2. The full suite of the affected app is green: `npm test` in `backend/` or `frontend/`.
3. `npm run lint` and `npm run typecheck` pass.
4. Canonical names are used exactly: endpoints, fields, error codes, query keys and localStorage keys from [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) and [FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md). Nothing is invented.
5. Every commit is a Conventional Commit. Each AI-assisted commit ends with two empty lines followed by exactly `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>`. Commits are made with `git commit --cleanup=verbatim -F <file>` and checked afterwards with `git log -1 --format=%B | cat -A` (DEC-050, DEC-062).
6. Nothing secret is staged: no `.env`, no token, no password (DEC-032).
7. An AI-usage journal row has been added.

### 1.5 Task card format

Each task in [section 3](#3-task-breakdown) uses these fields:

- **Priority:** Must, Should or Could.
- **Depends on:** the tasks that must be done first.
- **Files:** the files or modules it creates or changes, following the brief's repository layout.
- **TDD:** the failing tests to write first (named behaviours), then the minimal implementation, then what to refactor.
- **AC / TC / Req:** the acceptance-criteria area, the test-case area, and the requirement and decision IDs.
- **Commits:** the expected commit sequence.
- **DoD:** task-specific Definition of Done items, on top of [§1.4](#14-standard-definition-of-done-applies-to-every-task).

Non-code tasks (approvals, scaffolding, polish passes, delivery) have **Steps** instead of TDD.

---

## 2. Roadmap

### 2.1 Phases

| Phase | Name | Goal | Exit criterion |
|---|---|---|---|
| P0 | Setup | Approvals, repository, Postgres, backend scaffold, schema with CHECKs, test harness, seed | `GET /api/health` is green against the real test database. The CHECK constraint tests are green. |
| P1 | Auth | Error envelope, validation, register, login, `authenticate`, `requireAdmin`, rate limit, security middleware | The auth API contract is stable (T-P1.11). |
| P2 | Events | Create, list, `includePast`, search, update, add-seats, soft delete | All event endpoints are green, including strict query schemas and the capacity ceiling. |
| P3 | Booking | Atomic booking, failure diagnosis, rollback, BigInt totals, My Bookings, concurrency | The 20-vs-5 concurrency test passes reliably, 5 runs in a row. |
| P4 | Cancellation | Cancel with lock ordering, delete-cancels-bookings, races, backend hardening | The backend is feature-complete and the coverage guide has been reviewed. |
| P5 | Frontend foundation | Scaffold, tokens, fonts, `format.ts`, `api.ts`, AuthContext, guards, layout, UI primitives | `renderWithProviders` works, and the guard and `api.ts` tests are green. |
| P6 | Customer UI | `/login`, `/events` (filters, cards, booking dialog), `/bookings` (cancel) | Every customer screen has its loading, empty, error and success states. |
| P7 | Admin UI | `/admin/events`: table, create/edit, add seats, delete | Every admin action works against the real API. |
| P8 | E2E and polish | Three Playwright flows with axe; Impeccable critique, audit and polish; transitions-polish; NFR checks | The E2E suite is green and the audit findings are fixed or recorded. |
| P9 | Delivery | Test report, screenshots, README with "My AI Usage", `prompts/`, submission | Every box in [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md) is ticked from a real check. |

### 2.2 Dependencies and parallel work

```mermaid
flowchart LR
    subgraph Backend
        P0[P0 Setup] --> P1[P1 Auth]
        P1 --> P2[P2 Events]
        P2 --> P3[P3 Booking]
        P3 --> P4[P4 Cancellation]
    end
    subgraph Frontend
        P5[P5 Frontend foundation]
        P6[P6 Customer UI]
        P7[P7 Admin UI]
    end
    P1 -- "auth contract stable (T-P1.11)" --> P5
    P5 --> P6
    P2 -- "list/search contract" --> P6
    P3 -- "book + bookings/me contract" --> P6
    P4 -- "cancel contract" --> P6
    P5 --> P7
    P2 -- "create/update/add-seats contract" --> P7
    P4 -- "delete cancels bookings" --> P7
    P6 --> P8[P8 E2E and polish]
    P7 --> P8
    P4 --> P8
    P8 --> P9[P9 Delivery]
```

Rules for parallel work. There is one developer and one branch, so "parallel" means work can be interleaved between sessions, not done at the same moment.

| Can run alongside | Condition |
|---|---|
| P5 with P2–P4 | P5 needs only the auth contract (T-P1.11). Design tokens, fonts, `format.ts`, `api.ts`, AuthContext, guards and UI primitives do not depend on event or booking endpoints. |
| P6 `/login` (T-P6.1, T-P6.2) with P2 | `/login` uses only auth endpoints. |
| P6 events screens (T-P6.3–T-P6.8) with P4 | These need the list, search and book contracts (P2 and P3), not cancel. |
| P7 with P6 | Both depend on P5 plus their own backend phases. They touch different feature folders, so they do not conflict. |
| T-P8.1 (Playwright setup) with P6 and P7 | The setup needs only the seed and the dev servers. |
| P9 README skeleton and journal upkeep | Continuous. The final README is written in P9. |

Never in parallel: the P3 and P4 transaction code with anything else that changes `bookings.service.ts`. Also not P9's final `prompts/` export with any AI-assisted work (see [DEVELOPMENT-WORKFLOW.md §9.8](./DEVELOPMENT-WORKFLOW.md#98-the-last-session)).

### 2.3 Critical path

The critical path is T-P0.1 → T-P0.6 → T-P0.7 → T-P1.1 → T-P1.3 → T-P1.7 → T-P2.1 → T-P3.1 → T-P3.3 → T-P3.7 → T-P4.1 → T-P4.5 → T-P6.7 → T-P8.2 → T-P9.7 → T-P9.8. The riskiest technical items are on it: the Prisma transaction behaviour, concurrency and the booking dialog. They are therefore reached early.

---

## 3. Task breakdown

### P0 Setup

#### T-P0.1 Owner approvals and repository initialisation
- **Priority:** Must. **Depends on:** documentation set approved.
- **Owner approvals needed before starting:**
  - The owner approves the documentation set (DEC-049).
  - Receipt date confirmed: 2026-12-11 (DEC-065). The machine clock must show that date or later (DEL-06).
  - The owner confirms how commits are made: either Claude Code creates commits at the developer's instruction with exactly the PDF trailer and no default attribution, or the developer runs every `git commit` personally (DEC-062; [DEVELOPMENT-WORKFLOW.md §2.3](./DEVELOPMENT-WORKFLOW.md#23-making-git-keep-the-two-empty-lines)). Changing Claude Code settings is the owner's action.
- **Files:** `.gitignore` (from DEVELOPMENT-WORKFLOW §6), `.gitattributes` (see [Risk R9](#5-risks-and-mitigations-during-implementation)), `docs/06-delivery/AI-USAGE-JOURNAL.md` (header row only), `prompts/README.md` (index skeleton).
- **Steps:**
  1. Check the date with `date`.
  2. Run `git init -b main` and set `user.name` and `user.email` for this repository only.
  3. Add `.gitignore` and `.gitattributes` before the first `git add`.
  4. First commit: `docs:`, containing the approved `docs/` folder plus `.gitignore`.
  5. Second commit: `chore(prompts):`, containing session 01 transcripts copied byte-for-byte.
  6. Verify the trailer format on both commits.
- **AC / TC / Req:** DEL-06, REQ-26, REQ-27, DEL-04; DEC-049, DEC-050, DEC-051.
- **Commits:** `docs: add approved documentation set` → `chore(prompts): add session 01 transcripts (discovery and docs)`.
- **DoD:**
  - `git rev-list --max-parents=0 HEAD` returns the docs commit.
  - The author date is after the receipt date.
  - The `cat -A` check shows two empty lines before the trailer.

#### T-P0.2 Dependency approval and toolchain check
- **Priority:** Must. **Depends on:** T-P0.1.
- **Owner approval:** **OQ-03.** The owner approves installing the listed npm packages and, later in T-P8.1, the Playwright Chromium browser.
- **Files:** none. The list is recorded in the journal.
- **Steps:**
  1. Check `node -v` (24.x), `npm -v` and `docker --version`.
  2. Present the package list:
     - backend: express 5, prisma, @prisma/client, zod, bcryptjs, jsonwebtoken, helmet, cors, express-rate-limit, pino, pino-http, typescript, tsx, vitest, @vitest/coverage-v8, supertest, eslint, prettier and the needed @types;
     - frontend: react 19, react-dom, react-router, @tanstack/react-query, tailwindcss 4, @tailwindcss/vite, lucide-react, @fontsource-variable/besley, @fontsource-variable/schibsted-grotesk, @fontsource-variable/red-hat-mono (or the static equivalents), vitest, @testing-library/react, @testing-library/user-event, @testing-library/jest-dom, jsdom, @playwright/test, @axe-core/playwright.
  3. Check each name on the npm registry (maintained, expected publisher, no typosquat), as [DEVELOPMENT-WORKFLOW.md §7.3](./DEVELOPMENT-WORKFLOW.md#73-human-review-responsibilities) requires.
- **AC / TC / Req:** REQ-01, REQ-16; DEC-007, DEC-010, DEC-061.
- **Commits:** none.
- **DoD:** The owner's approval is recorded in the journal. No package outside the documented stack is on the list.

#### T-P0.3 Docker Compose with dev and test databases
- **Priority:** Must. **Depends on:** T-P0.2.
- **Files:** `docker-compose.yml` and `docker/postgres/init/01-create-test-db.sql`, both as in [DEPLOYMENT-GUIDE.md §2](./DEPLOYMENT-GUIDE.md#2-docker-compose-postgres-only).
- **Steps:**
  1. Run `docker compose up -d`.
  2. Confirm the health check passes.
  3. Confirm both `event_booking` and `event_booking_test` exist (`psql -l` inside the container).
- **AC / TC / Req:** REQ-02; DEC-008, DEC-043, DEC-052.
- **Commits:** `build(db): add docker compose with dev and test postgres databases`.
- **DoD:** Both databases are reachable on the configured port. No real password is committed (the `${…:-postgres}` defaults are local only).

#### T-P0.4 Backend scaffold and validated configuration
- **Priority:** Must. **Depends on:** T-P0.3.
- **Files:**
  - `backend/package.json` with scripts `dev`, `build`, `start`, `test`, `test:coverage`, `lint`, `typecheck`;
  - `backend/tsconfig.json` (strict);
  - `backend/src/app.ts` (exports `app`, no `listen`);
  - `backend/src/server.ts`;
  - `backend/src/config/env.ts`;
  - `backend/.env.example` and `backend/.env.test.example` (placeholders only);
  - `backend/tests/config.env.test.ts`.
- **TDD:**
  - **Red.** Write unit tests for the `env` parser, which is exported as a pure function `parseEnv(source)`:
    - rejects a `JWT_SECRET` shorter than 32 characters;
    - rejects a missing `DATABASE_URL`;
    - defaults `NODE_ENV` to `development`;
    - derives `bcryptCost` 4 in test and 12 otherwise (DEC-060);
    - derives `rateLimitEnabled` false in test;
    - parses `TRUST_PROXY` (default off);
    - parses `PORT` (default 4000, DEC-060);
    - error messages name the variable and never its value.
  - **Green.** A Zod schema in `env.ts`, frozen export. `server.ts` exits non-zero when parsing fails.
  - **Refactor.** Keep the derived values in one place so the rest of the code reads intent (`env.bcryptCost`), not `NODE_ENV`.
- **AC / TC / Req:** `TC-UNIT-AUTH-*` (configuration rows), `AC-NFR-*` (startup safety); REQ-25; DEC-032, DEC-060; SEC rows for secret length in [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md).
- **Commits:** `build(api): scaffold express typescript backend` → `test(api): require a 32-character JWT secret and valid env` → `feat(api): validate environment at startup` → `refactor(api): derive test-mode settings in env module` (only if needed).
- **DoD:**
  - No file other than `env.ts` reads `process.env`. Grep confirms it.
  - `.env` and `.env.test` are git-ignored. The examples contain placeholders only.

#### T-P0.5 Lint, format and type-check tooling (backend)
- **Priority:** Must. **Depends on:** T-P0.4.
- **Files:** `backend/eslint.config.js`, `.prettierrc` (root, shared with the frontend later), `.prettierignore`, and the backend `lint`, `format` and `typecheck` scripts.
- **Steps:**
  1. Use the ESLint flat config with the TypeScript rules.
  2. Make Prettier the formatter and keep lint rules from conflicting with it.
  3. Run `tsc --noEmit` as `typecheck`.
  4. Run all three on the scaffold.
- **AC / TC / Req:** REQ-25; DEC-048.
- **Commits:** `build(api): add eslint, prettier and typecheck scripts`.
- **DoD:** All three scripts exit 0 on the scaffold.

#### T-P0.6 Prisma schema, init migration and CHECK constraints
- **Priority:** Must. **Depends on:** T-P0.4.
- **Files:**
  - `backend/prisma/schema.prisma`;
  - `backend/prisma/migrations/<ts>_init/migration.sql`;
  - `backend/src/db/prisma.ts` (single client);
  - `backend/tests/db-constraints.test.ts`.
- **Schema (from [DATABASE-DESIGN.md §6](../02-architecture/DATABASE-DESIGN.md#6-proposed-schemaprisma), with these changes required by later decisions):**
  - `Booking.totalPriceCents` is `BigInt` (Postgres `BIGINT`, DEC-055). `unitPriceCents` and `ticketPriceCents` stay `Int`.
  - Booking indexes are `@@index([userId, createdAt])` and `@@index([eventId])` (DEC-062).
  - All `DateTime` fields are `@db.Timestamptz(3)`. The FKs are `onDelete: Restrict`.
- **Steps (with TDD on the constraints):**
  1. Run `prisma migrate dev --create-only --name init`.
  2. Append the CHECK block from [DATABASE-DESIGN.md §6.2](../02-architecture/DATABASE-DESIGN.md#62-check-constraints-sql) to the migration before it is first applied.
  3. **Red.** Write `db-constraints.test.ts` against the test DB:
     - setting `seatsAvailable = capacity + 1` is rejected;
     - setting `seatsAvailable = -1` is rejected;
     - `ticketPriceCents = -1` is rejected;
     - a booking with `tickets = 0` is rejected;
     - a hard delete of an event that has a booking is rejected (FK Restrict);
     - `totalPriceCents` accepts 10¹² (DEC-055);
     - after each rejection the row is re-read and is unchanged.

     This test needs the harness from T-P0.7. Write it red in T-P0.7's first cycle if the harness is not ready yet.
  4. **Green.** Apply the migration.
- **AC / TC / Req:** `TC-CONC-BOOK-*` and `TC-API-BOOK-*` (invariant and constraint rows), `AC-NFR-*` (data integrity); REQ-02, REQ-15, BR-04, BR-10; DEC-012, DEC-014, DEC-015, DEC-055, DEC-062.
- **Commits:** `build(db): add prisma schema and init migration with check constraints` → `test(db): prove check constraints reject invalid seats, price and tickets` → `fix(db): …` (only if a constraint was missing).
- **DoD:**
  - The applied `migration.sql` contains the three named CHECKs. Review it by eye.
  - The constraint tests pass.
  - The migration is never edited after it is pushed.

#### T-P0.7 Backend test harness and helpers
- **Priority:** Must. **Depends on:** T-P0.6.
- **Files:**
  - `backend/vitest.config.ts`: `fileParallelism: false`, `globalSetup`, `setupFiles`, coverage `v8` with `text`, `html` and `json-summary`;
  - `backend/tests/helpers/globalSetup.ts`: loads `backend/.env.test` and runs `prisma migrate deploy` against its `DATABASE_URL` (DEC-060);
  - `backend/tests/helpers/db.ts`: `truncateAll()` using `TRUNCATE TABLE "bookings", "events", "users" RESTART IDENTITY CASCADE` through `$executeRaw` with a fixed literal;
  - `backend/tests/helpers/factories.ts`:
    - `createUser`, using one precomputed cost-4 hash;
    - `createAdmin`;
    - `tokenFor(user)`, which signs `{ sub }` with the test secret;
    - `createUpcomingEvent`, through the API as admin, `startsAt` now + 1 h;
    - `insertStartedEvent`, through Prisma, `startsAt` now − 60 s;
    - `insertDeletedEvent`;
  - `backend/tests/helpers/invariant.ts`: `expectInventoryInvariant` (from [INVENTORY-AND-CONCURRENCY.md §9](../03-backend/INVENTORY-AND-CONCURRENCY.md#9-concurrency-and-integrity-situations)).
- **Connection pool:** `backend/.env.test` gives `DATABASE_URL` a `connection_limit` greater than 1 (proposed 10) so the concurrency tests contend for real. See [Risk R6](#5-risks-and-mitigations-during-implementation).
- **TDD:**
  - **Red.** A smoke test: after `truncateAll`, all three tables report count 0. A guard test: the test setup refuses to run when `DATABASE_URL` does not point at the test database (for example, the database name must end in `_test`). This protects dev data.
  - **Green.** Implement the helpers.
  - **Refactor.** Factories take partial overrides.
- **AC / TC / Req:** `TC-*` infrastructure; REQ-24; DEC-043, DEC-060.
- **Commits:** `build(api): configure vitest with sequential files and test database` → `test(api): guard against running tests outside the test database` → `feat(api): add truncate and factory test helpers`.
- **DoD:** `npm test` runs green twice in a row with nothing left over. The dev database row counts are unchanged after a test run.

#### T-P0.8 Health endpoint (first full red-green slice)
- **Priority:** Must. **Depends on:** T-P0.7.
- **Files:** `backend/src/app.ts` (health router), `backend/tests/health.test.ts`.
- **TDD:**
  - **Red.** Write three tests:
    - `GET /api/health` with no token → 200 `{ "status": "ok" }`;
    - when the database query fails (Prisma `$queryRaw` stubbed to reject) → 503 `{ "status": "unavailable" }` (DEC-058);
    - the endpoint is not rate-limited.
  - **Green.** Run a `$queryRaw\`SELECT 1\`` health check.
  - **Refactor.** None expected.
- **AC / TC / Req:** `TC-API-NFR-*` (health rows), `AC-NFR-*`; DEC-026, DEC-058.
- **Commits:** `test(api): health returns ok when database is reachable` → `feat(api): add health endpoint` → `test(api): health returns 503 unavailable when database fails` → `feat(api): report unavailable on database failure`.
- **DoD:** Both tests are green. `curl localhost:4000/api/health` works under `npm run dev`.

#### T-P0.9 Seed script
- **Priority:** Must. **Depends on:** T-P0.7. It should run after T-P1.3 so it can reuse the password rules and hashing.
- **Files:** `backend/prisma/seed.ts` (registered as the Prisma seed command), `backend/tests/seed.test.ts`.
- **TDD (the seed exports `runSeed(prisma, env)`; tests run it against the truncated test DB):**
  - **Red.** Write these tests:
    - a missing `ADMIN_EMAIL` or `ADMIN_PASSWORD` → throws, naming the variable, and writes nothing;
    - a password outside 8–72 bytes → throws;
    - creates the admin with role `ADMIN`, a lowercased email and a bcrypt hash;
    - a re-run is idempotent: one admin, the same events, seat counts not reset;
    - creates about 8 upcoming demo events across all six categories, with and without image or description, including one free event;
    - creates one sold-out upcoming event whose seats are taken by real `CONFIRMED` admin bookings, so `expectInventoryInvariant` passes;
    - creates one past event inserted through Prisma;
    - never logs the password.
  - **Green.** Upsert the admin by email. Upsert events by `code` with `update: {}`.
  - **Refactor.** Move the demo event data into a constant array. Compute dates relative to the run time.
- **AC / TC / Req:** `TC-UNIT-ADM-*` or `TC-API-ADM-*` (seed rows), `AC-AUTH-*` (admin exists only via seed); REQ-18, REQ-20; DEC-002, DEC-005, DEC-031, DEC-032; BR-16.
- **Commits:** `test(db): seed fails without admin credentials` → `feat(db): seed admin from environment` → `test(db): seed demo, sold-out and past events idempotently` → `feat(db): seed demo events` → `refactor(db): extract demo event fixtures`.
- **DoD:** `npx prisma migrate reset` in dev runs the seed. Admin login works once T-P1.6 is done.

#### T-P0.10 CI workflow (DEC-067)
- **Priority:** Must. **Depends on:** T-P0.5, T-P0.7, and the frontend scaffold (T-P5.1) for the frontend job; the backend job can land first.
- **Files:** `.github/workflows/ci.yml`.
- **Steps:**
  1. Trigger on `push` and `pull_request` to `main`. Use Node 24 with npm cache.
  2. Backend job: a `postgres:16` service container; write `backend/.env.test` from `backend/.env.test.example`, then `npm ci`, lint, type-check, `prisma migrate deploy` and `npm test`.
  3. Frontend job (added once T-P5.1 exists): `npm ci`, lint, type-check, `npm test`.
  4. Both jobs run `npm audit --audit-level=high` (SEC-16). E2E stays local (Playwright browsers are not installed in CI).
  5. Secrets: CI uses throwaway test values for `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the workflow env; no real secrets.
- **AC / TC / Req:** REQ-24, SEC-16; DEC-067.
- **Commits:** `ci: run backend lint and tests on push`, later `ci: add frontend job`.
- **DoD:** the workflow passes on `main`, and the README shows its status badge.

### P1 Auth

#### T-P1.1 Error envelope, unknown routes, malformed and oversized JSON
- **Priority:** Must. **Depends on:** T-P0.8.
- **Files:** `backend/src/errors/AppError.ts`, `backend/src/middleware/errorHandler.ts`, the not-found handler in `app.ts`, `backend/tests/errors.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - an unknown `/api/nope` → 404 `{ error: { code: "NOT_FOUND", message } }`, not HTML (DEC-058);
    - malformed JSON → 400 `VALIDATION_ERROR` "Request body is not valid JSON.";
    - a body over 100 kB → 400 `VALIDATION_ERROR` (DEC-058; map `entity.too.large`);
    - an unknown thrown error → 500 `INTERNAL_ERROR` "Something went wrong." with no stack in the body;
    - an `AppError` maps its code to its status;
    - Prisma `P2002` on `code` → 409 `EVENT_CODE_TAKEN`;
    - Prisma `P2002` on `email` → 409 `EMAIL_TAKEN`;
    - `P2002` on another target → 500.

    The Prisma mappings are unit tests of `errorHandler` with a constructed `PrismaClientKnownRequestError`.
  - **Green.** Implement `AppError`, the status map and `errorHandler` as in [SYSTEM-ARCHITECTURE.md §3.3](../02-architecture/SYSTEM-ARCHITECTURE.md#33-errors-apperror-and-the-error-handler). Set `express.json({ limit: '100kb' })`.
  - **Refactor.** Add small factories (`notFound`, `forbidden`, `conflict`, `validation`) so services read clearly.
- **AC / TC / Req:** `TC-API-NFR-*` (envelope rows), `AC-NFR-*`; DEC-023, DEC-032, DEC-058.
- **Commits:** one `test:`/`feat:` pair per behaviour group, for example `test(api): unknown routes return not-found envelope` → `feat(api): add error handler and not-found envelope`; then malformed JSON, body limit, 500 and P2002 each as their own pair; then `refactor(api): add AppError factory helpers`.
- **DoD:** Every error response in the suite matches the envelope schema. A shared test assertion helper `expectError(res, status, code)` exists.

#### T-P1.2 `validate` middleware and shared schemas
- **Priority:** Must. **Depends on:** T-P1.1.
- **Files:**
  - `backend/src/middleware/validate.ts`;
  - `backend/src/modules/shared/schemas.ts` (or inside each module): the UUID params schema and a trimmed-string helper;
  - `backend/tests/validate.test.ts`, which uses a throwaway Express app inside the test.
- **TDD:**
  - **Red.** Write these tests:
    - an unknown body key → 400, with the field in `details` (strict);
    - an invalid UUID path param → 400 `VALIDATION_ERROR` (BR-28);
    - an unknown query param → 400 (DEC-058);
    - validated and transformed values replace `req.body`, `req.query` and `req.params`, for example trimmed strings;
    - `details` is `[{ field, message }]` with dotted paths.
  - **Green.** Implement `validate({ body?, query?, params? })`. In Express 5 `req.query` is a getter: store the parsed query on `res.locals` or `req.validated` if reassignment fails. See [Risk R10](#5-risks-and-mitigations-during-implementation).
  - **Refactor.** Share the Zod issue → details mapper with `errorHandler`.
- **AC / TC / Req:** `TC-API-NFR-*` or `TC-UNIT-*` (validation rows); BR-28; DEC-023, DEC-027, DEC-058.
- **Commits:** `test(api): validate rejects unknown fields and bad uuids` → `feat(api): add zod validate middleware` → `refactor(api): share zod issue mapping`.
- **DoD:** One middleware serves body, query and params. No route validates by hand.

#### T-P1.3 Register: happy path
- **Priority:** Must. **Depends on:** T-P1.2.
- **Files:** `backend/src/modules/auth/{auth.routes,auth.controller,auth.service,auth.schemas}.ts`, `backend/tests/auth.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - `POST /api/auth/register` → 201 `{ token, user: { id, name, email, role: "USER" } }`;
    - no `passwordHash` anywhere in the body;
    - the email is stored trimmed and lowercased;
    - the stored hash verifies with bcrypt;
    - the token verifies with HS256, carries `sub = user.id` and expires 24 h later (DEC-025 auto-login).
  - **Green.** Write the schema, then the service: hash with `env.bcryptCost`, create the user, sign the token. Then a controller returning 201.
  - **Refactor.** Add a `toPublicUser` mapper and a `signToken` helper.
- **AC / TC / Req:** `AC-AUTH-*` (register), `TC-API-AUTH-*`; REQ-03, REQ-05; BR-16, BR-17; DEC-002, DEC-009, DEC-025, DEC-028.
- **Commits:** `test(auth): register returns token and public user` → `feat(auth): register users with hashed passwords` → `refactor(auth): extract public user mapper and token signer`.
- **DoD:** The response shape exactly matches [API-SPECIFICATION.md §5.2](../03-backend/API-SPECIFICATION.md#52-post-apiauthregister).

#### T-P1.4 Register: validation
- **Priority:** Must. **Depends on:** T-P1.3.
- **TDD:**
  - **Red.** Write table-driven tests (one behaviour, many inputs):
    - empty or whitespace-only name, or a name over 100 characters → 400 `details.field = name`;
    - an invalid email, or an email over 254 characters → 400;
    - a password of 7 bytes → 400; 72 ASCII bytes → 201; 73 bytes → 400;
    - a multibyte password that is 72 bytes or less in UTF-8 is accepted, and one that is over 72 bytes is rejected (DEC-058);
    - `role: "ADMIN"` or any unknown key → 400, and no user row is created (BR-16).
  - **Green.** Strict schema with trim. Use `Buffer.byteLength` for the password refinement.
  - **Refactor.** Move the password rule into a shared helper so the seed can reuse it.
- **AC / TC / Req:** `AC-AUTH-*`, `TC-API-AUTH-*`; REQ-03; BR-16, BR-18; DEC-022, DEC-058.
- **Commits:** `test(auth): reject invalid register fields and unknown keys` → `feat(auth): strict register schema` → `test(auth): enforce password byte length` → `feat(auth): validate password as 8-72 utf-8 bytes` → `refactor(auth): share password rule`.
- **DoD:** Every invalid case shows its field in `details`. The users count is unchanged after each invalid request.

#### T-P1.5 Register: duplicate email
- **Priority:** Must. **Depends on:** T-P1.3.
- **TDD:**
  - **Red.** Write these tests:
    - register `a@x.com`, then `A@X.com ` → 409 `EMAIL_TAKEN`;
    - two parallel registers with the same email → exactly one 201 and one 409, and one row (BR-17).
  - **Green.** Rely on the unique index and the P2002 mapping from T-P1.1. No pre-check.
- **AC / TC / Req:** `AC-AUTH-*`, `TC-API-AUTH-*`, `TC-CONC-AUTH-*`; BR-17; DEC-022.
- **Commits:** `test(auth): duplicate email returns 409 EMAIL_TAKEN` → `feat(auth): map unique email violation to EMAIL_TAKEN` (may already pass through T-P1.1; if it does, record the test as characterising existing behaviour in the `test:` message).
- **DoD:** The race test passes 5 times in a row.

#### T-P1.6 Login
- **Priority:** Must. **Depends on:** T-P1.3.
- **TDD:**
  - **Red.** Write these tests:
    - correct credentials → 200 `{ token, user }`;
    - the email is matched case-insensitively;
    - the seeded-style admin login returns `role: "ADMIN"`;
    - an unknown email and a wrong password both give 401 `UNAUTHENTICATED` "Invalid email or password.", and the status and body are deep-equal (BR-19);
    - an unknown email still runs `bcrypt.compare` against a dummy hash (spy on compare, DEC-060);
    - a malformed body or unknown key → 400.
  - **Green.** Write the service. Compute the dummy hash once at module load with `env.bcryptCost`.
  - **Refactor.** Share token issuing with register.
- **AC / TC / Req:** `AC-AUTH-*`, `TC-API-AUTH-*`; REQ-04, REQ-05; BR-19; DEC-009, DEC-022, DEC-060.
- **Commits:** `test(auth): login returns token for valid credentials` → `feat(auth): log users in` → `test(auth): login failures are identical for unknown email and wrong password` → `feat(auth): generic login failure with dummy hash comparison` → `refactor(auth): …` (if needed).
- **DoD:** No code path reveals whether an email exists.

#### T-P1.7 `authenticate` middleware
- **Priority:** Must. **Depends on:** T-P1.6.
- **Files:** `backend/src/middleware/authenticate.ts`, `backend/tests/authenticate.test.ts` (throwaway protected route, later replaced by real routes).
- **TDD:**
  - **Red.** Write these tests:
    - no header → 401;
    - a `Basic` scheme → 401;
    - a bad signature → 401;
    - an expired token → 401 (sign one with a past `exp`);
    - a token signed with `alg: none` → 401;
    - a valid token for a user deleted through Prisma → 401 (BR-27);
    - a valid token → `req.user = { id, name, email, role }` loaded from the DB.
  - **Green.** Use `jwt.verify` with `algorithms: ['HS256']`, then `user.findUnique`.
  - **Refactor.** None expected.
- **AC / TC / Req:** `AC-AUTH-*`, `TC-API-AUTH-*`; REQ-05; BR-27; DEC-009, DEC-029, DEC-032.
- **Commits:** `test(auth): reject missing, invalid and expired tokens` → `feat(auth): authenticate bearer tokens` → `test(auth): reject tokens of deleted users` → `feat(auth): load user per request`.
- **DoD:** The token and Authorization header never appear in logs. This is verified in T-P1.10.

#### T-P1.8 `requireAdmin` middleware
- **Priority:** Must. **Depends on:** T-P1.7.
- **TDD:**
  - **Red.** Write these tests:
    - a USER on an admin-only route → 403 `FORBIDDEN`;
    - an ADMIN passes;
    - an admin demoted in the DB after the token was issued → 403 (current role, BR-27);
    - no token → 401, not 403 (check order).
  - **Green.** Implement `requireAdmin`.
- **AC / TC / Req:** `AC-AUTH-*`, `AC-ADM-01`, `TC-API-AUTH-*`; REQ-06, REQ-09, REQ-10, REQ-12; BR-27; DEC-029.
- **Commits:** `test(auth): admin routes forbid users and demoted admins` → `feat(auth): add requireAdmin middleware`.
- **DoD:** The chain order `authenticate → requireAdmin → validate` is documented in each routes file.

#### T-P1.9 Rate limiting on `/api/auth/*`
- **Priority:** Must. **Depends on:** T-P1.6.
- **Files:** `backend/src/middleware/rateLimit.ts`, and `app.ts` exposing `createApp(options)` so the test can turn the limiter on.
- **TDD:**
  - **Red.** Write these tests:
    - with the limiter enabled, the 11th login within a minute from one IP → 429 `{ error: { code: "RATE_LIMITED" } }`;
    - the limiter does not apply to `/api/events`;
    - in the test env the default app has the limiter disabled (DEC-030);
    - `TRUST_PROXY=1` sets Express `trust proxy` (DEC-060).
  - **Green.** Use `express-rate-limit` with a `handler` that produces the envelope.
- **AC / TC / Req:** `AC-AUTH-*`, `TC-API-AUTH-*`; DEC-030, DEC-060; SEC rate-limit row.
- **Commits:** `test(auth): rate limit auth routes to 10 per minute` → `feat(auth): add auth rate limiter with error envelope`.
- **DoD:** The limiter is mounted only on `/api/auth`.

#### T-P1.10 helmet, CORS allowlist and redacted logging
- **Priority:** Must. **Depends on:** T-P1.1.
- **Files:** `app.ts` (middleware order from [SYSTEM-ARCHITECTURE.md §3.2](../02-architecture/SYSTEM-ARCHITECTURE.md#32-middleware-pipeline)), `backend/src/lib/logger.ts` (or inside `app.ts`), `backend/tests/security.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - responses carry the helmet headers (for example `x-content-type-options: nosniff`) and no `x-powered-by`;
    - a preflight from `FRONTEND_ORIGIN` gets `access-control-allow-origin`, and another origin does not;
    - the logger redaction config replaces `req.headers.authorization` and any `password` or `token` field with `[Redacted]` (unit test using pino's destination stream);
    - logging is silent in the test env;
    - the stack of a 500 is logged but not returned.
  - **Green.** Wire helmet, cors and pino-http with `redact`.
- **AC / TC / Req:** `AC-NFR-*`, `TC-API-NFR-*`; DEC-032, DEC-047; SEC-xx rows in [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md).
- **Commits:** `test(api): security headers and cors allowlist` → `feat(api): add helmet and cors allowlist` → `test(api): logs redact credentials` → `feat(api): add pino-http with redaction`.
- **DoD:** The middleware order matches the architecture diagram exactly.

#### T-P1.11 Auth contract checkpoint and security review
- **Priority:** Must. **Depends on:** T-P1.3 to T-P1.10.
- **Steps:**
  1. Compare every auth response and error against [API-SPECIFICATION.md §5.2–5.3](../03-backend/API-SPECIFICATION.md#52-post-apiauthregister).
  2. Run a fresh Claude Code subagent review of the auth diff only (password hashing, JWT, middleware), without the author's reasoning ([DEVELOPMENT-WORKFLOW.md §7.3](./DEVELOPMENT-WORKFLOW.md#73-human-review-responsibilities)).
  3. Fix any findings test-first.
  4. Declare the auth contract stable. This unblocks P5.
- **AC / TC / Req:** `AC-AUTH-*`; REQ-03, REQ-04, REQ-05.
- **Commits:** `fix(auth): …` pairs only if findings exist. A `docs:` journal entry.
- **DoD:** The review findings and how each was handled are recorded in the journal.

### P2 Events

#### T-P2.1 Create event: happy path and access
- **Priority:** Must. **Depends on:** T-P1.8.
- **Files:** `backend/src/modules/events/{events.routes,events.controller,events.service,events.schemas}.ts`, `backend/src/modules/events/events.serializer.ts` (or a mapper inside the service), `backend/src/db/dbNow.ts`, `backend/tests/events.create.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - an admin POST → 201 event with every field in the canonical shape;
    - `seatsAvailable = capacity` (BR-11);
    - the code `" rock-01 "` is stored as `ROCK-01`;
    - `startsAt` is returned as ISO UTC;
    - no token → 401;
    - a USER → 403;
    - for a USER sending an invalid body, the 403 wins over the 400 (check order).
  - **Green.** Implement the route chain, the schema and `event.create`.
  - **Refactor.** Add an event serializer used by every endpoint (it hides `deletedAt`).
- **AC / TC / Req:** `AC-EVT-01`..`AC-EVT-07`, `TC-API-EVT-*` (create rows); REQ-06, REQ-15; BR-11, BR-20; DEC-012, DEC-020.
- **Commits:** `test(events): admin creates event with seats equal to capacity` → `feat(events): create events` → `refactor(events): add event serializer`.
- **DoD:** The response shape matches [API-SPECIFICATION.md §4.3](../03-backend/API-SPECIFICATION.md#43-event).

#### T-P2.2 Create event: field validation
- **Priority:** Must. **Depends on:** T-P2.1.
- **TDD:**
  - **Red.** Write table-driven tests:
    - code `ab`, `ROCK_01` or over 20 characters → 400;
    - an empty name or venue, or one over 120 characters → 400;
    - category `OPERA` → 400;
    - a description over 2000 characters → 400;
    - `imageUrl: "ftp://x"` or over 2048 characters → 400;
    - price −1, 10.5 or 10,000,001 → 400;
    - price 0 → 201;
    - capacity 0 or 100,001 → 400;
    - a body containing `seatsAvailable` → 400;
    - `startsAt` that is not ISO → 400;
    - each case is checked for its `details.field`, and the event count is unchanged.
  - **Green.** Write the schema rules from BR-20 and BR-21, trimming strings.
  - **Refactor.** Share the detail-field schema between create and update.
- **AC / TC / Req:** `AC-EVT-02`..`AC-EVT-06`, `TC-API-EVT-*`; BR-11, BR-20, BR-21; DEC-004, DEC-015, DEC-016, DEC-058.
- **Commits:** `test(events): reject invalid create fields` → `feat(events): strict create schema` → `refactor(events): share event detail schema`.
- **DoD:** No invalid input reaches the database.

#### T-P2.3 Create event: `startsAt` must be in the future (DB clock)
- **Priority:** Must. **Depends on:** T-P2.1.
- **TDD:**
  - **Red.** Write these tests:
    - `startsAt` = now − 1 min → 400 with `details.field = startsAt`, and no row is created (BR-06);
    - now + 1 h → 201.
  - **Green.** Add `dbNow(client)`, which runs a parameterless `$queryRaw\`SELECT now() AS now\`` (DEC-056). The service compares against it.
  - **Refactor.** `dbNow` accepts either the Prisma client or a transaction client.
- **AC / TC / Req:** `AC-EVT-06`, `AC-EVT-15`, `TC-API-EVT-*`; BR-06; DEC-017, DEC-020, DEC-056.
- **Commits:** `test(events): reject create with past startsAt` → `feat(events): require future startsAt using database time` → `refactor(db): reusable dbNow helper`.
- **DoD:** No `new Date()` is used for any business-time decision. Grep the services to confirm.

#### T-P2.4 Event code uniqueness on create
- **Priority:** Must. **Depends on:** T-P2.1.
- **TDD:**
  - **Red.** Write these tests:
    - creating `ROCK-01`, then `rock-01` → 409 `EVENT_CODE_TAKEN`;
    - the code of a soft-deleted event (inserted through Prisma) → 409 (DEC-057);
    - two parallel creates with the same code → one 201 and one 409.
  - **Green.** Rely on the P2002 mapping.
- **AC / TC / Req:** `AC-EVT-07`, `AC-EVT-16`, `TC-API-EVT-*`, `TC-CONC-EVT-*`; BR-01; DEC-017, DEC-023, DEC-057.
- **Commits:** `test(events): duplicate code returns EVENT_CODE_TAKEN` → `feat(events): map duplicate code to 409` (or a characterisation note if it already passes).
- **DoD:** The race test passes 5 times in a row.

#### T-P2.5 List upcoming events with pagination
- **Priority:** Must. **Depends on:** T-P2.1.
- **Files:** `backend/tests/events.list.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - only upcoming, non-deleted events are listed, and sold-out events are included (BR-14);
    - sorted by `startsAt` ascending;
    - with 13 events the defaults give 12 items and `total: 13`;
    - `page=2` gives 1 item;
    - a page beyond the end gives `items: []` with the correct total;
    - `pageSize=50` is accepted;
    - `pageSize=51`, `page=0`, `page=abc` or an unknown param `sort=x` → 400 (DEC-058);
    - no token → 401.
  - **Green.** `findMany` plus `count` with the same `where`, using `dbNow`.
  - **Refactor.** Add a shared `upcomingWhere(now)` and a pagination schema.
- **AC / TC / Req:** `AC-EVT-*`, `TC-API-EVT-*`; REQ-07; BR-14, BR-26; DEC-021, DEC-024, DEC-058.
- **Commits:** `test(events): list returns upcoming non-deleted events` → `feat(events): list upcoming events` → `test(events): paginate list with strict query` → `feat(events): paginate and validate list query` → `refactor(events): share upcoming filter and paging schema`.
- **DoD:** The response is `{ items, page, pageSize, total }`.

#### T-P2.6 `includePast` (admin only)
- **Priority:** Must. **Depends on:** T-P2.5.
- **TDD:**
  - **Red.** Write these tests:
    - a USER with `includePast=true` → 403;
    - a USER with `includePast=true&pageSize=999` → 403, not 400 (check order 403 before 400);
    - a USER with `includePast=false` → 200 (DEC-058);
    - an ADMIN with `includePast=true` sees past non-deleted events and not deleted ones;
    - `includePast=yes` from an admin → 400.
  - **Green.** Add a small route middleware that checks the raw `req.query.includePast === 'true'` against the role before `validate`.
- **AC / TC / Req:** `AC-EVT-08`..`AC-EVT-10`, `AC-EVT-20`, `AC-EVT-22`, `TC-API-EVT-*`; REQ-07; BR-14; DEC-021, DEC-058.
- **Commits:** `test(events): includePast is admin only` → `feat(events): admin includePast listing`.
- **DoD:** The middleware chain is documented in `events.routes.ts`.

#### T-P2.7 Search: filters
- **Priority:** Must. **Depends on:** T-P2.5.
- **Files:** `backend/tests/events.search.test.ts`.
- **TDD:**
  - **Red.** One behaviour per test:
    - `name=rock` matches "ROCK Night" (partial, case-insensitive);
    - `venue` works the same way;
    - `category` is an exact match;
    - `from` and `to` are inclusive at both ends;
    - `minPriceCents` and `maxPriceCents` are inclusive;
    - filters are AND-combined;
    - past and deleted events are never returned, even when `from` is in the past;
    - no filters behaves like the list;
    - results are paginated and sorted.
  - **Green.** Build the `where` from the present filters only.
  - **Refactor.** Add a `buildSearchWhere(filters, now)` pure function.
- **AC / TC / Req:** `AC-SRCH-*`, `TC-API-SRCH-*`; REQ-08; BR-15, BR-26; DEC-022, DEC-027.
- **Commits:** a `test:`/`feat:` pair per filter, for example `test(events): search by partial name` → `feat(events): search by name`; ends with `refactor(events): extract search where builder`.
- **DoD:** `/api/events/search` is registered before `/api/events/:id` routes.

#### T-P2.8 Search: validation, wildcards and route order
- **Priority:** Must. **Depends on:** T-P2.7.
- **TDD:**
  - **Red.** Write these tests:
    - an unknown param → 400;
    - an invalid category → 400;
    - an invalid ISO date → 400;
    - a negative or non-integer price → 400;
    - `minPriceCents > maxPriceCents` → 400;
    - `from > to` → 400;
    - `pageSize=51` → 400;
    - `name=50%` does not match "500 Club" but does match "50% Off Comedy";
    - `name=a_c` does not match "abc" (DEC-058);
    - `GET /api/events/search` is not parsed as `/:id`.
  - **Green.** Add the cross-field refinements. Escape `%`, `_` and `\` for `contains` if the wildcard test shows Prisma does not escape them ([Risk R2](#5-risks-and-mitigations-during-implementation)).
- **AC / TC / Req:** `AC-SRCH-*`, `TC-API-SRCH-*`; BR-15, BR-26; DEC-027, DEC-058.
- **Commits:** `test(events): reject invalid search queries` → `feat(events): strict search query schema` → `test(events): match percent and underscore literally` → `feat(events): escape like wildcards in search` (or a characterisation note).
- **DoD:** The wildcard behaviour is proven by a test, not assumed.

#### T-P2.9 Update event: happy path and full replacement
- **Priority:** Must. **Depends on:** T-P2.2, T-P2.3.
- **Files:** `backend/tests/events.update.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - an admin PUT with all detail fields → 200 with the updated event;
    - `updatedAt` changes;
    - the code is normalised;
    - keeping the event's own code is not a conflict;
    - an omitted `description` or `imageUrl` is cleared to `null`, and so is an explicit `null` (DEC-058);
    - a body containing `capacity` or `seatsAvailable` → 400, and the event is unchanged (BR-09);
    - USER → 403, no token → 401, malformed UUID → 400.
  - **Green.** Write the update schema (the create detail schema without `capacity`). The service runs in a transaction.
- **AC / TC / Req:** `AC-EVT-11`..`AC-EVT-13`, `TC-API-EVT-*`; REQ-09; BR-09, BR-20, BR-21; DEC-013, DEC-020, DEC-058.
- **Commits:** `test(events): admin updates event details as full replacement` → `feat(events): update event details` → `test(events): update rejects seat fields` → `feat(events): strict update schema`.
- **DoD:** PUT never writes `capacity` or `seatsAvailable`.

#### T-P2.10 Update event: check order and state rules
- **Priority:** Must. **Depends on:** T-P2.9, T-P2.4.
- **TDD:**
  - **Red.** One test per step of the DEC-059 order 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (past `startsAt`) → 409 `EVENT_CODE_TAKEN`:
    - an unknown UUID → 404, and a deleted event → 404;
    - a started event (inserted via Prisma) with an invalid `startsAt` → 409 `EVENT_STARTED`;
    - an upcoming event with `startsAt` = now − 1 h → 400 `startsAt` (BR-08);
    - an upcoming event with another event's code → 409, and the event is unchanged (BR-01);
    - a started event with a duplicate code → 409 `EVENT_STARTED`;
    - in every failure the event row is re-read and is unchanged.
  - **Green.** Inside the transaction:
    1. `now = dbNow(tx)`.
    2. Load the event. Missing or deleted → 404.
    3. `startsAt <= now` → 409.
    4. The new `startsAt <= now` → 400.
    5. `updateMany` where `id`, `deletedAt: null`, `startsAt > now`. On count 0, re-diagnose.
    6. P2002 → 409.
  - **Refactor.** Add a `loadVisibleEventOr404(tx, id)` helper shared with add-seats.
- **AC / TC / Req:** `AC-EVT-14`..`AC-EVT-17`, `TC-API-EVT-*`; BR-01, BR-07, BR-08, BR-13; DEC-020, DEC-059.
- **Commits:** one pair per rule, for example `test(events): update of started event returns EVENT_STARTED` → `feat(events): block updates to started events`; ends with `refactor(events): share visible event loader`.
- **DoD:** The order matches DEC-059 exactly.

#### T-P2.11 Add seats: happy path and validation
- **Priority:** Must. **Depends on:** T-P2.1.
- **Files:** `backend/tests/events.addSeats.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - an event with capacity 10 and 0 seats left (sold out via Prisma) plus `{ seats: 5 }` → 200 with capacity 15 and seats 5 (BR-12);
    - `seats` 0, 100,001, 1.5 or `"5"`, a missing `seats`, or an extra key → 400;
    - USER → 403;
    - malformed UUID → 400.
  - **Green.** In a transaction: `dbNow`, then one conditional `updateMany` that increments both columns.
- **AC / TC / Req:** `AC-ADM-02`..`AC-ADM-05`, `TC-API-ADM-*`; REQ-12; BR-12; DEC-012, DEC-022.
- **Commits:** `test(events): add seats increments capacity and availability` → `feat(events): add seats atomically` → `test(events): reject invalid seats` → `feat(events): validate add-seats body`.
- **DoD:** Both columns change in one SQL statement. Check with the Prisma query log once.

#### T-P2.12 Add seats: existence, started and capacity ceiling
- **Priority:** Must. **Depends on:** T-P2.11.
- **TDD:**
  - **Red.** Write these tests:
    - an unknown or deleted event → 404;
    - a started event → 409 `EVENT_STARTED` (BR-07);
    - capacity 99,999 + 2 → 400 `VALIDATION_ERROR` with field `seats` (DEC-055);
    - capacity 99,999 + 1 → 200 (capacity 100,000);
    - in every failure the event is unchanged.
  - **Green.** Add `capacity: { lte: 100000 - seats }` to the conditional `where`. On count 0, diagnose in the order 404 → 409 `EVENT_STARTED` → 400 ceiling. See [Open point 2](#open-points).
  - **Refactor.** Add a `diagnoseEventWriteFailure` helper.
- **AC / TC / Req:** `AC-ADM-06`, `AC-ADM-15`, `TC-API-ADM-*`; BR-07, BR-12; DEC-020, DEC-055.
- **Commits:** `test(events): add seats to deleted or started event fails` → `feat(events): diagnose add-seats failures` → `test(events): capacity may not exceed 100000` → `feat(events): enforce capacity ceiling` → `refactor(events): …`.
- **DoD:** The ceiling is enforced inside the same atomic statement, so it is race-safe.

#### T-P2.13 Delete event: soft delete and visibility
- **Priority:** Must. **Depends on:** T-P2.5.
- **Files:** `backend/tests/events.delete.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - an admin DELETE → 204 with an empty body, `deletedAt` set, and the row still present;
    - a second DELETE → 404;
    - a deleted event is absent from list, search and `includePast`;
    - PUT and add-seats on it → 404;
    - a started event can be deleted → 204 (BR-07);
    - USER → 403, malformed UUID → 400.
  - **Green.** In a transaction: `dbNow`, then `updateMany` where `id` and `deletedAt: null`. Count 0 → 404. Booking cancellation is added in T-P4.5.
- **AC / TC / Req:** `AC-EVT-18`, `AC-EVT-19`, `AC-EVT-21`, `TC-API-EVT-*`; REQ-10; BR-13; DEC-014, DEC-057.
- **Commits:** `test(events): delete soft-deletes and hides event` → `feat(events): soft delete events`.
- **DoD:** The code never hard-deletes an event. Grep for `event.delete` confirms it.

### P3 Booking

#### T-P3.1 Book tickets: happy path
- **Priority:** Must. **Depends on:** T-P2.1, T-P1.7.
- **Files:** `backend/src/modules/bookings/{bookings.routes,bookings.controller,bookings.service,bookings.schemas}.ts`, the book route in `events.routes.ts` calling the bookings controller, a booking serializer, `backend/tests/bookings.book.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - 3 tickets at 50,000 paise → 201 booking with `unitPriceCents 50000`, `totalPriceCents 150000` as a JSON number, status `CONFIRMED`, `createdAt`, `cancelledAt: null`, and `event: { id, code, name, venue, startsAt, isDeleted: false }`;
    - the event's seats drop by 3;
    - an admin can book (BR-23);
    - the same user booking twice → two rows (BR-24);
    - booking exactly the remaining seats → 201 with 0 left;
    - `expectInventoryInvariant` passes.
  - **Green.** Write `bookTickets` as in [INVENTORY-AND-CONCURRENCY.md §4.2](../03-backend/INVENTORY-AND-CONCURRENCY.md#42-prisma-sketch). `totalPriceCents` is written as `BigInt(unit) * BigInt(tickets)`. The serializer converts it with `Number()` (DEC-055).
  - **Refactor.** Add a booking serializer that maps `deletedAt` to `isDeleted`.
- **AC / TC / Req:** `AC-BOOK-*`, `TC-API-BOOK-*`; REQ-11; BR-04, BR-23, BR-24; DEC-005, DEC-008, DEC-015, DEC-055, DEC-056.
- **Commits:** `test(bookings): book tickets decrements seats and freezes price` → `feat(bookings): book tickets in a transaction` → `refactor(bookings): add booking serializer`.
- **DoD:** No `BigInt` reaches `res.json`, which would throw. A test asserts `typeof body.totalPriceCents === 'number'`.

#### T-P3.2 Book tickets: validation
- **Priority:** Must. **Depends on:** T-P3.1.
- **TDD:**
  - **Red.** Table-driven tests: `tickets` 0, −1, 1.5, `"2"`, missing, `null`, or an extra key → 400 with field `tickets`. A malformed event id → 400. No token → 401. In every case seats are unchanged and there are zero bookings (BR-02).
  - **Green.** Strict schema, integer ≥ 1.
- **AC / TC / Req:** `AC-BOOK-*`, `TC-API-BOOK-*`; BR-02, BR-28; DEC-019.
- **Commits:** `test(bookings): reject invalid ticket counts` → `feat(bookings): validate book request`.
- **DoD:** Seats are re-read and unchanged after every case.

#### T-P3.3 Book tickets: failure diagnosis
- **Priority:** Must. **Depends on:** T-P3.1.
- **TDD:**
  - **Red.** Write these tests:
    - unknown event → 404;
    - deleted event → 404;
    - started event → 409 `EVENT_STARTED` (BR-03);
    - `tickets = seatsAvailable + 1` → 409 `INSUFFICIENT_SEATS`;
    - `tickets` greater than capacity → 409, not 400;
    - an event that is both started and short of seats → `EVENT_STARTED`;
    - in each case seats are unchanged and there are no bookings.
    The worked example in [DEVELOPMENT-WORKFLOW.md §2.2](./DEVELOPMENT-WORKFLOW.md#22-worked-example-rejects-booking-more-tickets-than-available) is one of these cycles.
  - **Green.** `diagnoseBookingFailure` inside the transaction, then throw so the transaction rolls back.
  - **Refactor.** Extract `diagnoseBookingFailure`.
- **AC / TC / Req:** `AC-BOOK-*`, `TC-API-BOOK-*`; BR-02, BR-03; DEC-017, DEC-019.
- **Commits:** `test(bookings): reject booking more tickets than available` → `feat(bookings): return 409 INSUFFICIENT_SEATS when seats run short` → `refactor(bookings): extract booking failure diagnosis`, and the same pattern for started and not found.
- **DoD:** The diagnosis order is 404 → `EVENT_STARTED` → `INSUFFICIENT_SEATS`.

#### T-P3.4 Book tickets: rollback after the decrement
- **Priority:** Must. **Depends on:** T-P3.1.
- **TDD:**
  - **Red.** A service-level test: `bookTickets(randomUUID(), eventId, 2)` with a user that does not exist rejects (FK failure after the decrement). Seats stay at 5 and there are zero bookings.
  - **Green.** This normally already passes, because the transaction is interactive. Commit it as a characterisation test and say so in the message.
- **AC / TC / Req:** `TC-CONC-BOOK-*` (situation 2); BR-02; DEC-008.
- **Commits:** `test(bookings): failed insert rolls back seat decrement`.
- **DoD:** The test is named in the test report.

#### T-P3.5 BigInt totals at the maximum
- **Priority:** Must. **Depends on:** T-P3.1, T-P2.12.
- **TDD:**
  - **Red.** An event with price 10,000,000 and capacity 100,000. Book 100,000 tickets → 201 with `totalPriceCents` equal to `1000000000000` as a number, and the DB value equal to `1000000000000n`.
  - **Green.** Fix the serializer or arithmetic if needed.
- **AC / TC / Req:** `AC-BOOK-*`, `TC-API-BOOK-*`; BR-04; DEC-055.
- **Commits:** `test(bookings): total at maximum price and capacity does not overflow` → `fix(bookings): …` (if needed).
- **DoD:** The test is green. The `tickets` upper bound is tracked in [Open point 1](#open-points).

#### T-P3.6 My Bookings
- **Priority:** Must. **Depends on:** T-P3.1, T-P2.9.
- **Files:** `backend/tests/bookings.me.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - `GET /api/bookings/me` → `{ items }` with the caller's bookings only, never another user's;
    - newest first;
    - both statuses included;
    - unpaginated;
    - a new user gets `items: []`;
    - no token → 401;
    - after an admin PUT changes the price from 50,000 to 75,000, the old booking still shows unit 50,000 and total 100,000 (BR-22);
    - a booking whose event was soft-deleted (via Prisma) is included with `isDeleted: true`.
  - **Green.** `findMany` ordered by `createdAt desc` with the event summary select, using the `(userId, createdAt)` index.
- **AC / TC / Req:** `AC-MYB-*`, `TC-API-MYB-*`; REQ-13; BR-22, BR-25; DEC-015, DEC-021, DEC-027.
- **Commits:** `test(bookings): list my bookings newest first` → `feat(bookings): list current user's bookings` → `test(bookings): price change does not alter existing bookings` (characterisation).
- **DoD:** The response is `{ items }` with no paging fields.

#### T-P3.7 Concurrency: last seats
- **Priority:** Must. **Depends on:** T-P3.3.
- **Files:** `backend/tests/concurrency.booking.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - **A:** capacity 5, 20 distinct users each book 1 ticket in parallel through `Promise.all` → exactly 5 × 201 and 15 × 409 `INSUFFICIENT_SEATS`, with no other status; `seatsAvailable` 0; 5 `CONFIRMED` rows; ticket sum 5.
    - **B:** capacity 5, 10 users × 2 tickets → exactly 2 × 201, 8 × 409, seats 1.
    - Both run in a 5-iteration loop, and each iteration ends with `expectInventoryInvariant` (DEC-045 testing rule).
  - **Green.** This should already pass with the conditional update. If not, fix the transaction.
- **AC / TC / Req:** `AC-BOOK-*`, `AC-NFR-*`, `TC-CONC-BOOK-*`; REQ-11; BR-02; DEC-008, DEC-043.
- **Commits:** `test(bookings): twenty parallel bookings never oversell five seats` (characterisation if green) or a `fix(bookings): …` pair.
- **DoD:**
  - 5 consecutive full-suite runs are green.
  - No 500 appears, which would indicate a pool or timeout problem ([Risk R6](#5-risks-and-mitigations-during-implementation)).

#### T-P3.8 Concurrency: add seats racing bookings
- **Priority:** Should. **Depends on:** T-P3.7, T-P2.11.
- **TDD:**
  - **Red.** Capacity 5. Run 10 × add-seats `{ seats: 1 }` and 10 × book 1 ticket in parallel. Every add-seats returns 200. The number of 201 bookings k satisfies 5 ≤ k ≤ 10, every other booking is 409 `INSUFFICIENT_SEATS`, final capacity is 15, seats = 15 − k, and the invariant helper passes.
  - **Green.** Characterisation test.
- **AC / TC / Req:** `TC-CONC-ADM-*`; BR-10, BR-12; DEC-012.
- **Commits:** `test(events): add seats and bookings interleave safely`.
- **DoD:** Green 5 times in a row.

### P4 Cancellation

#### T-P4.1 Cancel booking: happy path with lock ordering
- **Priority:** Must. **Depends on:** T-P3.1.
- **Files:** `bookings.service.ts` (`cancelBooking`), `backend/tests/bookings.cancel.test.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - the owner cancels → 200 booking with status `CANCELLED` and `cancelledAt` set;
    - the event's seats are restored by `tickets` (BR-05);
    - the invariant holds;
    - My Bookings shows the cancelled booking.
  - **Green.** Write `cancelBooking` as in [INVENTORY-AND-CONCURRENCY.md §5.3](../03-backend/INVENTORY-AND-CONCURRENCY.md#53-prisma-sketch):
    1. Load the booking, then check 404 and 403.
    2. Start the transaction: `dbNow`.
    3. Run a no-op update on the event row first (DEC-056, `seatsAvailable = seatsAvailable` via `increment: 0`).
    4. Run the conditional `updateMany` on the booking.
    5. Increment the event's seats.
    6. Re-read the booking with the event summary.
  - **Refactor.** Reuse the booking serializer.
- **AC / TC / Req:** `AC-CAN-*`, `TC-API-CAN-*`; REQ-14; BR-05; DEC-018, DEC-056.
- **Commits:** `test(bookings): owner cancels booking and seats are restored` → `feat(bookings): cancel bookings with seat restoration` → `refactor(bookings): …` (if needed).
- **DoD:** The Prisma query log shows the event `UPDATE` before the booking `UPDATE`. The relation-filter statement shape is checked ([Risk R1](#5-risks-and-mitigations-during-implementation)).

#### T-P4.2 Cancel booking: check order and ownership
- **Priority:** Must. **Depends on:** T-P4.1.
- **TDD:**
  - **Red.** Tests for the DEC-059 order 401 → 400 → 404 → 403 → 409:
    - no token → 401;
    - `abc` id → 400;
    - unknown UUID → 404;
    - another user → 403;
    - an admin cancelling a user's booking → 403;
    - a non-owner cancelling an already-cancelled booking → 403, because ownership comes before state.
  - **Green.** Ownership check in the service before the transaction.
- **AC / TC / Req:** `AC-CAN-*`, `TC-API-CAN-*`; REQ-14; BR-05, BR-28; DEC-018, DEC-032, DEC-059.
- **Commits:** `test(bookings): only the owner may cancel` → `feat(bookings): enforce booking ownership on cancel`.
- **DoD:** The order matches DEC-059.

#### T-P4.3 Cancel booking: state conflicts
- **Priority:** Must. **Depends on:** T-P4.1.
- **TDD:**
  - **Red.** Write these tests:
    - cancelling twice → the second is 409 `ALREADY_CANCELLED`, seats are restored once, and `cancelledAt` keeps its first value;
    - book, then move `startsAt` to now − 1 s via Prisma, then cancel → 409 `EVENT_STARTED` with seats unchanged (BR-05; cancellation is allowed only while now < startsAt, DEC-018);
    - a booking that is both cancelled and started → `ALREADY_CANCELLED`.
  - **Green.** On count 0, re-read the status and choose the code.
- **AC / TC / Req:** `AC-CAN-*`, `TC-API-CAN-*`; BR-05; DEC-018.
- **Commits:** `test(bookings): second cancel returns ALREADY_CANCELLED` → `feat(bookings): diagnose cancel conflicts` → `test(bookings): cannot cancel after event start` → `feat(bookings): block cancellation of started events`.
- **DoD:** Seats and `cancelledAt` are asserted after each conflict.

#### T-P4.4 Concurrency: parallel cancels
- **Priority:** Must. **Depends on:** T-P4.3.
- **TDD:**
  - **Red.** Capacity 5, book 2. The owner sends 10 parallel cancels → exactly 1 × 200 and 9 × 409 `ALREADY_CANCELLED`, with no 500. Seats end at 5 and the invariant holds.
  - **Green.** Characterisation, or a fix.
- **AC / TC / Req:** `TC-CONC-CAN-*`; BR-05; DEC-018, DEC-056.
- **Commits:** `test(bookings): concurrent cancels restore seats exactly once`.
- **DoD:** Green 5 times in a row.

#### T-P4.5 Delete event cancels confirmed bookings (upcoming only)
- **Priority:** Must. **Depends on:** T-P2.13, T-P4.1.
- **TDD:**
  - **Red.** Write these tests:
    - **Upcoming event:** user A books 2 and 3; user B books 1 and cancels it (T1); DELETE → 204. Both of A's bookings become `CANCELLED` with `cancelledAt` set. B's `cancelledAt` stays T1. `seatsAvailable` is not restored. A's My Bookings shows `isDeleted: true`. A's cancel → 409 `ALREADY_CANCELLED`.
    - **Started event** (DEC-057): bookings were created before the event was moved into the past via Prisma. DELETE → 204, and the bookings stay `CONFIRMED`.
  - **Green.** In the same transaction:
    1. Run the soft-delete `updateMany` first (the event row is locked first).
    2. Read the locked row's `startsAt`.
    3. Only if `startsAt > now`, run `booking.updateMany` where `eventId` and `CONFIRMED` → `CANCELLED`, `cancelledAt = now`.
- **AC / TC / Req:** `AC-EVT-18`, `AC-EVT-19`, `AC-MYB-*`, `TC-API-EVT-*`, `TC-API-CAN-*`; REQ-10; BR-13; DEC-014, DEC-056, DEC-057.
- **Commits:** `test(events): deleting an upcoming event cancels its confirmed bookings` → `feat(events): cancel confirmed bookings on delete` → `test(events): deleting a started event keeps its bookings` → `feat(events): keep bookings when deleting started events`.
- **DoD:** The invariant helper's deleted-event branch is updated for DEC-057: a deleted started event may still have confirmed tickets. Record this as a test-helper `refactor(test):` commit.

#### T-P4.6 Concurrency: delete racing bookings and cancels
- **Priority:** Should. **Depends on:** T-P4.5.
- **TDD:**
  - **Red.** Write these tests:
    - capacity 20; DELETE plus 10 × book in parallel → every book returns 201 or 404, the DELETE returns 204, and afterwards there are zero `CONFIRMED` bookings;
    - a cancel and a DELETE on the same upcoming event in parallel → no 500 (no deadlock), and the final state is consistent.
  - **Green.** Characterisation, or fix the lock order.
- **AC / TC / Req:** `TC-CONC-EVT-*`, `TC-CONC-CAN-*`; BR-13; DEC-056.
- **Commits:** `test(events): delete racing bookings leaves no confirmed bookings` → `test(bookings): cancel racing delete never deadlocks`.
- **DoD:** Green 5 times in a row.

#### T-P4.7 Backend hardening checkpoint
- **Priority:** Must. **Depends on:** T-P4.1 to T-P4.6.
- **Steps:**
  1. Run `npm run test:coverage`. Compare line coverage of `src/modules/*/*.service.ts` and `src/middleware/*` against the ≥ 90% guide (DEC-044). Add tests only for meaningful uncovered branches.
  2. Sweep the conformance of each endpoint, status and error code against [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) and the [BUSINESS-RULES.md §3](../03-backend/BUSINESS-RULES.md#3-rule-to-endpoint-matrix) matrix. Every BR-01..BR-28 has at least one named test.
  3. Have a fresh subagent review the booking, cancel and delete transaction diff.
  4. Confirm the layering: grep shows no `prisma` import in controllers or routes.
- **AC / TC / Req:** all backend `AC-*`; REQ-24, REQ-25; DEC-044, DEC-046.
- **Commits:** `test:`/`fix:` pairs for findings; `refactor:` for clean-ups.
- **DoD:** The checkpoint result is in the journal. The backend is feature-complete.

### P5 Frontend foundation

#### T-P5.1 Frontend scaffold and test setup
- **Priority:** Must. **Depends on:** T-P1.11, T-P0.2.
- **Files:**
  - `frontend/` Vite React TS project (strict): `index.html`, `src/main.tsx`, `src/App.tsx`;
  - `vite.config.ts` with port 5173 and a proxy from `/api` to `http://localhost:4000` (DEC-060);
  - `frontend/.env.example` with `VITE_API_URL=`;
  - `vitest.config.ts`: jsdom, `TZ=Asia/Kolkata`, setup file;
  - `src/test/setup.ts`: jest-dom, plus a `<dialog>` `showModal`/`close` polyfill only if jsdom lacks them (DEC-061, [Risk R4](#5-risks-and-mitigations-during-implementation));
  - `src/test/renderWithProviders.tsx`;
  - ESLint, Prettier and typecheck scripts.
- **TDD:**
  - **Red.** A smoke test: `renderWithProviders(<App />)` at `/login` renders without crashing. A setup test: `HTMLDialogElement.prototype.showModal` exists.
  - **Green.** The scaffold and setup.
- **AC / TC / Req:** `TC-UI-*` infrastructure; REQ-16; DEC-010, DEC-011, DEC-060, DEC-061.
- **Commits:** `build(ui): scaffold vite react typescript app with tailwind` → `build(ui): configure vitest, testing library and lint` → `test(ui): app renders under test providers` → `feat(ui): add renderWithProviders helper`.
- **DoD:** `npm run dev` serves on 5173 and `/api/health` proxies through.

#### T-P5.2 Design tokens, fonts and base styles
- **Priority:** Must. **Depends on:** T-P5.1.
- **Files:** `frontend/src/index.css` (Tailwind v4 `@theme` from [DESIGN-SYSTEM.md §10](../04-frontend/DESIGN-SYSTEM.md#10-tailwind-v4-token-mapping)), Fontsource imports in `main.tsx`.
- **Contents:**
  - motion tokens and transitions.dev variables in `:root` ([§11](../04-frontend/DESIGN-SYSTEM.md#11-motion-tokens-summary));
  - a `prefers-reduced-motion` override that sets the durations to 0 ms;
  - the ticket-stub CSS ([§12.4](../04-frontend/DESIGN-SYSTEM.md#124-css));
  - focus-visible ring tokens.
- **Steps:**
  1. Add the tokens.
  2. Render a temporary token sample page locally (not committed).
  3. Check that the ₹ glyph renders in Red Hat Mono and Schibsted Grotesk. If not, add a font stack fallback for U+20B9 (DEC-061, [Risk R5](#5-risks-and-mitigations-during-implementation)).
  4. Check the vermilion contrast against white ([RESPONSIVE-AND-ACCESSIBILITY.md Open point 2](../04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md#open-points)).
- **AC / TC / Req:** `AC-UI-*` (visual design), `AC-NFR-*` (WCAG); REQ-16, REQ-23; DEC-033, DEC-034, DEC-037, DEC-061.
- **Commits:** `style(ui): add box office editorial design tokens` → `style(ui): self-host fonts and verify rupee glyph`.
- **DoD:** No hard-coded colours or durations outside the tokens. Grep for `#` colour literals in components.

#### T-P5.3 `lib/format.ts`
- **Priority:** Must. **Depends on:** T-P5.1.
- **TDD:**
  - **Red.** Write these tests:
    - `formatPrice(149900)` → `₹1,499.00`, and `formatPrice(0)` → `Free` where the card rule applies (see [SCREEN-SPECIFICATIONS.md §5.2](../04-frontend/SCREEN-SPECIFICATIONS.md#52-event-card-content-rules));
    - a large total such as 10¹² formats correctly;
    - `formatDateTime` includes the time-zone abbreviation in `Asia/Kolkata`;
    - `rupeesToPaise("1499.5")` → 149950, with rounding of float artefacts and rejection of more than 2 decimals;
    - `toDateTimeLocal(iso)` round-trips;
    - `localDayStartIso` and `localDayEndIso` convert local start-of-day and end-of-day to ISO UTC (DEC-061).
  - **Green.** `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` and `Intl.DateTimeFormat`.
  - **Refactor.** Cache the formatter instances.
- **AC / TC / Req:** `TC-UNIT-UI-*` (format rows), `AC-UI-*`; DEC-015, DEC-017, DEC-061.
- **Commits:** `test(ui): format prices in INR from paise` → `feat(ui): add price formatter`, and the same for the dates and conversions.
- **DoD:** No component formats money or dates itself.

#### T-P5.4 `lib/api.ts`
- **Priority:** Must. **Depends on:** T-P5.1.
- **TDD (`fetch` stubbed with `vi.stubGlobal`, DEC-061):**
  - **Red.** Write these tests:
    - the base URL is `${VITE_API_URL ?? ''}/api`;
    - `Authorization: Bearer` is added when `auth.token` exists;
    - a JSON body gets `Content-Type`;
    - 2xx parses JSON;
    - 204 → `undefined`;
    - an envelope error → `ApiError` with status, code, message and details;
    - a non-envelope error (HTML 502) → `ApiError` with code `INTERNAL_ERROR`;
    - a rejected `fetch` → `NetworkError`;
    - a 401 on `/events` calls `onUnauthenticated` and throws;
    - a 401 on `/auth/login` does not call it (DEC-060);
    - `fieldErrors` keeps the first message per field;
    - the query builder omits empty or undefined values and encodes with `URLSearchParams`.
  - **Green.** Implement the contract in [FRONTEND-ARCHITECTURE.md §5](../04-frontend/FRONTEND-ARCHITECTURE.md#5-libapits-contract), including the `User`, `Event`, `Booking` and `Page<T>` types.
  - **Refactor.** Extract the response-parsing function.
- **AC / TC / Req:** `TC-UNIT-UI-*` (api rows), `AC-AUTH-*` (session expiry); DEC-023, DEC-041, DEC-060, DEC-061.
- **Commits:** a pair per behaviour group, for example `test(ui): api client parses error envelope` → `feat(ui): add api client with ApiError`.
- **DoD:** `api.ts` is the only module that calls `fetch`. Grep confirms it.

#### T-P5.5 AuthContext
- **Priority:** Must. **Depends on:** T-P5.4.
- **TDD:**
  - **Red.** Write these tests:
    - hydrates synchronously from `auth.token` and `auth.user`;
    - malformed `auth.user` → both keys removed and logged out;
    - `login(token, user)` writes both keys;
    - `logout('expired')` removes the keys, calls `queryClient.clear()` and navigates to `/login` with `state.reason`;
    - a `storage` event removing `auth.token` logs out;
    - mounting registers `setOnUnauthenticated`;
    - `isAdmin` is derived from the role.
  - **Green.** Implement as in [FRONTEND-ARCHITECTURE.md §4](../04-frontend/FRONTEND-ARCHITECTURE.md#4-authcontext-design).
- **AC / TC / Req:** `AC-AUTH-*`, `TC-UI-AUTH-*`; REQ-05, REQ-17; DEC-009, DEC-041, DEC-061.
- **Commits:** `test(ui): auth context hydrates from storage` → `feat(ui): add AuthProvider`, then a pair for logout and cross-tab.
- **DoD:** No JWT decoding happens on the client.

#### T-P5.6 Routes, guards and app layout
- **Priority:** Must. **Depends on:** T-P5.5.
- **Files:** `src/routes.tsx`, `src/auth/RequireAuth.tsx`, `src/auth/RequireAdmin.tsx`, `src/components/AppLayout.tsx`.
- **TDD:**
  - **Red.** Write these tests:
    - an unauthenticated visit to `/events` → `/login` with `state.from`;
    - an authenticated visit to `/login` → `/events`;
    - `/` → `/events`;
    - an unknown path → `/`;
    - a USER at `/admin/events` → `/events`;
    - the "Manage events" link and "Admin" badge show only for ADMIN;
    - Log out calls `logout`;
    - the skip link is the first focusable element;
    - the active link has `aria-current="page"`;
    - `document.title` is set per route;
    - below 768 px the Menu button toggles `aria-expanded` and Escape returns focus.
  - **Green.** Implement the routes and layout. The product name is "Box Office" (DEC-068).
- **AC / TC / Req:** `AC-UI-*`, `AC-AUTH-*`, `TC-UI-AUTH-*`; REQ-17, REQ-22; DEC-036, DEC-041.
- **Commits:** `test(ui): guards redirect by auth state and role` → `feat(ui): add routes and guards` → `test(ui): navigation varies by role` → `feat(ui): add app layout`.
- **DoD:** Guards are UX only. The API still enforces access.

#### T-P5.7 UI primitives: Button, Input, Select, Badge
- **Priority:** Must. **Depends on:** T-P5.2.
- **Files:** `src/components/ui/{Button,Input,Select,Badge}.tsx` with their tests.
- **TDD:**
  - **Red.** Write these tests:
    - Button `pending` → disabled, `aria-busy`, pending label, and a spinner with `motion-reduce:animate-none` (M14);
    - Input links its label, `aria-invalid` and `aria-describedby` to the hint and error;
    - the Input error reveals with M8;
    - Select links its label;
    - Badge always renders text.
  - **Green.** Follow [DESIGN-SYSTEM.md §13.1–13.3, §13.9](../04-frontend/DESIGN-SYSTEM.md#13-component-specifications), with hover (M12) and press (M13) styles.
- **AC / TC / Req:** `TC-UI-*`, `AC-UI-*`, `AC-NFR-*`; REQ-23; DEC-038.
- **Commits:** a `test:`/`feat:` pair per component.
- **DoD:** Touch targets are at least 44 px. Focus is visible.

#### T-P5.8 Dialog, Toast, Skeleton, EmptyState and ErrorState
- **Priority:** Must. **Depends on:** T-P5.7.
- **TDD:**
  - **Red.** Write these tests:
    - Dialog opens with `showModal()`;
    - `getByRole('dialog', { name })` finds it;
    - initial focus goes to `initialFocusRef`;
    - focus returns to the opener on close;
    - Escape closes unless `busy`;
    - a backdrop click does not close it;
    - Toast `show()` renders in a `role="status"` region, auto-dismisses after 5 s (fake timers), and keeps at most 3;
    - Skeleton is `aria-hidden`;
    - ErrorState is `role="alert"` and "Try again" calls `onRetry`;
    - ErrorState maps `NetworkError`, `INTERNAL_ERROR` and `FORBIDDEN` to the copy in [SCREEN-SPECIFICATIONS.md §3.2](../04-frontend/SCREEN-SPECIFICATIONS.md#32-global-feedback).
  - **Green.** Implement them with the motion classes M1–M6 from [ANIMATION-AND-INTERACTION-GUIDELINES.md §2](../04-frontend/ANIMATION-AND-INTERACTION-GUIDELINES.md#2-motion-inventory).
- **AC / TC / Req:** `TC-UI-*`, `AC-UI-*`; DEC-036, DEC-037, DEC-038, DEC-039.
- **Commits:** a pair per component, plus `style(ui): add modal, toast and skeleton transitions`.
- **DoD:** Under reduced-motion emulation the motion is instant.

#### T-P5.9 Form validation helper
- **Priority:** Must. **Depends on:** T-P5.7, T-P5.4.
- **Files:** `src/lib/forms.ts` (or `src/components/formValidation.ts`).
- **TDD:**
  - **Red.** Write these tests:
    - reading `validity` maps `valueMissing`, `typeMismatch`, `tooShort`, `rangeUnderflow` and `patternMismatch` to per-field copy;
    - the first invalid field receives focus;
    - server `details` are merged under fields;
    - unknown fields go to a form alert reading "Some fields need attention.";
    - editing a field clears its error.
  - **Green.** Implement the helper plus a small `useFormErrors` hook.
- **AC / TC / Req:** `TC-UI-*`, `AC-UI-*`; DEC-040.
- **Commits:** `test(ui): map constraint validation to field errors` → `feat(ui): add form validation helper`.
- **DoD:** No form library is added.

### P6 Customer UI

#### T-P6.1 `/login`: login mode
- **Priority:** Must. **Depends on:** T-P5.6, T-P5.9.
- **Files:** `src/features/auth/{LoginPage,AuthForm}.tsx` with tests.
- **TDD:**
  - **Red.** Write these tests:
    - a successful login calls `login()` and navigates to `state.from` or `/events`;
    - a 401 shows "Invalid email or password." with a shake (M7) and does not log out globally (DEC-060);
    - a 429 shows the rate-limit copy;
    - the session-ended notice shows when `state.reason === 'expired'`;
    - client validation runs on empty fields;
    - the submit button is pending while the request is in flight.
  - **Green.** Implement the form, then the poster layout as presentational markup.
- **AC / TC / Req:** `AC-AUTH-*`, `AC-UI-*`, `TC-UI-AUTH-*`; REQ-04, REQ-17; DEC-001, DEC-030, DEC-033, DEC-060.
- **Commits:** `test(ui): login form shows generic error on 401` → `feat(ui): add login form` → `style(ui): poster layout for login`.
- **DoD:** The loading, error and success states exist.

#### T-P6.2 `/login`: register mode
- **Priority:** Must. **Depends on:** T-P6.1.
- **TDD:**
  - **Red.** Write these tests:
    - `?mode=register` shows "Create an account", and the switch link toggles the URL;
    - name, email and password client rules (8–72 characters; the byte limit is enforced by the server);
    - `EMAIL_TAKEN` shows under Email;
    - server `details` map to fields;
    - success auto-logs in and navigates to `/events` (DEC-025).
  - **Green.** Implement register mode.
- **AC / TC / Req:** `AC-AUTH-*`, `TC-UI-AUTH-*`; REQ-03, REQ-17; DEC-025.
- **Commits:** `test(ui): register maps EMAIL_TAKEN to email field` → `feat(ui): add register mode`.
- **DoD:** The Back button restores the right mode.

#### T-P6.3 `getBookState` and BookButton (tests first, DEC-042)
- **Priority:** Must. **Depends on:** T-P5.7.
- **Files:** `src/features/events/{bookState.ts,BookButton.tsx}` with tests.
- **TDD:**
  - **Red.** One test per row of [SCREEN-SPECIFICATIONS.md §5.3](../04-frontend/SCREEN-SPECIFICATIONS.md#53-book-button-state-table):
    - started → "Started", disabled;
    - sold out → "Sold out", disabled;
    - started and sold out → "Started" (DEC-061);
    - the `startsAt === now` boundary → "Started";
    - otherwise "Book", enabled, and a click calls `onClick`.
  - **Green.** Pure function plus button.
- **AC / TC / Req:** `AC-BOOK-*`, `AC-UI-*`, `TC-UNIT-BOOK-*`, `TC-UI-BOOK-*`; REQ-20; BR-03; DEC-042, DEC-061.
- **Commits:** `test(ui): book state is started, sold out or bookable` → `feat(ui): add getBookState` → `test(ui): book button label and disabled state` → `feat(ui): add BookButton`.
- **DoD:** The disabled reason is visible text, not colour alone.

#### T-P6.4 EventCard
- **Priority:** Must. **Depends on:** T-P6.3, T-P5.3.
- **TDD:**
  - **Red.** Write these tests:
    - the card is an `article` labelled by its name;
    - it shows the code, the formatted date with time zone and the formatted price ("Free" for 0);
    - "{n} of {capacity} seats left", or "Sold out";
    - a missing or broken `imageUrl` → category placeholder with the correct alt policy;
    - the BookButton is present.
  - **Green.** Implement the card with the ticket-stub detail.
- **AC / TC / Req:** `AC-EVT-*`, `AC-UI-*`, `TC-UI-EVT-*`; REQ-18, REQ-20; DEC-004, DEC-033.
- **Commits:** `test(ui): event card shows formatted price, date and seats` → `feat(ui): add EventCard`.
- **DoD:** Long names clamp to 2 lines.

#### T-P6.5 EventsPage: list, load more and states
- **Priority:** Must. **Depends on:** T-P6.4, T-P2.5.
- **Files:** `src/features/events/{EventsPage.tsx,useEvents.ts}`.
- **TDD:**
  - **Red.** Write these tests:
    - with no filters it calls `/api/events?page=1&pageSize=12` (DEC-061), using query key `['events', {}]`;
    - loading → 8 skeletons, `aria-busy`, and "Loading events…";
    - empty with no filters → the empty copy, plus the admin "Create an event" link for ADMIN only;
    - error → ErrorState and Try again refetches;
    - "Load more" appends the next page and announces "{n} more events loaded.";
    - at the end it shows "That's every upcoming event.";
    - a Load-more error keeps the loaded cards.
  - **Green.** `useInfiniteQuery` with `getNextPageParam`. Skeleton reveal (M6) and refetch dim (M11).
- **AC / TC / Req:** `AC-EVT-*`, `AC-UI-*`, `TC-UI-EVT-*`; REQ-07, REQ-18; DEC-024, DEC-036, DEC-041, DEC-061.
- **Commits:** a pair per state.
- **DoD:** All four states exist ([SCREEN-SPECIFICATIONS.md §5.5](../04-frontend/SCREEN-SPECIFICATIONS.md#55-page-states)).

#### T-P6.6 EventFilters and search
- **Priority:** Must. **Depends on:** T-P6.5, T-P2.7.
- **TDD:**
  - **Red.** Write these tests:
    - any filter switches to `/api/events/search` with normalised params: trimmed text, rupees to paise, local day bounds to ISO UTC (DEC-061);
    - empty values are omitted;
    - equal filters produce equal query keys;
    - From > To and Min > Max show client errors without a request;
    - server `VALIDATION_ERROR` details map to fields;
    - "Clear filters" resets and goes back to `/api/events`;
    - empty with filters shows its own copy.
  - **Green.** Implement the filter form and normalisation.
- **AC / TC / Req:** `AC-SRCH-*`, `TC-UI-SRCH-*`; REQ-08, REQ-19; BR-15; DEC-027, DEC-061.
- **Commits:** `test(ui): filters call search with normalised params` → `feat(ui): add event filters`, then a pair for cross-field validation.
- **DoD:** No personal data goes in the query string.

#### T-P6.7 BookingDialog: stepper, total and errors (tests first, DEC-042)
- **Priority:** Must. **Depends on:** T-P6.3, T-P5.8, T-P3.3.
- **Files:** `src/features/events/{BookingDialog.tsx,useBookEvent.ts}`.
- **TDD:**
  - **Red.** Write these tests:
    - the dialog opens from Book with the event details;
    - tickets default to 1;
    - − is disabled at 1 and + is disabled at `seatsAvailable`;
    - the input clamps and validates with the exact copy;
    - the live total updates in an `aria-live` region;
    - Confirm sends `POST /events/:id/book { tickets }`;
    - while pending, Confirm shows "Booking…" with `aria-busy`, and Escape and Cancel do not close the dialog;
    - `INSUFFICIENT_SEATS` → alert copy, `['events']` invalidated and `max` re-clamped; at 0 seats "This event just sold out." replaces Confirm;
    - `EVENT_STARTED` and `NOT_FOUND` → copy, and Confirm is hidden;
    - network or 500 errors → copy, and Confirm stays available.
  - **Green.** Implement the dialog.
  - **Refactor.** Move the error-to-copy mapping into a table.
- **AC / TC / Req:** `AC-BOOK-*`, `TC-UI-BOOK-*`; REQ-11, REQ-20; BR-02, BR-03; DEC-019, DEC-039, DEC-042.
- **Commits:** a pair per behaviour group (stepper, total, pending, each error), then `refactor(ui): booking error copy table`.
- **DoD:** No optimistic updates.

#### T-P6.8 BookingDialog: success state
- **Priority:** Must. **Depends on:** T-P6.7.
- **TDD:**
  - **Red.** Write these tests:
    - on 201 the content is replaced by "You're booked", built from the response values (`tickets`, `totalPriceCents`, `createdAt`, `event`);
    - the label is "Total", never "paid";
    - focus moves to the heading;
    - "View my bookings" navigates to `/bookings`;
    - "Done" closes and returns focus to the card's Book button;
    - `['events']` and `['bookings','me']` are invalidated.
  - **Green.** Implement the ticket-stub success state with M9 and M10 (static under reduced motion).
- **AC / TC / Req:** `AC-BOOK-*`, `AC-UI-*`, `TC-UI-BOOK-*`; BR-04; DEC-033, DEC-037, DEC-041.
- **Commits:** `test(ui): booking success shows server total and moves focus` → `feat(ui): booking success state` → `style(ui): success check animation`.
- **DoD:** The success values come only from the response.

#### T-P6.9 `canCancel` (tests first, DEC-042)
- **Priority:** Must. **Depends on:** T-P5.1.
- **TDD:**
  - **Red.** Write these tests:
    - `CONFIRMED`, upcoming and not deleted → true;
    - `CANCELLED` → false;
    - started → false;
    - `startsAt === now` → false;
    - `isDeleted` → false.
  - **Green.** Pure function.
- **AC / TC / Req:** `AC-CAN-*`, `TC-UNIT-CAN-*`; REQ-21; BR-05; DEC-018, DEC-042.
- **Commits:** `test(ui): cancel eligibility rules` → `feat(ui): add canCancel`.
- **DoD:** It matches the server rule (cancellation allowed while now < startsAt).

#### T-P6.10 BookingsPage and BookingCard
- **Priority:** Must. **Depends on:** T-P6.9, T-P3.6.
- **Files:** `src/features/bookings/{BookingsPage,BookingCard}.tsx`, `useMyBookings.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - bookings are listed newest first, as returned;
    - each card shows a status badge as text, "2 × ₹… = ₹…" from the frozen prices, and the booking date;
    - Cancel appears only when `canCancel` is true;
    - otherwise a reason text shows (cancelled, started or "Event removed");
    - loading shows 3 skeletons;
    - the empty state has "Browse events";
    - the error state has Try again.
  - **Green.** Implement with query key `['bookings','me']`.
- **AC / TC / Req:** `AC-MYB-*`, `TC-UI-MYB-*`; REQ-13, REQ-21; BR-22, BR-25; DEC-021, DEC-036.
- **Commits:** a pair per behaviour group.
- **DoD:** All four states exist ([SCREEN-SPECIFICATIONS.md §6.4](../04-frontend/SCREEN-SPECIFICATIONS.md#64-page-states)).

#### T-P6.11 CancelBookingDialog
- **Priority:** Must. **Depends on:** T-P6.10, T-P4.3.
- **TDD:**
  - **Red.** Write these tests:
    - initial focus is on "Keep booking";
    - confirming posts `/bookings/:id/cancel`;
    - the pending state blocks closing;
    - success → toast, then `['bookings','me']` and `['events']` are invalidated;
    - `ALREADY_CANCELLED`, `EVENT_STARTED`, `FORBIDDEN` and `NOT_FOUND` each show their exact copy and refetch.
  - **Green.** Implement the dialog.
- **AC / TC / Req:** `AC-CAN-*`, `TC-UI-CAN-*`; REQ-14, REQ-21; BR-05; DEC-039, DEC-041.
- **Commits:** `test(ui): cancel dialog focuses safe option first` → `feat(ui): add cancel booking dialog`, then a pair for the error mapping.
- **DoD:** The destructive action is confirmed with the safe option first.

### P7 Admin UI

#### T-P7.1 AdminEventsPage and table
- **Priority:** Must. **Depends on:** T-P5.8, T-P2.6.
- **Files:** `src/features/admin/{AdminEventsPage,AdminEventTable}.tsx`, `useAdminEvents.ts`.
- **TDD:**
  - **Red.** Write these tests:
    - it fetches `/api/events?includePast=true&pageSize=50` (infinite) with key `['events', { includePast: true }]`;
    - rows show the code, name, date, price, seats and status text (Upcoming, Started, Sold out);
    - a started row shows Delete only;
    - the table becomes stacked rows below 768 px (class or structure test);
    - the loading, empty ("New event") and error states;
    - `FORBIDDEN` shows the permission copy;
    - the end of the list reads "All events are shown."
  - **Green.** Implement the page and table.
- **AC / TC / Req:** `AC-ADM-08`, `AC-ADM-09`, `AC-ADM-14`, `TC-UI-ADM-*`; REQ-22; DEC-021, DEC-036.
- **Commits:** a pair per behaviour group.
- **DoD:** Past events are visible to the admin.

#### T-P7.2 EventFormDialog: create
- **Priority:** Must. **Depends on:** T-P7.1, T-P2.4.
- **Files:** `src/features/admin/{EventFormDialog.tsx,useEventMutations.ts}`.
- **TDD:**
  - **Red.** Write these tests:
    - the form has all fields with client rules mirroring BR-20 and BR-21;
    - the price is typed in rupees and sent in paise;
    - `datetime-local` is sent as ISO UTC;
    - the POST body exactly matches the create shape;
    - `EVENT_CODE_TAKEN` shows under Code;
    - `details` map to fields, including `startsAt` in the past;
    - success → toast, close, `['events']` invalidated;
    - the pending state works.
  - **Green.** Implement create mode.
- **AC / TC / Req:** `AC-ADM-10`, `TC-UI-ADM-*`; REQ-06, REQ-22; BR-01, BR-06, BR-20, BR-21.
- **Commits:** `test(ui): create event converts rupees and dates` → `feat(ui): add create event dialog`, then a pair for the error mapping.
- **DoD:** No `seatsAvailable` is sent.

#### T-P7.3 EventFormDialog: edit
- **Priority:** Must. **Depends on:** T-P7.2, T-P2.10.
- **TDD:**
  - **Red.** Write these tests:
    - the form is prefilled from the event;
    - the PUT body excludes `capacity` and `seatsAvailable`;
    - cleared `description` or `imageUrl` fields are sent as `null` (full replacement, DEC-058);
    - `EVENT_STARTED` shows the edit copy;
    - `NOT_FOUND` shows "This event is no longer available." and refetches.
  - **Green.** Implement edit mode.
- **AC / TC / Req:** `AC-ADM-11`, `TC-UI-ADM-*`; REQ-09; BR-07, BR-09; DEC-013, DEC-058, DEC-059.
- **Commits:** `test(ui): edit event sends full replacement without capacity` → `feat(ui): add edit mode to event dialog`.
- **DoD:** The admin can remove an image or description.

#### T-P7.4 AddSeatsDialog
- **Priority:** Must. **Depends on:** T-P7.1, T-P2.12.
- **TDD:**
  - **Red.** Write these tests:
    - the seats input accepts 1–100,000;
    - the preview reads "capacity → capacity + n, seats → seats + n";
    - the client warns when capacity + n > 100,000, and the server 400 maps under Seats (DEC-055);
    - `EVENT_STARTED` and `NOT_FOUND` show their copy;
    - success → toast and `['events']` invalidated.
  - **Green.** Implement the dialog.
- **AC / TC / Req:** `AC-ADM-12`, `TC-UI-ADM-*`; REQ-12; BR-12; DEC-055.
- **Commits:** `test(ui): add seats preview and ceiling` → `feat(ui): add seats dialog`.
- **DoD:** Sold-out events can be reopened from the UI.

#### T-P7.5 DeleteEventDialog
- **Priority:** Must. **Depends on:** T-P7.1, T-P4.5.
- **TDD:**
  - **Red.** Write these tests:
    - initial focus is on "Keep event";
    - the copy explains that confirmed bookings of an upcoming event will be cancelled (DEC-057);
    - 204 → toast, then `['events']` and `['bookings','me']` are invalidated (DEC-061);
    - 404 → copy and refetch.
  - **Green.** Implement the dialog.
- **AC / TC / Req:** `AC-ADM-13`, `TC-UI-ADM-*`; REQ-10; BR-13; DEC-014, DEC-057, DEC-061.
- **Commits:** `test(ui): delete event confirms and invalidates bookings` → `feat(ui): add delete event dialog`.
- **DoD:** The admin's own My Bookings reflects the cancellations.

### P8 E2E and polish

#### T-P8.1 Playwright setup
- **Priority:** Must. **Depends on:** T-P0.9, T-P5.1. **Owner approval:** browser install under OQ-03.
- **Files:**
  - `frontend/playwright.config.ts`: `locale: 'en-IN'`, `timezoneId: 'Asia/Kolkata'`, and `webServer` entries for the API (test env, port 4000) and Vite (5173);
  - `frontend/e2e/global-setup.ts`: resets the test database (`prisma migrate reset --force` against `backend/.env.test`) and runs the seed with test admin credentials from `.env.test` (DEC-060);
  - `frontend/e2e/helpers/axe.ts` using `@axe-core/playwright`;
  - `npm run e2e`.
- **Steps:**
  1. Run `npx playwright install chromium`.
  2. Run an empty spec to prove the servers start.
- **AC / TC / Req:** `TC-E2E-*` infrastructure; DEC-045, DEC-060, DEC-061.
- **Commits:** `build(e2e): configure playwright with test database setup`.
- **DoD:** The dev database is never touched by E2E.

#### T-P8.2 E2E flow 1: register → book → cancel
- **Priority:** Must. **Depends on:** T-P8.1, T-P6.11.
- **TDD:**
  - **Red.** `e2e/book-and-cancel.spec.ts`:
    1. Register a new user and land on `/events`.
    2. Book 2 tickets on a seeded event and check the success state and total.
    3. Go to `/bookings` and check the booking is listed.
    4. Cancel, confirm, and check the status is cancelled and the seats are restored on `/events`.
    5. Run an axe scan on each route and with each dialog open: no serious or critical violations.
  - **Green.** Fix any product bugs found, each with a failing unit test first.
- **AC / TC / Req:** `AC-AUTH-*`, `AC-BOOK-*`, `AC-CAN-*`, `TC-E2E-*`; REQ-17 to REQ-21; DEC-045.
- **Commits:** `test(e2e): register, book and cancel flow` → `fix(…): …` (if needed).
- **DoD:** Green 3 times in a row locally.

#### T-P8.3 E2E flow 2: admin create → add seats → delete
- **Priority:** Must. **Depends on:** T-P8.1, T-P7.5.
- **TDD:**
  - **Red.** `e2e/admin-event-lifecycle.spec.ts`:
    1. The seeded admin logs in.
    2. Create an event, then check it appears in the table and on `/events`.
    3. Add seats and check the new capacity.
    4. Delete, confirm, and check it is gone from `/events`.
    5. Run axe with each dialog open.
  - **Green.** Fix any issues test-first.
- **AC / TC / Req:** `AC-ADM-*`, `TC-E2E-*`; REQ-22; DEC-045.
- **Commits:** `test(e2e): admin event lifecycle flow`.
- **DoD:** Green 3 times in a row.

#### T-P8.4 E2E flow 3: sold-out Book disabled, plus keyboard checks
- **Priority:** Must. **Depends on:** T-P8.1, T-P6.5.
- **TDD:**
  - **Red.** `e2e/sold-out.spec.ts`:
    - the seeded sold-out card shows a disabled "Sold out" button;
    - keyboard checks: the skip link works, the booking dialog opens and closes with Escape, focus returns to Book, and booking and cancelling work from the keyboard alone;
    - at a 360 px viewport targets are at least 44 px; at 320 px there is no horizontal scroll ([RESPONSIVE-AND-ACCESSIBILITY.md §5](../04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md#5-verification-summary)).
  - **Green.** Fix any issues test-first.
- **AC / TC / Req:** `AC-BOOK-*`, `AC-UI-*`, `AC-NFR-*`, `TC-E2E-*`; REQ-20, REQ-23; DEC-045, DEC-062.
- **Commits:** `test(e2e): sold-out event shows disabled book button` → `test(e2e): keyboard and small-viewport checks`.
- **DoD:** Green 3 times in a row.

#### T-P8.5 Impeccable critique pass
- **Priority:** Must. **Depends on:** T-P6.11, T-P7.5.
- **Steps:**
  1. Run the Impeccable critique on each of the four screens and each dialog against DEC-033 "Box Office Editorial" and the UX principles P1–P9 in [SCREEN-SPECIFICATIONS.md §2](../04-frontend/SCREEN-SPECIFICATIONS.md#2-ux-principles-for-this-app).
  2. Record the findings in the journal.
  3. Fix accepted findings. Logic changes are made test-first; purely visual changes are committed as `style:`.
  4. Record rejected findings with the reason.
- **AC / TC / Req:** `AC-UI-*`; REQ-23; DEC-033, DEC-036.
- **Commits:** `style(ui): …` and `fix(ui): …` per finding.
- **DoD:** Every finding is marked fixed or rejected with a reason.

#### T-P8.6 Impeccable audit: accessibility and responsiveness
- **Priority:** Must. **Depends on:** T-P8.5.
- **Steps:**
  1. Run the Impeccable audit for WCAG 2.2 AA, contrast, focus order, headings, labels, status messages, and 360–1440 px layouts (DEC-062).
  2. Do a manual check at 200 % zoom.
  3. Do a manual NVDA pass over the four routes.
  4. Emulate `prefers-reduced-motion`.
  5. Smoke-test the latest two versions of Chrome, Edge and Firefox.
  6. Record the real results only, honestly, for the README.
- **AC / TC / Req:** `AC-NFR-*`, `AC-UI-*`; REQ-23; DEC-062.
- **Commits:** `fix(ui): …` (test-first where there is logic) and `style(ui): …`.
- **DoD:** No open serious accessibility finding.

#### T-P8.7 transitions-polish pass
- **Priority:** Should. **Depends on:** T-P8.5.
- **Steps:**
  1. Run transitions-polish over M1–M14.
  2. Check that durations, easing and open/close asymmetry match the tokens.
  3. Check that no unlisted element animates ([ANIMATION-AND-INTERACTION-GUIDELINES.md §6](../04-frontend/ANIMATION-AND-INTERACTION-GUIDELINES.md#6-what-must-not-animate)).
  4. Check that reduced motion turns each one instant.
- **AC / TC / Req:** `AC-UI-*`; DEC-037.
- **Commits:** `style(ui): align transitions to motion tokens`.
- **DoD:** Grep finds no ad-hoc `transition` durations outside the tokens.

#### T-P8.8 Impeccable polish pass
- **Priority:** Should. **Depends on:** T-P8.6, T-P8.7.
- **Steps:**
  1. Do a final consistency sweep: copy against [SCREEN-SPECIFICATIONS.md §8](../04-frontend/SCREEN-SPECIFICATIONS.md#8-ux-copy-guidelines), spacing, empty states and the ticket-stub usage limited to the places in DESIGN-SYSTEM §12.1.
  2. Re-run the E2E suite.
- **AC / TC / Req:** `AC-UI-*`; REQ-23.
- **Commits:** `style(ui): …`.
- **DoD:** The E2E and component suites are green after the polish.

#### T-P8.9 NFR check: list and search latency
- **Priority:** Should. **Depends on:** T-P4.7, T-P0.9.
- **Steps:**
  1. Write a small Node script (no new dependency) that sends 200 sequential authenticated requests to `GET /api/events` and `/api/events/search?name=…` against the seeded dev database.
  2. Compute p95.
  3. Compare with the < 300 ms target (DEC-062).
  4. Record the measured numbers only.
- **AC / TC / Req:** `AC-NFR-*`; DEC-062.
- **Commits:** `chore(api): add local latency check script` (if kept) and a `docs:` journal note.
- **DoD:** The measurement is recorded honestly. Any miss is investigated or stated in the README.

### P9 Delivery

#### T-P9.1 Test report generator and `docs/TEST-REPORT.md`
- **Priority:** Must. **Depends on:** T-P8.4.
- **Files:** `scripts/generate-test-report.mjs` (DEC-062), JSON reporter settings in both Vitest configs and in Playwright, the root `npm run test:report`, `docs/TEST-REPORT.md`.
- **TDD:**
  - **Red.** A small Vitest test for the generator's pure function. Given fixture JSON for Vitest, Playwright and the coverage summary, it renders the per-suite totals, the test names by file, the coverage table, the commit hash and the date.
  - **Green.** Implement the script.
  - **Steps:** Run `npm run test:report` for real.
- **AC / TC / Req:** DEL-03; DEC-044; [DEPLOYMENT-GUIDE.md §7.1](./DEPLOYMENT-GUIDE.md#71-generating-docstest-reportmd-del-03).
- **Commits:** `test(report): render totals and coverage from runner json` → `feat(report): generate test report` → `docs(test-report): regenerate from test run at <sha>`.
- **DoD:**
  - The report shows zero failures.
  - The concurrency tests are listed by name.
  - The numbers match the terminal output.
  - Nothing is edited by hand.

#### T-P9.2 Screenshots
- **Priority:** Must. **Depends on:** T-P8.8.
- **Files:** `docs/screenshots/*.png` (DEC-062).
- **Steps:**
  1. Use the Playwright CLI against the real running app with seed data.
  2. Capture every screenshot listed in [SUBMISSION-CHECKLIST.md §1](./SUBMISSION-CHECKLIST.md#1-readme), including an empty state, a loading skeleton and a mobile-width view.
- **AC / TC / Req:** DEL-02; REQ-23.
- **Commits:** `docs: add application screenshots`.
- **DoD:** No mock-ups. Every file is referenced from the README.

#### T-P9.3 README
- **Priority:** Must. **Depends on:** T-P9.1, T-P9.2.
- **Files:** `README.md`.
- **Steps:**
  1. Write the project explanation, roles and features mapped to the PDF, the stack, and a link to the architecture.
  2. Write the local setup for the backend and frontend, matching [DEPLOYMENT-GUIDE.md §4](./DEPLOYMENT-GUIDE.md#4-local-setup-step-by-step).
  3. Explain how to run the tests and regenerate the report.
  4. Embed the screenshots.
  5. Link to `docs/TEST-REPORT.md` and `prompts/`.
  6. Include an honest note on frontend TDD scope (DEC-042) and the coverage result.
  7. Use placeholders only for credentials.
- **AC / TC / Req:** DEL-02; REQ-24.
- **Commits:** `docs: write README with setup, tests and screenshots`.
- **DoD:** Every README item in the checklist is ticked.

#### T-P9.4 "My AI Usage" section
- **Priority:** Must. **Depends on:** T-P9.3.
- **Steps:**
  1. Draft the section titled exactly "My AI Usage" from the journal:
     - the tools used (Claude Code with Claude Opus 5.5, its subagents, Impeccable, transitions.dev, Playwright CLI);
     - the tools not used and why (design-extract, GSAP, React Bits, ECC; Ponytail as a principle);
     - concrete per-phase examples that cite commits;
     - the trailer convention and `prompts/`.
  2. The developer writes the reflection in their own words.
- **AC / TC / Req:** REQ-28, REQ-29; DEL-02; DEC-051.
- **Commits:** `docs: add My AI Usage section`.
- **DoD:** The reflection covers benefits, mistakes caught, review habits and what would change.

#### T-P9.5 Fresh-clone verification
- **Priority:** Must. **Depends on:** T-P9.3.
- **Steps:**
  1. Clone into a new folder.
  2. Use a new Docker volume and a different compose project name.
  3. Follow the README literally: env files, install, migrate, seed, `npm run dev`, tests.
  4. Fix any undocumented step.
- **AC / TC / Req:** DEL-02.
- **Commits:** `docs: …` or `fix: …` only if gaps are found.
- **DoD:** Setup works with no unwritten knowledge.

#### T-P9.6 Final quality, git and secret checks
- **Priority:** Must. **Depends on:** T-P9.5.
- **Steps:** Run every command in [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md) §2, §3, §5, §6 and §9:
  - the trailer checks (one distinct value, two empty lines);
  - a red-commit spot check on two `test:` commits;
  - no merges;
  - the secret greps;
  - the root commit date;
  - lint and typecheck in both apps.
- **AC / TC / Req:** REQ-24 to REQ-27; DEL-06.
- **Commits:** none, unless a fix is needed.
- **DoD:** Every check prints the expected output.

#### T-P9.7 `prompts/` export
- **Priority:** Must. **Depends on:** T-P9.6 and all AI-assisted work finished.
- **Steps:** Follow [DEVELOPMENT-WORKFLOW.md §9](./DEVELOPMENT-WORKFLOW.md#9-prompts-folder-procedure-del-04-dec-051):
  1. Close the last Claude Code session.
  2. Copy every session and subagent `.jsonl` byte-for-byte.
  3. Make only literal redactions (credentials, personal data, local paths).
  4. Verify the counts, the hashes (or the hash after the same replacements) and that every line is valid JSON.
  5. Update the `prompts/README.md` index.
  6. Commit from a plain terminal.
- **AC / TC / Req:** DEL-04; DEC-051.
- **Commits:** `chore(prompts): add final session transcripts` (no trailer, because it is made without AI, §9.8).
- **DoD:** The checks in [SUBMISSION-CHECKLIST.md §4](./SUBMISSION-CHECKLIST.md#4-prompts-folder) pass.

#### T-P9.8 Submission
- **Priority:** Must. **Depends on:** T-P9.7.
- **Steps:**
  - **Preferred (DEC-054):** push `main` to the public GitHub repository and verify it in a signed-out browser window.
  - **Fallback:** `git bundle create <full-name>.bundle --all`, `git bundle verify`, a clone check, then upload at the assessment link.
- **AC / TC / Req:** DEL-01, DEL-07.
- **Commits:** none.
- **DoD:** [SUBMISSION-CHECKLIST.md §7](./SUBMISSION-CHECKLIST.md#7-submission-format) is ticked.

#### T-P9.9 Live deployment (DEC-066; skipped per DEC-072)
- **Priority:** Should (DEL-05 is optional; the owner chose to deploy). **Depends on:** T-P9.6.
- **Steps:** Follow [DEPLOYMENT-GUIDE.md §11](./DEPLOYMENT-GUIDE.md#11-deployment-not-done-dec-072). Add the live URL to the README only after it has been opened and checked. This includes setting `TRUST_PROXY=1` and the SPA CSP that was deferred with deployment.
- **AC / TC / Req:** DEL-05.
- **DoD:** [SUBMISSION-CHECKLIST.md §8](./SUBMISSION-CHECKLIST.md#8-optional-live-deployment) is ticked.

---

## 4. Summary of tasks

| ID | Name | Phase | Depends on | Priority |
|---|---|---|---|---|
| T-P0.1 | Owner approvals and repository initialisation | P0 | Docs approved | Must |
| T-P0.2 | Dependency approval and toolchain check | P0 | T-P0.1 | Must |
| T-P0.3 | Docker Compose with dev and test databases | P0 | T-P0.2 | Must |
| T-P0.4 | Backend scaffold and validated configuration | P0 | T-P0.3 | Must |
| T-P0.5 | Lint, format and type-check tooling (backend) | P0 | T-P0.4 | Must |
| T-P0.6 | Prisma schema, init migration and CHECK constraints | P0 | T-P0.4 | Must |
| T-P0.7 | Backend test harness and helpers | P0 | T-P0.6 | Must |
| T-P0.8 | Health endpoint | P0 | T-P0.7 | Must |
| T-P0.9 | Seed script | P0 | T-P0.7 (after T-P1.3) | Must |
| T-P0.10 | CI workflow | P0 | T-P0.5, T-P0.7 (frontend job after T-P5.1) | Must |
| T-P1.1 | Error envelope, unknown routes, malformed and oversized JSON | P1 | T-P0.8 | Must |
| T-P1.2 | `validate` middleware and shared schemas | P1 | T-P1.1 | Must |
| T-P1.3 | Register: happy path | P1 | T-P1.2 | Must |
| T-P1.4 | Register: validation | P1 | T-P1.3 | Must |
| T-P1.5 | Register: duplicate email | P1 | T-P1.3 | Must |
| T-P1.6 | Login | P1 | T-P1.3 | Must |
| T-P1.7 | `authenticate` middleware | P1 | T-P1.6 | Must |
| T-P1.8 | `requireAdmin` middleware | P1 | T-P1.7 | Must |
| T-P1.9 | Rate limiting on `/api/auth/*` | P1 | T-P1.6 | Must |
| T-P1.10 | helmet, CORS allowlist and redacted logging | P1 | T-P1.1 | Must |
| T-P1.11 | Auth contract checkpoint and security review | P1 | T-P1.3–T-P1.10 | Must |
| T-P2.1 | Create event: happy path and access | P2 | T-P1.8 | Must |
| T-P2.2 | Create event: field validation | P2 | T-P2.1 | Must |
| T-P2.3 | Create event: future `startsAt` (DB clock) | P2 | T-P2.1 | Must |
| T-P2.4 | Event code uniqueness on create | P2 | T-P2.1 | Must |
| T-P2.5 | List upcoming events with pagination | P2 | T-P2.1 | Must |
| T-P2.6 | `includePast` (admin only) | P2 | T-P2.5 | Must |
| T-P2.7 | Search: filters | P2 | T-P2.5 | Must |
| T-P2.8 | Search: validation, wildcards and route order | P2 | T-P2.7 | Must |
| T-P2.9 | Update event: happy path and full replacement | P2 | T-P2.2, T-P2.3 | Must |
| T-P2.10 | Update event: check order and state rules | P2 | T-P2.9, T-P2.4 | Must |
| T-P2.11 | Add seats: happy path and validation | P2 | T-P2.1 | Must |
| T-P2.12 | Add seats: existence, started and capacity ceiling | P2 | T-P2.11 | Must |
| T-P2.13 | Delete event: soft delete and visibility | P2 | T-P2.5 | Must |
| T-P3.1 | Book tickets: happy path | P3 | T-P2.1, T-P1.7 | Must |
| T-P3.2 | Book tickets: validation | P3 | T-P3.1 | Must |
| T-P3.3 | Book tickets: failure diagnosis | P3 | T-P3.1 | Must |
| T-P3.4 | Book tickets: rollback after decrement | P3 | T-P3.1 | Must |
| T-P3.5 | BigInt totals at the maximum | P3 | T-P3.1, T-P2.12 | Must |
| T-P3.6 | My Bookings | P3 | T-P3.1, T-P2.9 | Must |
| T-P3.7 | Concurrency: last seats (20 vs 5) | P3 | T-P3.3 | Must |
| T-P3.8 | Concurrency: add seats racing bookings | P3 | T-P3.7, T-P2.11 | Should |
| T-P4.1 | Cancel booking: happy path with lock ordering | P4 | T-P3.1 | Must |
| T-P4.2 | Cancel booking: check order and ownership | P4 | T-P4.1 | Must |
| T-P4.3 | Cancel booking: state conflicts | P4 | T-P4.1 | Must |
| T-P4.4 | Concurrency: parallel cancels | P4 | T-P4.3 | Must |
| T-P4.5 | Delete event cancels confirmed bookings (upcoming only) | P4 | T-P2.13, T-P4.1 | Must |
| T-P4.6 | Concurrency: delete racing bookings and cancels | P4 | T-P4.5 | Should |
| T-P4.7 | Backend hardening checkpoint | P4 | T-P4.1–T-P4.6 | Must |
| T-P5.1 | Frontend scaffold and test setup | P5 | T-P1.11, T-P0.2 | Must |
| T-P5.2 | Design tokens, fonts and base styles | P5 | T-P5.1 | Must |
| T-P5.3 | `lib/format.ts` | P5 | T-P5.1 | Must |
| T-P5.4 | `lib/api.ts` | P5 | T-P5.1 | Must |
| T-P5.5 | AuthContext | P5 | T-P5.4 | Must |
| T-P5.6 | Routes, guards and app layout | P5 | T-P5.5 | Must |
| T-P5.7 | UI primitives: Button, Input, Select, Badge | P5 | T-P5.2 | Must |
| T-P5.8 | Dialog, Toast, Skeleton, EmptyState and ErrorState | P5 | T-P5.7 | Must |
| T-P5.9 | Form validation helper | P5 | T-P5.7, T-P5.4 | Must |
| T-P6.1 | `/login`: login mode | P6 | T-P5.6, T-P5.9 | Must |
| T-P6.2 | `/login`: register mode | P6 | T-P6.1 | Must |
| T-P6.3 | `getBookState` and BookButton | P6 | T-P5.7 | Must |
| T-P6.4 | EventCard | P6 | T-P6.3, T-P5.3 | Must |
| T-P6.5 | EventsPage: list, load more and states | P6 | T-P6.4, T-P2.5 | Must |
| T-P6.6 | EventFilters and search | P6 | T-P6.5, T-P2.7 | Must |
| T-P6.7 | BookingDialog: stepper, total and errors | P6 | T-P6.3, T-P5.8, T-P3.3 | Must |
| T-P6.8 | BookingDialog: success state | P6 | T-P6.7 | Must |
| T-P6.9 | `canCancel` | P6 | T-P5.1 | Must |
| T-P6.10 | BookingsPage and BookingCard | P6 | T-P6.9, T-P3.6 | Must |
| T-P6.11 | CancelBookingDialog | P6 | T-P6.10, T-P4.3 | Must |
| T-P7.1 | AdminEventsPage and table | P7 | T-P5.8, T-P2.6 | Must |
| T-P7.2 | EventFormDialog: create | P7 | T-P7.1, T-P2.4 | Must |
| T-P7.3 | EventFormDialog: edit | P7 | T-P7.2, T-P2.10 | Must |
| T-P7.4 | AddSeatsDialog | P7 | T-P7.1, T-P2.12 | Must |
| T-P7.5 | DeleteEventDialog | P7 | T-P7.1, T-P4.5 | Must |
| T-P8.1 | Playwright setup | P8 | T-P0.9, T-P5.1 | Must |
| T-P8.2 | E2E flow 1: register → book → cancel | P8 | T-P8.1, T-P6.11 | Must |
| T-P8.3 | E2E flow 2: admin create → add seats → delete | P8 | T-P8.1, T-P7.5 | Must |
| T-P8.4 | E2E flow 3: sold-out, plus keyboard checks | P8 | T-P8.1, T-P6.5 | Must |
| T-P8.5 | Impeccable critique pass | P8 | T-P6.11, T-P7.5 | Must |
| T-P8.6 | Impeccable audit: accessibility and responsiveness | P8 | T-P8.5 | Must |
| T-P8.7 | transitions-polish pass | P8 | T-P8.5 | Should |
| T-P8.8 | Impeccable polish pass | P8 | T-P8.6, T-P8.7 | Should |
| T-P8.9 | NFR check: list and search latency | P8 | T-P4.7, T-P0.9 | Should |
| T-P9.1 | Test report generator and `docs/TEST-REPORT.md` | P9 | T-P8.4 | Must |
| T-P9.2 | Screenshots | P9 | T-P8.8 | Must |
| T-P9.3 | README | P9 | T-P9.1, T-P9.2 | Must |
| T-P9.4 | "My AI Usage" section | P9 | T-P9.3 | Must |
| T-P9.5 | Fresh-clone verification | P9 | T-P9.3 | Must |
| T-P9.6 | Final quality, git and secret checks | P9 | T-P9.5 | Must |
| T-P9.7 | `prompts/` export | P9 | T-P9.6 | Must |
| T-P9.8 | Submission | P9 | T-P9.7 | Must |
| T-P9.9 | Live deployment | P9 | T-P9.6 | Should |

Total: 91 tasks. 85 are Must, 5 are Should and 1 is Could.

---

## 5. Risks and mitigations during implementation

| # | Risk | Where it bites | Mitigation |
|---|---|---|---|
| R1 | **Prisma `updateMany` with a relation filter** (`event: { startsAt: { gt: now } }`) may compile to a separate SELECT and then an UPDATE by id, rather than one statement ([INVENTORY-AND-CONCURRENCY.md Open point 1](../03-backend/INVENTORY-AND-CONCURRENCY.md#10-open-points)). | T-P4.1, T-P4.3 | Turn on the Prisma query log once in T-P4.1 and read the SQL. If it is split, read the event's `startsAt` after the no-op event lock (the lock makes the read stable) and filter the booking update on `status` only. Double-cancel safety relies on `status = CONFIRMED` either way. |
| R2 | **`contains` and LIKE wildcards.** Whether Prisma escapes `%` and `_` for Postgres `contains` must be proven, not assumed (DEC-058). | T-P2.8 | The wildcard test comes first. If it fails, escape `\`, `%` and `_` in the service before building `contains`. |
| R3 | **BigInt serialisation.** `res.json` throws `TypeError: Do not know how to serialize a BigInt`. Arithmetic that mixes `number` and `bigint` also throws. | T-P3.1, T-P3.5 | Compute the total as `BigInt(unit) * BigInt(tickets)`. Convert with `Number()` in the single booking serializer. A test asserts the JSON type. |
| R4 | **jsdom `<dialog>` support.** Older jsdom versions lack `showModal` and `close`, and `cancel` and Escape behaviour is incomplete. | T-P5.1, T-P5.8, all dialog tests | Feature-detect in `src/test/setup.ts` and polyfill only the missing methods (DEC-061). Test Escape by dispatching a `cancel` event. Real dialog behaviour is covered by the Playwright flows. |
| R5 | **₹ glyph in fonts.** Fontsource subsets may not include U+20B9, so the browser falls back mid-price. | T-P5.2 | Check the subset files and render a visual sample. If the glyph is missing, add a fallback stack for the currency symbol (DEC-061) and check it in the screenshots. |
| R6 | **Connection pool and transaction timeouts.** Twenty parallel interactive transactions with a small pool hit `maxWait` and produce 500s. A pool of 1 hides real contention. | T-P0.7, T-P3.7, T-P4.4 | Set `connection_limit` in `backend/.env.test` (proposed 10). Set explicit `maxWait` and `timeout` on `$transaction` if needed. Assert that no 500 occurs. Run the concurrency tests 5 times in a row. |
| R7 | **Git keeping the two empty lines.** Default cleanup collapses blank lines. Claude Code may append its own attribution with different casing. Windows editors may add `#` comment lines. | Every commit | Always use `git commit --cleanup=verbatim -F <file>` (DEC-062). Check `git log -1 --format=%B \| cat -A` after each commit. Settle the attribution decision in T-P0.1. Run the full-history check in T-P9.6. |
| R8 | **Time-based test flakiness.** Clock skew between Node and Postgres, or boundary instants. | P2–P4 | Use DB `now()` in services. Tests use ±1 h for upcoming and −60 s for started. No test depends on the exact boundary ([INVENTORY-AND-CONCURRENCY.md §8](../03-backend/INVENTORY-AND-CONCURRENCY.md#8-time-source)). |
| R9 | **Line-ending conversion of `prompts/` files** (Windows `core.autocrlf`) changes bytes and breaks the hash verification. | T-P0.1, T-P9.7 | Add `.gitattributes` with `prompts/** -text` before the first transcript commit. Verify by hashing a fresh clone. |
| R10 | **Express 5 `req.query` is a read-only getter**, so `validate` cannot reassign it. | T-P1.2 | Store parsed values on `req.validated` (or `res.locals`) and have controllers read from there. Decide in the T-P1.2 refactor. |
| R11 | **CHECK constraints lost or never applied.** They are hand-written SQL, so editing a migration after it has been applied breaks its checksum. | T-P0.6 | Append the CHECKs before the first `migrate dev` apply. The constraint tests run against the migrated test DB. Never edit an applied migration. |
| R12 | **Test runs touching the dev database.** | T-P0.7, T-P8.1 | A guard test refuses to run unless the database name ends in `_test`. E2E global setup reads `backend/.env.test` only. |
| R13 | **Docker init script not run.** It runs only on an empty volume, so the test database may be missing. | T-P0.3, T-P9.5 | See [DEPLOYMENT-GUIDE.md §10](./DEPLOYMENT-GUIDE.md#10-troubleshooting): create the test database manually or recreate the volume. The fresh-clone check uses a new volume. |
| R14 | **Rate limiter interfering with tests**, or never being tested because it is disabled in the test env. | T-P1.9 | `createApp({ rateLimit: true })` in one dedicated test. Disabled everywhere else (DEC-030). |
| R15 | **Prisma version changes.** A new major version may change config (for example datasource URL handling or client generation). | T-P0.6 | Pin the version found at install time. Follow its own migration docs. Keep [DATABASE-DESIGN.md §6](../02-architecture/DATABASE-DESIGN.md#6-proposed-schemaprisma) semantics, not its exact syntax. |
| R16 | **TanStack Query and fake timers.** Fake timers can stall query retries and Toast timers in RTL tests. | P5–P7 | Use `retry: false` in `renderWithProviders`. Fake timers only in Toast and time-specific tests. Prefer an injected `now` for book and cancel state. |
| R17 | **Scope creep from polish passes.** | P8 | Each finding is checked against DEC-033..DEC-041. Anything new needs an owner decision. Ponytail ladder applies. |

---

## 6. Phase checkpoints

At the end of each phase:

1. Run the full suites.
2. Push to the remote (once it exists, DEC-054).
3. Copy the session transcripts to `prompts/`.
4. Add a journal summary row.

At the end of P4 and P8, also run a fresh-subagent review of the diff since the previous checkpoint.

---

## 7. Stop: implementation starts only when the owner initiates it

No task in this plan starts until the project owner explicitly says implementation may begin. Before then:

- No `git init` (DEC-049).
- No `npm install`, `npx playwright install` or other dependency install (OQ-03).
- No `docker compose up`, no Prisma migration and no application code.

When the owner initiates implementation, work begins at T-P0.1. The owner's approvals for OQ-03 (installs) and commit attribution are recorded in the AI-usage journal before any other step.

---

## Open points

1. **`tickets` upper bound.** Resolved by DEC-063: `tickets` is an integer 1–100,000, and values above that return 400. T-P3.2 includes this boundary test.
2. **Diagnosis order for the add-seats capacity ceiling.** Resolved by DEC-063: 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (ceiling), enforced atomically in the conditional update.
3. **Documents not aligned with DEC-055..DEC-062.** Resolved. BUSINESS-RULES, INVENTORY-AND-CONCURRENCY, DATABASE-DESIGN and SYSTEM-ARCHITECTURE were updated in the fix-up pass and verified on 2026-12-11.
4. **Product name.** Resolved by DEC-068: "Box Office".
5. **`.gitattributes` for `prompts/`.** Resolved by DEC-064: commit `.gitattributes` with `prompts/** -text` in T-P0.1 so transcripts stay byte-for-byte.
6. **Exact AC and TC numbers.** Resolved (OQ-06). Event create, edit, list and delete tasks now cite `AC-EVT-*`, and add-seats and admin UI tasks cite `AC-ADM-*`, with exact IDs. The DEC-063 additions belong to these tasks: AC-AUTH-16 → T-P1 login validation; AC-BOOK-13 → T-P3.2; AC-CAN-12 → cancel validation; AC-MYB-08 → my-bookings sort; AC-SRCH-12 → search params; AC-ADM-15 → add-seats ceiling; AC-UI-16 → dialog focus; AC-NFR-13 → P8 checks. TC IDs still use area wildcards; [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) §12 gives the exact mapping.
7. **Server validation message wording.** Resolved by DEC-063: the UI shows its own copy mapped from the error `code`, and the server `message` and `details[].message` are fallbacks. T-P1.4 and T-P2.2 still write clear Zod messages.
