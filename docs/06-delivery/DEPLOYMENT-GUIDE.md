# Deployment Guide

How to run the Event Ticket Booking System locally, run its tests, build it for production, and (optionally, later) deploy it. This guide is the source for the README "local setup" section required by DEL-02.

Status: **proposed**. The application code does not exist yet. File contents, script names, ports and paths below are the proposed defaults that the scaffold will implement; anything that changes during implementation is updated here first.

| Source | What it governs here |
|---|---|
| DEL-02 | README must explain local setup for backend and frontend |
| DEL-03 | Test report from real runs (DEC-044) |
| DEL-05 | Live deployment on Render + Vercel (DEC-066) |
| DEC-008, DEC-043 | PostgreSQL 16 in Docker Compose, separate test database |
| DEC-031, DEC-032 | Seeded admin from env vars; `.env` ignored, `.env.example` committed; CORS allowlist; Vite dev proxy |
| DEC-052 | Compose runs Postgres only; both apps run with `npm run dev` |
| DEC-060 | `backend/.env.test`, `TRUST_PROXY`, E2E on the test database, ports 4000/5173, `VITE_API_URL`, SPA CSP deferred |
| DEC-063 | `backend/.env.test.example` committed with a `.gitignore` exception; E2E scripts `db:e2e-reset` and `start:e2e` |

Related: [SYSTEM-ARCHITECTURE.md](../02-architecture/SYSTEM-ARCHITECTURE.md), [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md), [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md), [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md), [DEVELOPMENT-WORKFLOW.md](./DEVELOPMENT-WORKFLOW.md), [SUBMISSION-CHECKLIST.md](./SUBMISSION-CHECKLIST.md).

---

## 1. Prerequisites

| Tool | Version | Check | Notes |
|---|---|---|---|
| Node.js | 24.x | `node -v` | Verified present on the development machine: 24.12 |
| npm | 10.x or later (ships with Node) | `npm -v` | |
| Docker (with Compose v2) | Docker Engine / Desktop 28.x tested | `docker compose version` | Runs PostgreSQL 16 only (DEC-052) |
| Git | 2.x | `git --version` | |

PostgreSQL does not need to be installed on the host. Ports used by default: **5432** (Postgres), **4000** (API), **5173** (Vite dev server), **4173** (Vite preview).

```mermaid
flowchart LR
    Browser -->|http://localhost:5173| Vite[Vite dev server :5173]
    Vite -->|proxy /api| API[Express API :4000]
    API -->|DATABASE_URL| DevDB[(Postgres 16 :5432<br/>event_booking)]
    Tests[Vitest + Supertest + Playwright] -->|DATABASE_URL from .env.test| TestDB[(Postgres 16 :5432<br/>event_booking_test)]
```

---

## 2. Docker Compose (Postgres only)

Proposed `docker-compose.yml` at the repository root:

```yaml
services:
  db:
    image: postgres:16-alpine
    container_name: event-booking-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-postgres}   # local development only
      POSTGRES_DB: event_booking                          # dev database
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - db-data:/var/lib/postgresql/data
      - ./docker/postgres/init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d event_booking"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  db-data:
```

Proposed init script `docker/postgres/init/01-create-test-db.sql` (creates the second database, DEC-043):

```sql
-- Runs once, when the db-data volume is first initialised.
CREATE DATABASE event_booking_test;
```

Notes:

