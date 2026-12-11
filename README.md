# Box Office: Event Ticket Booking System

> Skeleton. Every `TODO (P9)` is filled in during phase P9 from real runs and real checks
> ([SUBMISSION-CHECKLIST.md](docs/06-delivery/SUBMISSION-CHECKLIST.md)). Nothing below reports a result yet.

## Project explanation

TODO (P9): what the system does, the two roles (user, admin), the feature list mapped to the
assessment brief, and a short architecture summary linking to
[SYSTEM-ARCHITECTURE.md](docs/02-architecture/SYSTEM-ARCHITECTURE.md). The full specification is
indexed in [docs/README.md](docs/README.md).

## Tech stack

TODO (P9): confirm against the code as built. Planned in
[SYSTEM-ARCHITECTURE.md §2](docs/02-architecture/SYSTEM-ARCHITECTURE.md#2-technology-stack):
Node.js, Express 5, Prisma, PostgreSQL 16 (backend); React 19, Vite, Tailwind CSS 4,
TanStack Query (frontend); Vitest, Supertest, React Testing Library, Playwright (tests).

## Local setup

Prerequisites: TODO (P9), see [DEPLOYMENT-GUIDE.md §1](docs/06-delivery/DEPLOYMENT-GUIDE.md#1-prerequisites).

### Backend

TODO (P9): Postgres via `docker compose up -d`, `backend/.env` from `.env.example`, install,
migrate, seed (admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`), `npm run dev`, health URL. Must match
[DEPLOYMENT-GUIDE.md §4](docs/06-delivery/DEPLOYMENT-GUIDE.md#4-local-setup-step-by-step) and be
verified on a fresh clone. Placeholders only for credentials.

### Frontend

TODO (P9): `frontend/.env` from `.env.example` (`VITE_API_URL` empty in development), install,
`npm run dev`, URL.

### Test environment

TODO (P9): `backend/.env.test` from `backend/.env.test.example` with its own `DATABASE_URL`
for the test database; E2E resets and seeds that database.

## Running tests

TODO (P9): backend, frontend, E2E and coverage commands, matching
[TESTING-STRATEGY.md §12](docs/05-quality/TESTING-STRATEGY.md#12-how-to-run-everything).

Regenerating the test report, after every suite has run with its JSON reporter:

```bash
node scripts/generate-test-report.mjs
```

It refuses to write a report if any input file is missing (`--allow-missing` marks missing
suites as "not run"). The generator's own tests: `node --test "scripts/*.test.mjs"`.

## Test report

TODO (P9): link to [docs/TEST-REPORT.md](docs/TEST-REPORT.md) once it is generated from a real run,
the coverage result, and an honest note on the frontend TDD scope (DEC-042).

## Screenshots

TODO (P9): screenshots from the real running app, stored in `docs/screenshots/`, as listed in
[SUBMISSION-CHECKLIST.md §1](docs/06-delivery/SUBMISSION-CHECKLIST.md#1-readme).

## Deployment

TODO (P9): live URLs only after they work, with free-tier limits noted
([DEPLOYMENT-GUIDE.md §11](docs/06-delivery/DEPLOYMENT-GUIDE.md#11-deployment-dec-066-not-yet-done)).
The API and database are described in [`render.yaml`](render.yaml); the SPA goes to Vercel.

## My AI Usage

TODO (P9): written from the AI-usage journal; prompts are in [`prompts/`](prompts/).

### Which AI tools I used

TODO (P9)

### How I used them

TODO (P9)

### Reflection on how AI affected my workflow

TODO (P9): in the developer's own words.
