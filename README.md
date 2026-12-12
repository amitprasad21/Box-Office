# Box Office: Event Ticket Booking System

[![CI](https://github.com/amitprasad21/Box-Office/actions/workflows/ci.yml/badge.svg)](https://github.com/amitprasad21/Box-Office/actions/workflows/ci.yml)

Box Office is a full-stack web app for booking tickets to events. It was built test-first for the
Incubyte assessment. The full specification (requirements, decisions, API, database, design,
testing and delivery) is indexed in [docs/README.md](docs/README.md).

![Events page](docs/screenshots/events.png)

## Project explanation

**Customers** can:

- register and sign in (email and password, JWT session);
- browse upcoming events as a card grid, search by name or venue, filter by category, date range
  and price range, and load more results;
- book one or more tickets (up to the seats left) with a live total; the price is frozen on the
  booking;
- see their bookings on "My Bookings" and cancel a booking before the event starts, which returns
  the seats.

**Admins** (one admin account, created by the seed script) can:

- list all events, including past ones;
- create and edit events;
- add seats to an event;
- delete an event (a soft delete); for an upcoming event this also cancels its confirmed bookings.

**Booking is safe under concurrency.** Taking seats is a single guarded database update: "subtract
N seats from this event only if it still has at least N seats, has not started and is not deleted".
If two customers race for the last seats, Postgres row locking makes one of them wait, and the
second update finds too few seats and is rejected with `409 INSUFFICIENT_SEATS`, so seats can
never go below zero. The booking row is written in the same transaction, and cancellation restores
seats in one transaction too. Database `CHECK` constraints back this up. The tests fire 20 parallel
bookings at an event with 5 seats and check that exactly 5 succeed (see
[INVENTORY-AND-CONCURRENCY.md](docs/03-backend/INVENTORY-AND-CONCURRENCY.md)).

Architecture: a React single-page app talks to an Express REST API (routes, controllers, services,
Prisma), backed by PostgreSQL. See [SYSTEM-ARCHITECTURE.md](docs/02-architecture/SYSTEM-ARCHITECTURE.md).

Key documents:

- [PRODUCT-REQUIREMENTS.md](docs/01-product/PRODUCT-REQUIREMENTS.md) and
  [BUSINESS-RULES.md](docs/03-backend/BUSINESS-RULES.md)
- [API-SPECIFICATION.md](docs/03-backend/API-SPECIFICATION.md) and
  [DATABASE-DESIGN.md](docs/02-architecture/DATABASE-DESIGN.md)
- [DECISION-LOG.md](docs/discovery/DECISION-LOG.md) (every product and technical decision)
- [TESTING-STRATEGY.md](docs/05-quality/TESTING-STRATEGY.md) and
  [TEST-CASE-MATRIX.md](docs/05-quality/TEST-CASE-MATRIX.md)
- [DEPLOYMENT-GUIDE.md](docs/06-delivery/DEPLOYMENT-GUIDE.md)

## Tech stack

| Area | Technology |
|---|---|
| Backend | Node.js 24, TypeScript, Express 5, Prisma 6, PostgreSQL 16, Zod, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit, pino |
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS 4, lucide-react, self-hosted Fontsource fonts |
| Tests | Vitest and Supertest (backend, against a real Postgres test database), Vitest and React Testing Library (frontend), Playwright with axe-core (end-to-end and accessibility) |
| Tooling | Docker Compose (Postgres only), ESLint, Prettier, GitHub Actions CI |

## Local setup

### Prerequisites

- Node.js 24 and npm
- Docker Desktop (or Docker Engine) with Compose v2
- Git

Ports used: 5432 (Postgres), 4000 (API), 5173 (frontend dev server).

### 1. Database

From the repository root:

```bash
docker compose up -d
```

This starts PostgreSQL 16 with the dev database `event_booking` and the test database
`event_booking_test` (created by `docker/postgres/init/` on the first start of the volume). The
local-only default user and password are `postgres` / `postgres`.

### 2. Backend

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and replace every `<...>` placeholder:

- `DATABASE_URL`: `<db-user>:<db-password>` becomes the compose user and password;
- `JWT_SECRET`: at least 32 random characters, for example the output of
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`;
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8 to 72 bytes): the admin account the seed creates.

Then:

```bash
npm install                  # also generates the Prisma client
npx prisma migrate deploy    # apply the migrations to the dev database
npx prisma db seed           # admin account and demo events (safe to re-run)
npm run dev                  # API on http://localhost:4000
```

Check it: http://localhost:4000/api/health returns `{"status":"ok"}`.

### 3. Frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env         # VITE_API_URL stays empty in development
npm install
npm run dev                  # http://localhost:5173
```

The Vite dev server proxies `/api` to the API on port 4000. Open http://localhost:5173, register a
customer account, or sign in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set to reach
`/admin/events`.

## Running tests

Postgres must be running (`docker compose up -d`).

**Backend test environment (once).** The API tests use `backend/.env.test`, never `backend/.env`:

```bash
cd backend
cp .env.test.example .env.test   # then replace every <...> placeholder
```

Its `DATABASE_URL` must point at a database whose name ends in `_test` (the default is
`event_booking_test`); the run refuses any other database. Tables are truncated before each test.

| What | Command | Run from |
|---|---|---|
| Backend unit, API and concurrency tests | `npm test` | `backend/` |
| Backend coverage | `npm run test:coverage` | `backend/` |
| Frontend component tests | `npm test` | `frontend/` |
| Frontend coverage | `npm run test:coverage` | `frontend/` |
| Lint and types | `npm run lint` and `npm run typecheck` | each app |
| Report generator's own tests | `npm run test:scripts` | root |

**End-to-end tests (Playwright).** They start their own API and Vite servers on a separate
database, `event_booking_e2e`, which global setup migrates, empties and seeds before every run.
The JWT secret and admin password are generated per run. One-time setup, then run:

```bash
docker exec event-booking-db createdb -U postgres event_booking_e2e
cd frontend
npx playwright install chromium
npm run e2e
```

Stop the dev servers first, or move the E2E servers with `E2E_API_PORT` and `E2E_WEB_PORT`
(`E2E_DATABASE_URL` overrides the database; its name must end in `_e2e`).

**Test report.** From the repository root:

```bash
npm run test:report
```

This runs the backend and frontend suites with coverage and JSON output, then the E2E suite, then
`scripts/generate-test-report.mjs`, which writes [docs/TEST-REPORT.md](docs/TEST-REPORT.md) from
the runners' JSON files. A failing suite does not stop the chain, so its failures are listed in
the report; the generator refuses to write a report if any suite's output is missing.

## Test report

[docs/TEST-REPORT.md](docs/TEST-REPORT.md) is generated from a real run and never edited by hand.
The last generated run (commit `15c1d3f`) passed every test: backend 356/356, frontend
286/286 and end-to-end 5/5. Line coverage was 99.36% on the backend (100% on services and
middleware, against the 90% guide in DEC-044) and 99.11% on the frontend; branch coverage was
95.57% and 93.16%. The report lists every test by name, including the concurrency tests.

The backend was built with strict Red-Green-Refactor commits (`test:` then `feat:`/`fix:`, then
`refactor:` where useful). On the frontend, tests came first for the logic-heavy pieces (book
button states, cancel eligibility, the booking dialog and the other dialogs), as decided in
DEC-042; purely visual styling was checked in the browser rather than test-driven. CI
([ci.yml](.github/workflows/ci.yml)) runs lint, type-check and tests for both apps; the E2E suite
runs locally.

## Screenshots

From the real app running on seeded local data.

| | |
|---|---|
| ![Login](docs/screenshots/login.png) Login | ![Events](docs/screenshots/events.png) Events |
| ![Booking dialog](docs/screenshots/booking-dialog.png) Booking dialog | ![Booking success](docs/screenshots/booking-success.png) Booking confirmed |
| ![My bookings](docs/screenshots/my-bookings.png) My Bookings | ![Admin events](docs/screenshots/admin-events.png) Admin events |
| ![Register with a validation error](docs/screenshots/register-error.png) Register, validation error | ![Filters applied](docs/screenshots/filters-applied.png) Filters applied |
| ![Sold-out event](docs/screenshots/sold-out.png) Sold-out event, Book disabled | ![Cancel confirmation](docs/screenshots/cancel-confirmation.png) Cancel confirmation |
| ![Edit event](docs/screenshots/admin-edit-event.png) Admin: edit event | ![Add seats](docs/screenshots/admin-add-seats.png) Admin: add seats |
| ![Delete event](docs/screenshots/admin-delete-event.png) Admin: delete confirmation | ![Empty bookings](docs/screenshots/empty-bookings.png) Empty state |
| ![Loading skeleton](docs/screenshots/loading-skeleton.png) Loading skeleton | |

![Events at mobile width](docs/screenshots/mobile-events.png)

## Deployment

There is no live deployment: it is optional in the brief, and I chose to submit the app to run
locally (DEC-072). Ready-to-use but untested configuration is included for anyone who wants to
deploy it: [`render.yaml`](render.yaml) (API and Postgres 16 on Render, running migrations and the
idempotent seed on start) and [`frontend/vercel.json`](frontend/vercel.json) (SPA on Vercel). The
steps are in [DEPLOYMENT-GUIDE.md §11](docs/06-delivery/DEPLOYMENT-GUIDE.md#11-deployment-not-done-dec-072).

## My AI Usage

### Which AI tools I used

- **Claude Code** with the **Claude Opus 5.5** model, for discovery, documentation, implementation,
  review and test runs, including its subagents.
- Claude Code skills: **Impeccable** (design direction and a critique of the built screens),
  **transitions.dev** (motion tokens and a transitions review) and **Playwright** (end-to-end
  tests and the screenshots above).
- Considered and not used: design-extract (no reference website to extract from), GSAP and React
  Bits (CSS transitions were enough; no need for an animation library), ECC (Claude Code's built-in
  review commands covered the need). Ponytail was applied as a principle (build only what the task
  needs, never cut validation, security or accessibility), not installed. See
  [SKILL-APPLICABILITY-MATRIX.md](docs/discovery/SKILL-APPLICABILITY-MATRIX.md).

### How I used them

- **Discovery and documentation first.** Claude read the assessment brief and ran a discovery
  conversation with me. I made every product and technical decision; they are recorded as DEC-001
  to DEC-071 in the [decision log](docs/discovery/DECISION-LOG.md). Claude then drafted the
  documents in `docs/` with parallel subagents and ran a consistency audit. I approved each phase
  before the next one started.
- **Parallel implementation tracks.** Implementation was split into tracks (backend foundation,
  backend auth, events API, booking and cancellation, frontend foundation, customer UI,
  admin UI, end-to-end tests, review fixes, design polish, delivery tooling). Each track ran as a
  separate Claude Code subagent in its own git worktree and branch, following the task cards in
  [IMPLEMENTATION-PLAN.md](docs/06-delivery/IMPLEMENTATION-PLAN.md) with test-first commits.
- **Review and verification.** A fresh subagent, with no context from the implementation, reviewed
  the backend; its findings became the `fix:` commits in the review-fixes merge. The lead session
  re-ran every test suite (and lint and type-check) on each branch before merging it into `main`.
  Track-by-track notes are in the [AI usage journal](docs/06-delivery/AI-USAGE-JOURNAL.md).
- **Attribution.** Every commit made with AI help ends with the trailer
  `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>`, preceded by two empty lines.
- **Transcripts.** [`prompts/`](prompts/) holds the raw Claude Code session transcripts
  (`.jsonl`, including subagents), unedited apart from redacting credentials, personal data and
  local paths.

### Reflection on how AI affected my workflow

The biggest benefit of AI on this project was speed with structure. I did not start with code: I
worked through the product, data model, API, security and design decisions with the assistant one
phase at a time, read the trade-offs it laid out, and approved each decision before anything was
built. Most of the time I accepted its recommendation, but some calls were mine: running several
agents in parallel while still keeping strict test-first development, and skipping deployment to
focus on a solid local build. Having the decisions written down meant the parallel tracks all
built against the same API contract.

AI was not always right, which is why the reviews and tests mattered. A customer could see past
events by repeating `includePast=true` in the query string (now `403`, commit `385e2f4`); events
with the same start time could repeat or go missing between pages (fixed by sorting ties by id,
`b29328e`); and the request logs recorded full search text (`08f35b9`). Each one was caught by a
review, a test or a check in the running app, and fixed in its own commit.

Next time I would spend more time reviewing the code myself as each phase lands instead of mostly
at the end, and keep the git history linear instead of merging parallel branches.

_This reflection was drafted with Claude from what happened in the session, then reviewed and
approved by me._