- The `postgres`/`postgres` defaults are local-only development values for a container bound to the developer's machine. They are not used anywhere else. Override them with shell variables or a root `.env` (git-ignored) if preferred.
- Scripts in `/docker-entrypoint-initdb.d` run only when the volume is empty. If the volume existed before the init script was added, see [Troubleshooting](#10-troubleshooting).

---

## 3. Environment files

`.env` files are git-ignored; `.env.example` files are committed with placeholders only (DEC-032). `backend/.env.test.example` is committed too, through an explicit `.gitignore` exception (DEC-063):

```gitignore
.env
.env.*
!.env.example
!backend/.env.test.example
```

Copy each example and fill in real values locally.

### 3.1 `backend/.env.example`

```dotenv
# Runtime mode: development | test | production
NODE_ENV=development

# API port (DEC-060)
PORT=4000

# Dev database (must match docker-compose.yml user/password/port)
DATABASE_URL=postgresql://<db-user>:<db-password>@localhost:5432/event_booking?schema=public

# HS256 signing secret, at least 32 characters; the server refuses to start otherwise
JWT_SECRET=<random-string-of-at-least-32-characters>

# Allowed CORS origin (the SPA)
FRONTEND_ORIGIN=http://localhost:5173

# Express `trust proxy` for rate limiting (DEC-060): off by default; set to 1 behind Render's proxy
TRUST_PROXY=

# Seeded admin account (seed fails if either is missing) - DEC-031
ADMIN_EMAIL=<admin-email>
ADMIN_PASSWORD=<admin-password-8-to-72-bytes>
```

Generate a JWT secret locally (never commit it):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### 3.2 `backend/.env.test` (DEC-060)

Tests use their own env file with its own `DATABASE_URL` pointing at the test database; there is no `TEST_DATABASE_URL` variable. Create it locally with `cp .env.test.example .env.test` (in `backend/`); `backend/.env.test.example` is committed (DEC-063) and `backend/.env.test` stays git-ignored. Its key differences from `backend/.env`:

```dotenv
NODE_ENV=test
# Test database; truncated between API tests, reset and seeded for E2E
DATABASE_URL=postgresql://<db-user>:<db-password>@localhost:5432/event_booking_test?schema=public
```

The Vitest and Playwright setups load `backend/.env.test`; the dev `backend/.env` is never read by tests.

### 3.3 `frontend/.env.example`

```dotenv
# Base URL of the API (DEC-060). Leave empty in development: requests go to /api on the
# Vite dev server, which proxies them to http://localhost:4000.
# Set it only for a production build served from a different origin.
VITE_API_URL=
```

`VITE_` variables are embedded in the built JavaScript and are public. Never put a secret in the frontend environment.

---

## 4. Local setup, step by step

From a fresh clone (or an unpacked git bundle):

| # | Step | Command (run from) | Expected result |
|---|---|---|---|
| 1 | Start Postgres | `docker compose up -d` (root) | `docker compose ps` shows `db` as `healthy` |
| 2 | Backend env | `cp .env.example .env`, then edit values (`backend/`) | `backend/.env` exists, not tracked by git |
| 3 | Install backend | `npm install` (`backend/`) | Prisma client generated (postinstall or step 4) |
| 4 | Apply migrations to dev DB | `npx prisma migrate deploy` (`backend/`) | All migrations applied |
| 5 | Seed admin and demo events | `npx prisma db seed` (`backend/`) | Admin user from `ADMIN_EMAIL` and demo events created |
| 6 | Run the API | `npm run dev` (`backend/`) | Log shows listening on port 4000; `GET http://localhost:4000/api/health` returns `{ "status": "ok" }` |
| 7 | Frontend env | `cp .env.example .env` (`frontend/`) | Defaults are fine for local use |
| 8 | Install frontend | `npm install` (`frontend/`) | |
| 9 | Run the SPA | `npm run dev` (`frontend/`) | Open http://localhost:5173, redirected to `/login` |

Then:

- Register a normal user on `/login` (register switch), or sign in as the seeded admin with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set, and open `/admin/events`.
- During development, use `npx prisma migrate dev --name <change>` (in `backend/`) to create new migrations; `migrate deploy` is for applying existing ones.

Proposed npm scripts:

| App | Script | Runs |
|---|---|---|
| backend | `dev` | Watch mode TypeScript server (for example `tsx watch src/server.ts`) |
| backend | `build` | `tsc` to `dist/` |
| backend | `start` | `node dist/server.js` |
| backend | `test` | `vitest run` with `NODE_ENV=test` |
| backend | `test:coverage` | `vitest run --coverage` |
| backend | `lint`, `typecheck` | ESLint; `tsc --noEmit` |
| backend | `prisma.seed` (package.json key) | `tsx prisma/seed.ts` |
| backend | `db:e2e-reset` | With `backend/.env.test`: `prisma migrate deploy`, truncate all tables, seed, add the E2E fixtures (DEC-063); called by Playwright global setup |
| backend | `start:e2e` | Start the API with `backend/.env.test` on port 4000 for Playwright's `webServer` (DEC-063) |
| frontend | `dev` | `vite` (port 5173, proxy `/api` to `http://localhost:4000`) |
| frontend | `build` | `tsc -b && vite build` to `dist/` |
| frontend | `preview` | `vite preview` (port 4173) |
| frontend | `test`, `test:coverage` | `vitest run` (React Testing Library) |
| frontend | `e2e` | `playwright test` |
| frontend | `lint`, `typecheck` | ESLint; `tsc --noEmit` |

Proposed Vite proxy (in `frontend/vite.config.ts`):

```ts
server: {
  port: 5173,
  proxy: { '/api': 'http://localhost:4000' },
},
```

---

## 5. Seed data

`backend/prisma/seed.ts`:

- Fails with a clear message if `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing (DEC-031).
- Creates (or updates) the admin user with role `ADMIN`; the password is hashed with bcryptjs cost 12 (DEC-028).
- Creates demo events in the future across categories, so the events grid, filters and "Load more" have data. Exact demo content is defined at implementation time.
- Is safe to run more than once (idempotent on admin email and event code).

---

## 6. Test database preparation

The test database `event_booking_test` is created by the init SQL (section 2). Its schema is kept current by applying migrations before the API tests run. Proposed: a Vitest global setup in `backend/tests/helpers/` loads `backend/.env.test` (its own `DATABASE_URL`, DEC-060) and runs `prisma migrate deploy`, and the test environment (`NODE_ENV=test`) makes the app use the test database, bcrypt cost 4 and no rate limiting ([TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md)). Tables are truncated between tests (DEC-043). E2E also uses the test database: Playwright global setup resets it (migrations applied, tables emptied) and seeds it before the flows run (DEC-060). The dev database is never touched by tests.

---

## 7. Running tests

Postgres must be running (`docker compose up -d`).

| What | Command (run from) | Notes |
|---|---|---|
| Backend unit + API integration tests | `npm test` (`backend/`) | Supertest against the real test DB; API test files run sequentially (DEC-043); includes the concurrency tests (20 parallel bookings vs 5 seats) |
| Backend coverage | `npm run test:coverage` (`backend/`) | Target ≥ 90% lines on services and middleware, as a guide (DEC-044); HTML output in `backend/coverage/` (git-ignored) |
| Frontend component tests | `npm test` (`frontend/`) | React Testing Library |
| Frontend coverage | `npm run test:coverage` (`frontend/`) | Output in `frontend/coverage/` (git-ignored) |
| E2E (one-time setup) | `npx playwright install chromium` (`frontend/`) | Downloads the browser used by Playwright |
| E2E | `npm run e2e` (`frontend/`) | Three flows (DEC-045): register → book → cancel; admin create → add seats → delete; sold-out event shows disabled Book. Playwright global setup runs `npm --prefix ../backend run db:e2e-reset` to reset and seed the test database (DEC-060, DEC-063); `webServer` starts the API with `start:e2e` (4000) and Vite (5173) |
| Single file / watch | `npx vitest tests/bookings.test.ts` (`backend/`) | Useful during the red step |

### 7.1 Generating `docs/TEST-REPORT.md` (DEL-03)

The report is generated from real runs, never written by hand (DEC-044). Proposed approach:

1. Run each suite with a machine-readable reporter in addition to the console one:
   - backend and frontend: `vitest run --coverage --reporter=default --reporter=json --outputFile=<app>/reports/vitest.json` with coverage reporters `text`, `html` and `json-summary`;
   - E2E: `playwright test --reporter=list,json` with the JSON written to `frontend/reports/playwright.json`.
2. A small Node script, `scripts/generate-test-report.mjs` (DEC-062), reads those JSON files and `coverage/coverage-summary.json` and writes `docs/TEST-REPORT.md` with: date and commit hash of the run, Node version, per-suite totals (passed, failed, skipped, duration), the list of test names grouped by file, and the coverage table (lines, branches, functions, statements) per app.
3. A root script (proposed `npm run test:report`) runs steps 1 and 2 in order.
4. Commit the regenerated report as `docs(test-report): regenerate from test run at <short-sha>`.

`reports/` folders are git-ignored; only `docs/TEST-REPORT.md` is committed.

---

## 8. Production build (local)

```bash
# backend/
npm ci
npx prisma generate
npm run build
NODE_ENV=production npx prisma migrate deploy
NODE_ENV=production npm start          # serves the API on $PORT

# frontend/
npm ci
VITE_API_URL=<api-origin> npm run build        # empty when served behind the same origin
npm run preview                                # http://localhost:4173 to check the build
```

In production the API requires all backend env vars from section 3.1 (a strong `JWT_SECRET`, `FRONTEND_ORIGIN` set to the real SPA origin). `pino-http` logs are structured JSON with redaction (DEC-047).

---

## 9. Ports and URLs (DEC-060)

| Service | URL |
|---|---|
| SPA (dev) | http://localhost:5173 |
| SPA (preview of production build) | http://localhost:4173 |
| API | http://localhost:4000/api |
| Health check | http://localhost:4000/api/health |
| Postgres | localhost:5432, databases `event_booking` (dev) and `event_booking_test` (test) |

If the preview build on port 4173 is used against the local API, `FRONTEND_ORIGIN` must be `http://localhost:4173` for that run (CORS allowlist has one origin).

---

## 10. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `docker compose up` fails: port 5432 already allocated | Another Postgres (or container) uses 5432 | Stop it, or set `POSTGRES_PORT=5433` before `docker compose up -d` and change the port in `DATABASE_URL` in both `backend/.env` and `backend/.env.test` |
| API fails with `EADDRINUSE :4000` | Another process on 4000 | Stop it (Windows: `netstat -ano \| findstr :4000`, then end the PID; macOS/Linux: `lsof -i :4000`), or set `PORT` and update the Vite proxy target |
| Vite starts on 5174 instead of 5173 | 5173 in use; Vite picks the next port | Free 5173, or set `FRONTEND_ORIGIN` to the port Vite reports; otherwise CORS fails for direct calls |
| `Can't reach database server` / `ECONNREFUSED 5432` | Container not started or not healthy yet | `docker compose ps`; wait for `healthy`; `docker compose logs db` |
| Tests fail: `database "event_booking_test" does not exist` | Volume was created before the init SQL existed | `docker compose exec db psql -U postgres -c "CREATE DATABASE event_booking_test;"`, or reset with `docker compose down -v` (deletes all local data) then `up -d` |
| `prisma migrate dev` reports drift or asks to reset | Dev DB schema changed outside migrations, or a migration file was edited after being applied | Never edit applied migrations. For local dev data only: `npx prisma migrate reset` (drops and re-creates the dev DB, re-runs seed). Then create a new migration for the intended change |
| Test DB out of date after pulling new migrations | Migrations not applied to the test DB | Re-run the test command (global setup loads `backend/.env.test` and applies migrations) |
| Server exits at start: JWT secret error | `JWT_SECRET` missing or shorter than 32 characters | Set a 32+ character secret in `backend/.env` (DEC-032) |
| Seed fails: missing admin env vars | `ADMIN_EMAIL` / `ADMIN_PASSWORD` not set | Set both in `backend/.env` (DEC-031) |
| Browser shows CORS error | SPA origin not equal to `FRONTEND_ORIGIN`, or the SPA calls `http://localhost:4000` directly instead of `/api` | In dev leave `VITE_API_URL` empty to use the proxy; otherwise make `FRONTEND_ORIGIN` match the exact origin (scheme, host, port, no trailing slash) |
| Every request returns 401 after a while | Token expired (24h, DEC-009) | Log in again; the SPA logs out on any 401 (DEC-041) |
| Login returns 429 | Rate limit, 10 requests/min/IP on `/api/auth/*` (DEC-030) | Wait a minute; the limiter is disabled only when `NODE_ENV=test` |
| Playwright: browser not found | Browsers not installed | `npx playwright install chromium` in `frontend/` |

---

## 11. Deployment (not done, DEC-072)

> **Status: not deployed (DEC-072, supersedes DEC-066).** DEL-05 (live link) is optional and the owner chose to skip it. `render.yaml` and `frontend/vercel.json` are committed and follow this section, but have never been deployed or tested. No live URL exists. On Render's free plan the start command runs `prisma migrate deploy`, then the idempotent seed, then the server, because the free plan has no shell or pre-deploy step.

```mermaid
flowchart LR
    U[Browser] --> V[Vercel: SPA static build]
    U -->|HTTPS /api calls to VITE_API_URL| R[Render web service: Express API]
    R -->|internal DATABASE_URL| P[(Render Postgres 16)]
```

### 11.1 API on Render

| Setting | Value |
|---|---|
| Service type | Web service, Node runtime, root directory `backend` |
| Build command | `npm ci && npx prisma generate && npm run build` |
| Migrations on release | `npx prisma migrate deploy` as the pre-deploy command; if the chosen plan has no pre-deploy step, prefix the start command: `npx prisma migrate deploy && npm start` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Database | Render PostgreSQL 16 instance; use its internal connection string |

Environment variables (set in the Render dashboard, never in the repo):

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Render Postgres internal URL |
| `JWT_SECRET` | New random secret, 32+ characters, different from local |
| `FRONTEND_ORIGIN` | The exact Vercel production origin, e.g. `https://<project>.vercel.app` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin credentials for the deployed seed (new values, not the local ones) |
| `PORT` | Provided by Render; the server must read it |
| `TRUST_PROXY` | `1` (one proxy hop) so `express-rate-limit` sees the client IP (DEC-060) |

Seed once after the first deploy from the Render shell: `npx prisma db seed`. `backend/.env.test` is not used in production.

### 11.2 SPA on Vercel

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework preset | Vite |
| Build command / output | `npm run build` / `dist` |
| Environment variable | `VITE_API_URL=https://<render-service>.onrender.com` |
| SPA routing | Rewrite all paths to `index.html` so `/events`, `/bookings`, `/admin/events` load on refresh |

Proposed `frontend/vercel.json`:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

A Content-Security-Policy for the SPA host is defined during deployment in P9 (DEC-060, DEC-066).

### 11.3 Release checklist (when deployment is approved)

1. Deploy the API; confirm `/api/health` returns 200 and migrations ran.
2. Deploy the SPA with `VITE_API_URL`; set `FRONTEND_ORIGIN` on Render to the Vercel origin and redeploy the API.
3. Run the three E2E flows manually against the live URLs.
4. Check free-tier limits of both providers at that time (sleeping services, database expiry) and mention them in the README next to the live link.
5. Add the live URL to the README (DEL-05) only after it works.

---

## Open points

1. **Frontend env var name.** Resolved by DEC-060 (`VITE_API_URL`).
2. **Rate limiting behind a proxy.** Resolved by DEC-060 (`TRUST_PROXY`, default off, `1` on Render).
3. **E2E database.** Resolved by DEC-060 (test database, reset and seeded in Playwright global setup). How the sold-out event for flow 3 is created is specified in [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md).
4. **Test report generator.** Script name resolved by DEC-062 (`scripts/generate-test-report.mjs`). The root `test:report` script and the `reports/` folder remain proposals; a root `package.json` (or running the script with `node` directly) is decided at scaffold time.
5. **Dev runner.** `tsx watch` for `backend` `dev` is a proposal; any equivalent TypeScript watch runner is acceptable.
6. **Local DB credentials in Compose.** The `postgres`/`postgres` local defaults are written into `docker-compose.yml` for zero-setup local use. Confirm this is acceptable, or move them to a git-ignored root `.env` with a committed `.env.example`.
7. **Owner questions.** Deployment (DEC-066) and CI (DEC-067) are decided. Dependency install approval (OQ-03) remains until implementation starts.
8. **Test env template and E2E scripts.** Resolved by DEC-063 (`backend/.env.test.example` committed with a `.gitignore` exception; scripts `db:e2e-reset` and `start:e2e`).
