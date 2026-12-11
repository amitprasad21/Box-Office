# System Architecture

How the Event Ticket Booking System is put together: components, technology stack, backend layers, request pipeline, data flows and cross-cutting concerns.

Related documents:
- Data model, constraints and indexes: [DATABASE-DESIGN.md](./DATABASE-DESIGN.md)
- Decision records with alternatives: [ARCHITECTURE-DECISION-RECORDS.md](./ARCHITECTURE-DECISION-RECORDS.md)
- Endpoint contracts: [../03-backend/API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md)
- Booking and cancellation transactions in detail: [../03-backend/INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md)
- Authentication, authorisation and hardening: [../03-backend/AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md)
- Frontend structure: [../04-frontend/FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md)
- Source requirements and decisions: [../discovery/REQUIREMENTS-REGISTER.md](../discovery/REQUIREMENTS-REGISTER.md), [../discovery/DECISION-LOG.md](../discovery/DECISION-LOG.md)

---

## 1. System context

Three runtime pieces: a React single-page application in the browser, an Express REST API, and a PostgreSQL database. Docker Compose runs only PostgreSQL (development and test databases); the backend and frontend run on the host with `npm run dev` (DEC-052). Deployment is deferred (DEC-066).

```mermaid
flowchart LR
    U([User / Admin]) --> B

    subgraph Browser
        B[React SPA<br/>Vite, React Router,<br/>TanStack Query, Tailwind]
        LS[(localStorage<br/>token + user)]
        B <--> LS
    end

    subgraph Host["Developer machine"]
        V[Vite dev server :5173<br/>proxies /api]
        A[Express API :4000<br/>Node 24, TypeScript<br/>/api/*]
    end

    subgraph DC["Docker Compose"]
        PG[(PostgreSQL 16<br/>dev database)]
        PGT[(PostgreSQL 16<br/>test database)]
    end

    B -- "HTTPS/JSON<br/>Authorization: Bearer JWT" --> V
    V -- "/api/* proxied" --> A
    A -- "Prisma Client<br/>(parameterised SQL)" --> PG
    T[Vitest + Supertest<br/>Playwright E2E] -. "DATABASE_URL from backend/.env.test" .-> PGT
```

| Element | Responsibility | Does not |
|---|---|---|
| React SPA | Renders screens (DEC-036), holds the token, caches server data, maps API errors to UI | Enforce any business rule as the source of truth (server decides; DEC-011, DEC-040) |
| Vite dev proxy | Forwards `/api/*` to the API in development so the SPA and API share an origin (DEC-032) | Exist in production builds |
| Express API | Authentication, authorisation, validation, business rules, transactions | Render HTML or serve the SPA |
| PostgreSQL 16 | Persistence and the last line of defence for invariants (CHECK, UNIQUE, FK; see [DATABASE-DESIGN.md](./DATABASE-DESIGN.md)) | Hold any business logic in triggers or stored procedures |

There are no other systems: no email, payment, file storage or cache (scope in [../discovery/DISCOVERY-LOG.md](../discovery/DISCOVERY-LOG.md), Phase A).

---

## 2. Technology stack

Versions: only major lines we are certain of are stated. Exact versions are pinned by each app's `package-lock.json` at implementation time.

### Backend

| Technology | Version line | Purpose | Why chosen | Alternatives rejected | Decision |
|---|---|---|---|---|---|
| Node.js | Node 24 (installed: 24.12) | Runtime | Already on the machine; current LTS line | n/a | DEC-007 |
| TypeScript | Latest stable at implementation time, `strict` | Type safety for API, services and tests | Required option in the PDF; catches shape errors between layers | Plain JavaScript | DEC-007, DEC-048 |
| Express | Express 5 | HTTP routing and middleware | ~12 endpoints; no framework magic; layering visible in our own code. Express 5 forwards rejected promises from async handlers to the error handler, so no async wrapper is needed | NestJS (decorators/DI container are ceremony at this size) | DEC-007 |
| PostgreSQL | PostgreSQL 16 | Relational store | Transactions, CHECK constraints, `timestamptz`, row-level locking on `UPDATE` | MongoDB, SQLite | DEC-008 |
| Prisma | Latest stable at implementation time | Schema, migrations, typed client | Typed queries, migrations, `updateMany` with conditions for atomic inventory, `$transaction` | Drizzle, raw `pg` | DEC-008 |
| Zod | Latest stable at implementation time | Request validation (body, query, params) and env validation | Strict schemas reject unknown fields; inferred TS types; field-level error details | Joi, express-validator, hand-written checks | DEC-011, DEC-032 |
| jsonwebtoken | Latest stable at implementation time | Sign/verify HS256 JWT, payload `{ sub }`, 24h | Standard, minimal | Session cookies | DEC-009, DEC-032 |
| bcryptjs | Latest stable at implementation time | Password hashing, cost 12 (4 in test, DEC-060) | Pure JS, no native build on Windows/hosts | argon2, native bcrypt | DEC-028 |
| helmet | Latest stable at implementation time | Security headers | One line, sensible defaults | Manual headers | DEC-032 |
| cors | Latest stable at implementation time | Allowlist `FRONTEND_ORIGIN` | Simple allowlist | Wildcard origin | DEC-032 |
| express-rate-limit | Latest stable at implementation time | 10 req/min/IP on `/api/auth/*` | Cheap brute-force protection | None / reverse-proxy limiting | DEC-030 |
| pino-http | Latest stable at implementation time | Structured request logs with redaction | Small, fast, built-in `redact` | morgan (no structured redaction), winston | DEC-047 |

### Frontend

| Technology | Version line | Purpose | Why chosen | Alternatives rejected | Decision |
|---|---|---|---|---|---|
| React | React 19 | UI | Required by the PDF (REQ-16) | n/a | DEC-010 |
| Vite | Latest stable at implementation time | Dev server, proxy, build | Fast, native TS, shares config with Vitest | Create React App, Next.js (no SSR need) | DEC-010, DEC-011 |
| TypeScript | Latest stable at implementation time, `strict` | Types for API shapes and components | Same language as backend | JavaScript | DEC-048 |
| Tailwind CSS | Tailwind CSS 4 | Styling and design tokens | Required by the PDF (REQ-16) | n/a | DEC-033 |
| React Router | Latest stable at implementation time | Routes and guards (`RequireAuth`, `RequireAdmin`) | Standard SPA routing | TanStack Router | DEC-041 |
| TanStack Query | Latest stable at implementation time | Server-state cache, loading/error states, invalidation | Removes hand-written fetch/loading/refetch code | Plain `fetch` + `useEffect`, Redux, Zustand | DEC-010 |
| Native `<dialog>` | Browser built-in | Booking, create/edit, add-seats, confirm dialogs | Focus trap, Escape, `::backdrop` for free | Headless UI libraries | DEC-039 |
| CSS transitions | Browser built-in | Motion using transitions.dev patterns and tokens | Zero dependencies, honours `prefers-reduced-motion` | GSAP, React Bits | DEC-037 |

### Testing and tooling

| Technology | Version line | Purpose | Why chosen | Alternatives rejected | Decision |
|---|---|---|---|---|---|
| Vitest | Latest stable at implementation time | Unit and API test runner, coverage | Native to Vite/TS, one runner for both apps | Jest | DEC-011, DEC-044 |
| Supertest | Latest stable at implementation time | HTTP-level API tests against `app` (no listening port) | Exercises the full middleware pipeline | Calling controllers directly | DEC-011 |
| React Testing Library | Latest stable at implementation time | Component tests by role/label | Tests behaviour, not implementation | Enzyme | DEC-011 |
| Playwright | Latest stable at implementation time | 3 E2E flows | Reliable cross-browser automation | Cypress | DEC-045 |
| ESLint + Prettier | Latest stable at implementation time | Lint and format | Consistency | n/a | DEC-048 |
| Docker Compose | Installed: Docker 28.4 | Runs PostgreSQL (dev + test) | Postgres is not installed locally | Local Postgres install | DEC-052 |

---

## 3. Backend architecture

### 3.1 Layers

Requests flow strictly downward: **routes → controllers → services → Prisma client** (DEC-007, DEC-046). There is no repository layer; services use the Prisma client directly.

```mermaid
flowchart TB
    R["Routes<br/>*.routes.ts"] --> M["Route middleware<br/>authenticate, requireAdmin, validate"]
    M --> C["Controllers<br/>*.controller.ts"]
    C --> S["Services<br/>*.service.ts"]
    S --> P["Prisma client<br/>src/db/prisma.ts"]
    P --> DB[(PostgreSQL)]
    S -. "throws AppError" .-> EH["errorHandler"]
    M -. "throws AppError / ZodError" .-> EH
```

| Layer | Files | Responsibilities | Must NOT |
|---|---|---|---|
| Routes | `src/modules/*/*.routes.ts` | Map method + path to a middleware chain and controller function; declare `/api/events/search` before `/api/events/:id` (DEC-027); attach `authenticate`, `requireAdmin`, `validate(schema)` in the order 401 → 403 → 400 | Contain logic, touch `req.body` contents, call Prisma |
| Middleware | `src/middleware/*.ts` | Cross-cutting request checks: identity (`authenticate`), role (`requireAdmin`), shape (`validate`), rate limit, error formatting | Know about events or bookings rules |
| Controllers | `src/modules/*/*.controller.ts` | Read already-validated input (`req.body`, `req.query`, `req.params`, `req.user`), call one service function, choose the status code (200/201/204), shape the response (e.g. `{ items }`, `{ token, user }`) | Contain business rules, open transactions, call Prisma, catch errors to hide them |
| Services | `src/modules/*/*.service.ts` | All business rules and data access: conditional atomic updates, transactions, diagnosing zero-row updates into `NOT_FOUND` / `EVENT_STARTED` / `INSUFFICIENT_SEATS` / `ALREADY_CANCELLED`, ownership checks, password hashing, token signing, mapping DB rows to API shapes (never returning `passwordHash`) | Read `req`/`res`, know HTTP status codes directly (they throw `AppError` with a code), log request data |
| Schemas | `src/modules/*/*.schemas.ts` | Zod `.strict()` schemas for body, query and params; normalisation (trim, uppercase `code`, lowercase `email`); inferred input types | Query the database (uniqueness is enforced by the DB, not by Zod) |
| Prisma client | `src/db/prisma.ts` | Single shared `PrismaClient` instance | Be instantiated anywhere else |

Module ownership:

| Module | Endpoints | Notes |
|---|---|---|
| `auth` | `POST /api/auth/register`, `POST /api/auth/login` | Mounted under `/api/auth` behind the rate limiter |
| `events` | `GET /api/events`, `GET /api/events/search`, `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`, `POST /api/events/:id/book` | The `book` route lives under the `/api/events` URL, so it is declared in `events.routes.ts`, but it calls `bookings.controller` / `bookings.service` because it creates a `Booking` |
| `bookings` | `GET /api/bookings/me`, `POST /api/bookings/:id/cancel` (+ booking creation service) | All seat changes caused by bookings live in `bookings.service` |
| (app) | `GET /api/health` | Runs a trivial DB query; 200 `{ "status": "ok" }` or 503 `{ "status": "unavailable" }` (DEC-058) |

Per-route middleware chains (general check order 401 → 403 → 400 → 404 → 409; documented exceptions for cancel and PUT in DEC-059 and for the add-seats ceiling in DEC-063):

| Route | Chain |
|---|---|
| `POST /api/auth/register`, `/login` | `validate(body)` → controller |
| `GET /api/events` | `authenticate` → `includePast` admin check (403 only when `includePast=true` from a non-admin; `includePast=false` is accepted, DEC-058) → `validate(query)` (strict: unknown params, `pageSize` > 50 → 400) → controller |
| `GET /api/events/search` | `authenticate` → `validate(query)` → controller |
| `POST /api/events` | `authenticate` → `requireAdmin` → `validate(body)` → controller |
| `PUT /api/events/:id` | `authenticate` → `requireAdmin` → `validate(params, body)` → controller (service: 404 → 409 `EVENT_STARTED` → 400 past `startsAt` → 409 `EVENT_CODE_TAKEN`, DEC-059) |
| `DELETE /api/events/:id` | `authenticate` → `requireAdmin` → `validate(params)` → controller |
| `POST /api/events/:id/add-seats` | `authenticate` → `requireAdmin` → `validate(params, body)` → controller (service: 404 → 409 `EVENT_STARTED` → 400 capacity ceiling, enforced in the conditional update, DEC-063) |
| `POST /api/events/:id/book` | `authenticate` → `validate(params, body)` → controller |
| `GET /api/bookings/me` | `authenticate` → controller |
| `POST /api/bookings/:id/cancel` | `authenticate` → `validate(params, body)` (body absent or `{}`; any field → 400, DEC-063) → controller (service checks 404, then 403 owner, then 409; DEC-059) |

### 3.2 Middleware pipeline

Application-level middleware is registered by `createApp(options)` in `src/app.ts` in this exact order. The factory takes `{ rateLimit?: boolean }` (default: on, except off when `NODE_ENV=test`) so one test can build an app with the limiter enabled (DEC-063). `app.set('trust proxy', 1)` is applied first only when `TRUST_PROXY` is set (default off; `1` behind Render), so the rate limiter keys on the real client IP (DEC-060). `src/server.ts` only calls `createApp()` and `listen(env.PORT)` (4000 by default), so Supertest can use an app built by the factory without a port.

```mermaid
flowchart TB
    IN([Incoming request]) --> H["1. helmet()<br/>security headers"]
    H --> CO["2. cors({ origin: FRONTEND_ORIGIN })"]
    CO --> J["3. express.json({ limit: '100kb' })<br/>malformed or oversized → 400"]
    J --> L["4. pino-http<br/>req.log, redaction; silent in test"]
    L --> RL{"5. path starts with /api/auth?"}
    RL -- yes --> RLM["express-rate-limit<br/>10 req/min/IP (off in test)<br/>→ 429 RATE_LIMITED"]
    RL -- no --> RT
    RLM --> RT["6. Routers<br/>/api/health, /api/auth,<br/>/api/events, /api/bookings"]
    RT --> NF["7. 404 handler<br/>unmatched route → NOT_FOUND"]
    RT -. "thrown / rejected error" .-> EH
    NF --> EH["8. errorHandler<br/>maps error → envelope"]
    EH --> OUT([JSON response])
```

Notes:
- `express.json` errors (malformed JSON) happen before `pino-http` runs, so `errorHandler` logs with `req.log` when present and falls back to the base logger.
- The rate limiter's `handler` option returns the standard envelope `{ "error": { "code": "RATE_LIMITED", ... } }` with status 429 (DEC-030).
- Unknown routes return 404 `NOT_FOUND` in the standard envelope, never Express's default HTML page (DEC-058).
- Bodies over 100 kB are rejected by `express.json` with an `entity.too.large` error, which `errorHandler` maps to 400 `VALIDATION_ERROR`, not 413 (DEC-058).

### 3.3 Errors: `AppError` and the error handler

Services and middleware signal expected failures by throwing `AppError`. Only `errorHandler` writes error responses, so the envelope `{ "error": { "code", "message", "details"? } }` is produced in one place (DEC-023).

```ts
// src/errors/AppError.ts
export type ErrorCode =
  | 'VALIDATION_ERROR' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND'
  | 'EVENT_CODE_TAKEN' | 'EMAIL_TAKEN' | 'INSUFFICIENT_SEATS' | 'EVENT_STARTED'
  | 'ALREADY_CANCELLED' | 'RATE_LIMITED' | 'INTERNAL_ERROR';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404,
  EVENT_CODE_TAKEN: 409, EMAIL_TAKEN: 409, INSUFFICIENT_SEATS: 409, EVENT_STARTED: 409,
  ALREADY_CANCELLED: 409, RATE_LIMITED: 429, INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: { field: string; message: string }[],
  ) {
    super(message);
    this.status = STATUS[code];
  }
}
```

Error-handler mapping (`src/middleware/errorHandler.ts`):

| Error caught | Response | Logged as |
|---|---|---|
| `AppError` | `status` from the code; `{ code, message, details? }` | `info` for 4xx |
| `ZodError` (from `validate` or a schema parse) | 400 `VALIDATION_ERROR`, `details = issues.map(i => ({ field: i.path.join('.'), message: i.message }))` | `info` |
| `express.json` syntax error (`type === 'entity.parse.failed'`) | 400 `VALIDATION_ERROR`, message "Request body is not valid JSON." | `info` |
| `express.json` size error (`type === 'entity.too.large'`, body > 100 kB) | 400 `VALIDATION_ERROR` (DEC-058) | `info` |
| Prisma `PrismaClientKnownRequestError` code `P2002` whose `meta.target` refers to `code` | 409 `EVENT_CODE_TAKEN` (BR-01) | `info` |
| Prisma `P2002` whose `meta.target` refers to `email` | 409 `EMAIL_TAKEN` (DEC-022) | `info` |
| Anything else (incl. P2002 on an unexpected target) | 500 `INTERNAL_ERROR`, generic message "Something went wrong." with no stack or internal detail | `error` with stack (DEC-032) |

Why P2002 is mapped centrally rather than pre-checked: a "SELECT then INSERT" uniqueness check races with a concurrent insert; the unique index is the only reliable guard, so we let the insert fail and translate the error.

### 3.4 Configuration loading and validation

`src/config/env.ts` parses `process.env` with a Zod schema once, at import time, and exports a typed, frozen `env` object. If parsing fails the process prints which variables are invalid (never their values) and exits with a non-zero code before the server listens (DEC-032).

| Variable | Rule | Used by |
|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production`, default `development` | Logging level, rate limiter, bcrypt cost (12, or 4 in test) |
| `PORT` | integer, default `4000` (DEC-060) | `server.ts` |
| `DATABASE_URL` | required URL | Prisma. Tests load `backend/.env.test`, whose own `DATABASE_URL` points at the test database; there is no `TEST_DATABASE_URL` (DEC-060) |
| `TRUST_PROXY` | optional, default off; `1` behind a single proxy such as Render | Express `trust proxy` for rate limiting (DEC-060) |
| `JWT_SECRET` | string, length ≥ 32 | `auth.service`, `authenticate` |
| `FRONTEND_ORIGIN` | URL | `cors` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | required by `prisma/seed.ts` only; seed fails if missing (DEC-031) | Seed |

Rules: no other file reads `process.env`; `.env` and `.env.test` are git-ignored; `.env.example` and `backend/.env.test.example` with placeholders are committed (DEC-032, DEC-063). Values derived from `NODE_ENV` (bcrypt cost, rate-limit enabled, pino level) are computed in `env.ts` so the rest of the code reads intent, not environment names.

### 3.5 Module layout

```
backend/
├── src/
│   ├── app.ts                  # createApp({ rateLimit }) builds the Express app, middleware order (3.2)
│   ├── server.ts               # createApp().listen(env.PORT)
│   ├── config/env.ts           # Zod-validated env (3.4)
│   ├── db/prisma.ts            # single PrismaClient
│   ├── errors/AppError.ts
│   ├── middleware/
│   │   ├── authenticate.ts     # Bearer → verify JWT → load user by id → req.user
│   │   ├── requireAdmin.ts     # req.user.role === 'ADMIN' else 403
│   │   ├── validate.ts         # validate({ body?, query?, params? }) with Zod
│   │   ├── rateLimit.ts        # /api/auth limiter
│   │   └── errorHandler.ts     # envelope + mapping (3.3)
│   └── modules/
│       ├── auth/      auth.routes.ts  auth.controller.ts  auth.service.ts  auth.schemas.ts
│       ├── events/    events.routes.ts events.controller.ts events.service.ts events.schemas.ts
│       └── bookings/  bookings.routes.ts bookings.controller.ts bookings.service.ts bookings.schemas.ts
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                 # admin from ADMIN_EMAIL/ADMIN_PASSWORD + demo events
└── tests/
    ├── auth.test.ts  events.test.ts  bookings.test.ts  ...
    └── helpers/                # truncate tables, create users/events, sign tokens
```

### 3.6 SOLID, concretely

| Principle | Where it shows up | Where we deliberately stop |
|---|---|---|
| Single Responsibility | Each layer has one reason to change (3.1): routes change when URLs change, schemas when input rules change, services when business rules change, `errorHandler` when the error format changes. `authenticate` only establishes identity; `requireAdmin` only checks role. | Not one class per use case; a service module groups related functions (`events.service`: list, search, create, update, softDelete, addSeats). |
| Open/Closed | New error types are added by extending `ErrorCode` and the status map; `errorHandler` does not change per endpoint. `validate` accepts any Zod schema. | No plugin systems or strategy registries for ~12 endpoints. |
| Liskov Substitution | Little inheritance exists; `AppError extends Error` and is usable anywhere an `Error` is. | No class hierarchies for domain objects. |
| Interface Segregation | Controllers receive only typed, validated inputs (`z.infer<typeof schema>`), not the whole `req`, when calling services. Services return API-shaped objects, not Prisma rows with `passwordHash`. | No interface per service. |
| Dependency Inversion | Applied where it pays off: configuration is injected through the typed `env` module (tests set `NODE_ENV=test` and a test DB); time-dependent rules compare against one DB time per transaction (`SELECT now()`, DEC-056) rather than scattered `Date.now()` calls. | **Prisma is not hidden behind interfaces or injected repositories** (DEC-046): Prisma Client already is a typed data-access abstraction; our correctness depends on Postgres-specific behaviour (row locks during conditional `UPDATE`, CHECK constraints, unique index errors) that a mock repository cannot reproduce; and our tests run against a real database (DEC-043), so the main benefit of injecting a fake (fast DB-free unit tests) is not one we want. Adding an interface layer would double the files and hide the transactions reviewers need to see. |

---

## 4. Data flows

All flows share the same front half: a component calls a TanStack Query hook, the hook calls `lib/api.ts`, and `api.ts` adds `Authorization: Bearer <token>`, sends JSON, and converts any non-2xx response into a typed `ApiError { status, code, message, details }`. A 401 from any call except the login form's own clears the stored session (`auth.token`, `auth.user`) and redirects to `/login` (DEC-041, DEC-060, DEC-061).

### 4.1 Login

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant F as LoginForm
    participant Q as TanStack Query<br/>(useMutation)
    participant API as lib/api.ts
    participant X as Express<br/>(rate limit → validate)
    participant S as auth.service
    participant P as Prisma
    participant DB as PostgreSQL
    participant AC as AuthContext

    U->>F: email + password, submit
    F->>Q: mutate({ email, password })
    Q->>API: POST /api/auth/login
    API->>X: JSON body (no token)
    X->>X: rate limit 10/min/IP (429 RATE_LIMITED)
    X->>X: Zod strict schema, lowercase email (400)
    X->>S: login(email, password)
    S->>P: user.findUnique({ where: { email } })
    P->>DB: SELECT ... WHERE email = $1
    DB-->>S: user row or null
    S->>S: bcrypt.compare against the user's hash, or a dummy hash on miss (equal timing, DEC-060); miss or mismatch → 401 "Invalid email or password."
    S->>S: jwt.sign({ sub: user.id }, JWT_SECRET, HS256, 24h)
    S-->>X: { token, user }
    X-->>API: 200 { token, user }
    API-->>Q: data
    Q->>AC: onSuccess: setSession(token, user) → localStorage
    AC-->>U: navigate to /events (or /admin/events link shown for ADMIN)
```

Register follows the same path to `POST /api/auth/register` with 201, `role` always `USER`, `EMAIL_TAKEN` on P2002 (DEC-002, DEC-025).

### 4.2 List and search events (authenticated request)

```mermaid
sequenceDiagram
    autonumber
    participant EP as EventsPage / FilterBar
    participant Q as TanStack Query<br/>key ['events', filters]
    participant API as lib/api.ts
    participant X as Express
    participant AU as authenticate
    participant S as events.service
    participant P as Prisma
    participant DB as PostgreSQL

    EP->>Q: filters changed (or first render)
    Q->>API: no filter set: GET /api/events?page=1&pageSize=12<br/>any filter set: GET /api/events/search?name=..&category=.. (DEC-061)
    API->>X: Authorization: Bearer token
    X->>AU: verify JWT (401 on missing/invalid/expired)
    AU->>P: user.findUnique({ where: { id: sub } })
    P->>DB: SELECT by PK
    DB-->>AU: user (none → 401)
    AU->>X: req.user = { id, role }
    X->>X: includePast=true by non-admin → 403; strict Zod query (400, e.g. min > max, unknown param)
    X->>S: list / search(filters, page, pageSize)
    S->>P: now = $queryRaw SELECT now() (DEC-056)
    S->>P: $transaction([event.findMany(where deletedAt null, startsAt > now, filters, orderBy startsAt asc, skip/take), event.count(same where)])
    P->>DB: SELECT ... ; SELECT count(*) ...
    DB-->>S: rows, total
    S-->>X: { items, page, pageSize, total }
    X-->>API: 200 page
    API-->>Q: cache under ['events', filters]
    Q-->>EP: render cards; "Load more" requests page + 1
```

Every authenticated request performs the user lookup shown in steps 4–7 (DEC-029); later diagrams abbreviate it as "authenticate".

### 4.3 Book tickets (high level)

The transaction is specified step by step, with concurrency analysis, in [../03-backend/INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md).

```mermaid
sequenceDiagram
    autonumber
    participant D as BookingDialog
    participant Q as TanStack Query<br/>(useMutation)
    participant API as lib/api.ts
    participant X as Express<br/>(authenticate → validate)
    participant S as bookings.service
    participant P as Prisma
    participant DB as PostgreSQL

    D->>Q: mutate({ eventId, tickets })
    Q->>API: POST /api/events/:id/book { tickets }
    API->>X: Bearer token
    X->>X: 401 / 400 (UUID, tickets integer ≥ 1)
    X->>S: bookTickets(userId, eventId, tickets)
    S->>P: $transaction
    P->>DB: SELECT now() (DB clock, once per transaction, DEC-056)
    P->>DB: UPDATE events SET seatsAvailable -= n WHERE id AND deletedAt IS NULL AND startsAt > now AND seatsAvailable >= n
    alt 1 row updated
        P->>DB: INSERT booking (unitPriceCents = ticketPriceCents, totalPriceCents BIGINT = unit × n, CONFIRMED)
        DB-->>S: COMMIT
        S-->>X: booking
        X-->>API: 201 booking
        API-->>Q: onSuccess
        Q->>Q: invalidate ['events'] and ['bookings','me']
        Q-->>D: success state (ticket-stub check)
    else 0 rows updated
        S->>P: diagnose: event missing/deleted → 404, started → 409 EVENT_STARTED, else 409 INSUFFICIENT_SEATS
        DB-->>S: ROLLBACK (seats unchanged, BR-02)
        X-->>API: 404 / 409 envelope
        API-->>D: error message in dialog
    end
```

### 4.4 Cancel booking

```mermaid
sequenceDiagram
    autonumber
    participant B as MyBookingsPage<br/>(confirm dialog)
    participant Q as TanStack Query<br/>(useMutation)
    participant API as lib/api.ts
    participant X as Express<br/>(authenticate → validate)
    participant S as bookings.service
    participant P as Prisma
    participant DB as PostgreSQL

    B->>Q: mutate(bookingId)
    Q->>API: POST /api/bookings/:id/cancel
    API->>X: Bearer token
    X->>X: 401 / 400 (malformed UUID)
    X->>S: cancelBooking(userId, bookingId)
    S->>P: booking.findUnique({ id })
    alt not found
        S-->>X: 404 NOT_FOUND
    else booking.userId ≠ userId (admins included)
        S-->>X: 403 FORBIDDEN
    else owner
        S->>P: $transaction
        P->>DB: SELECT now() (DEC-056)
        P->>DB: UPDATE events SET seatsAvailable = seatsAvailable WHERE id = booking.eventId (no-op: lock event row first)
        P->>DB: UPDATE bookings SET status = CANCELLED, cancelledAt = now WHERE id AND status = CONFIRMED AND event.startsAt > now
        alt 1 row
            P->>DB: UPDATE events SET seatsAvailable += tickets WHERE id = booking.eventId
            DB-->>S: COMMIT
            S-->>X: booking (CANCELLED)
            X-->>API: 200 booking
            API-->>Q: onSuccess
            Q->>Q: invalidate ['bookings','me'] and ['events']
            Q-->>B: row shows Cancelled, toast
        else 0 rows
            S-->>X: diagnose → 409 ALREADY_CANCELLED or 409 EVENT_STARTED (rollback)
            X-->>API: 409 envelope
            API-->>B: error toast
        end
    end
```

### 4.5 Admin creates an event

```mermaid
sequenceDiagram
    autonumber
    participant A as AdminEventsPage<br/>(create dialog)
    participant Q as TanStack Query<br/>(useMutation)
    participant API as lib/api.ts
    participant X as Express<br/>(authenticate → requireAdmin → validate)
    participant S as events.service
    participant P as Prisma
    participant DB as PostgreSQL

    A->>Q: mutate(formValues)
    Q->>API: POST /api/events { code, name, venue, category, startsAt, ticketPriceCents, capacity, description?, imageUrl? }
    API->>X: Bearer token
    X->>X: 401 → 403 (role from DB) → 400 (strict schema; code trimmed + uppercased; startsAt in future)
    X->>S: createEvent(input)
    S->>P: event.create({ ...input, seatsAvailable: capacity })
    P->>DB: INSERT events
    alt unique violation on code (P2002)
        DB-->>X: error → errorHandler → 409 EVENT_CODE_TAKEN
        X-->>API: 409 envelope
        API-->>A: field error shown on Code input
    else success
        DB-->>S: row
        S-->>X: event
        X-->>API: 201 event
        API-->>Q: onSuccess
        Q->>Q: invalidate ['events']
        Q-->>A: close dialog, toast, table refetches
    end
```

Update, delete and add-seats follow the same shape; their rules (EVENT_STARTED; PUT as full replacement, DEC-058; soft delete cancelling confirmed bookings only for upcoming events, codes stay reserved, DEC-057; atomic capacity + seatsAvailable increment with total capacity ≤ 100,000, DEC-055) are in [../03-backend/BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) and [../03-backend/INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md).

---

## 5. Frontend architecture (summary)

Full detail: [../04-frontend/FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md).

| Concern | Approach | Decision |
|---|---|---|
| Structure | `features/auth`, `features/events`, `features/bookings`, `features/admin`; shared `components/ui` (Button, Input, Select, Dialog, Badge, Toast, Skeleton); no component library | DEC-038 |
| Routing | `/login`, `/events`, `/bookings`, `/admin/events`; `/` → `/events`; `RequireAuth`, `RequireAdmin` | DEC-036, DEC-041 |
| Session | `AuthContext` holds token + user, persisted in `localStorage` keys `auth.token` / `auth.user`; any 401 (except the login form's own) → logout → `/login` | DEC-009, DEC-041, DEC-060, DEC-061 |
| Server state | TanStack Query; keys `['events', filters]`, `['bookings','me']`; book/cancel and event delete invalidate both; other admin mutations invalidate `['events']`; events page uses `GET /api/events` without filters and `/search` with any filter | DEC-010, DEC-061 |
| HTTP | `lib/api.ts` fetch wrapper: base URL from `VITE_API_URL` (relative `/api` through the Vite proxy when unset), Bearer header, JSON, parses the error envelope into `ApiError` | DEC-038, DEC-060 |
| Forms | Controlled inputs + HTML validation attributes; server `details` mapped onto fields | DEC-040 |
| Dialogs | Native `<dialog>` + `showModal()` | DEC-039 |
| Visual / motion | "Box Office Editorial", light only; CSS transitions only, `prefers-reduced-motion` honoured | DEC-033, DEC-034, DEC-037 |
| Derived UI rules | Book button disabled with "Sold out" (`seatsAvailable === 0`) or "Started" (`startsAt <= now`; "Started" wins when both apply, DEC-061); Cancel shown only for `CONFIRMED` bookings whose event has not started and is not deleted. The server re-checks all of these. | REQ-20, REQ-21 |

---

## 6. Cross-cutting concerns

### 6.1 Logging (DEC-047)

| Rule | Implementation |
|---|---|
| Structured request logs | `pino-http`: one JSON line per request with method, URL, status, response time, `req.user.id` when authenticated |
| Redaction | `redact` paths for `req.headers.authorization`, any `password`, any `token` field; request bodies are not logged |
| Errors | 4xx at `info`/`warn` without stack; 500 at `error` with stack, response body stays generic (DEC-032) |
| Tests | Logger level `silent` when `NODE_ENV=test` |
| Never logged | Passwords, password hashes, JWTs, `Authorization` header, `JWT_SECRET`, `DATABASE_URL` |

### 6.2 Error handling

One envelope for every error (`{ "error": { "code", "message", "details"? } }`, DEC-023), produced only by `errorHandler` (3.3). General check order: 401 → 403 → 400 → 404 → 409, with the cancel and PUT exceptions of DEC-059 and the add-seats ceiling exception of DEC-063. On the frontend, `api.ts` turns the envelope into `ApiError`; components branch on `code` and show their own copy, with the server `message` only as a fallback (DEC-063) (e.g. `INSUFFICIENT_SEATS` in the booking dialog), forms map `details[].field` onto inputs, and a 401 triggers global logout except on the login form (DEC-060).

### 6.3 Configuration

Backend: Zod-validated `env` at startup, fail fast (3.4). Frontend: no secrets; the only env var is `VITE_API_URL` (DEC-060). In development it is unset and the API base is the relative path `/api`, proxied by Vite (port 5173) to the API (port 4000) (DEC-032, DEC-060). SPA CSP is deferred with deployment (DEC-066, DEC-060). `.env` files are git-ignored; `.env.example` committed.

### 6.4 Time handling

| Rule | Detail | Source |
|---|---|---|
| Storage | `startsAt`, `createdAt`, `updatedAt`, `cancelledAt`, `deletedAt` are `timestamptz`, stored in UTC | DEC-017 |
| Transport | ISO 8601 strings in JSON (`2027-03-14T18:30:00.000Z`); `from`/`to` search params ISO 8601, inclusive | DEC-027 |
| Clock source | The database clock. Each service transaction reads it once with parameterless `tx.$queryRaw\`SELECT now()\`` and passes the value into every Prisma filter and timestamp write (`cancelledAt`, `deletedAt`) in that transaction; the API server clock is never used for business rules | DEC-056 |
| "Started" in state-changing operations | Evaluated inside the same conditional statement that changes state (book, cancel, update, add-seats), so the check and the write cannot be separated by a race. Booking: `startsAt > now`; cancellation allowed while `now < startsAt`, no buffer | BR-03, DEC-017, DEC-018, DEC-056 |
| Lock ordering | Every transaction locks the event row before any booking row; cancellation starts with a no-op `UPDATE events SET "seatsAvailable" = "seatsAvailable"` so it cannot deadlock with event delete | DEC-056 |
| "Must be in the future" on create/update | Validation error 400 when `startsAt` (new value) is not after the DB time | DEC-020, DEC-056 |
| Display | Frontend formats in the browser's local time zone with `Intl.DateTimeFormat` | DEC-017 |
| Tests | Events are created relative to "now" (e.g. +1 day, −1 hour) rather than fixed dates, so tests do not expire | DEC-043 |

### 6.5 Money handling (DEC-015)

| Rule | Detail |
|---|---|
| Unit | Integer paise everywhere; currency INR only. `ticketPriceCents`, `unitPriceCents` are `INTEGER`; `totalPriceCents` is `BIGINT` (Prisma `BigInt`), converted with `Number()` in the response mapper and serialised as a JSON number (max 10¹² < 2⁵³) (DEC-055) |
| Validation | `ticketPriceCents` integer 0..10,000,000 (Zod) plus DB CHECK `ticketPriceCents >= 0` |
| Freezing | On booking, `unitPriceCents` copies the current `ticketPriceCents` and `totalPriceCents = unitPriceCents × tickets` is stored; later price edits never change existing bookings (BR-04) |
| Arithmetic | Integer (`BigInt`) multiplication only, in `bookings.service`; no floats, no rounding |
| Search | `minPriceCents` / `maxPriceCents` in paise, inclusive (DEC-022) |
| Display | `lib/format.ts`: `new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)`; admin form converts rupees input to paise before sending |

---

## 7. Repository layout

```
/ (repo root)
├── backend/
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/env.ts
│   │   ├── db/prisma.ts
│   │   ├── errors/AppError.ts
│   │   ├── middleware/{authenticate,requireAdmin,validate,errorHandler,rateLimit}.ts
│   │   └── modules/{auth,events,bookings}/{*.routes,*.controller,*.service,*.schemas}.ts
│   ├── prisma/{schema.prisma, migrations/, seed.ts}
│   └── tests/{auth,events,bookings,...}.test.ts, tests/helpers/
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── routes.tsx
│   │   ├── lib/{api,format}.ts
│   │   ├── auth/AuthContext.tsx
│   │   ├── components/ui/*
│   │   └── features/{auth,events,bookings,admin}/*
│   └── e2e/*.spec.ts
├── docs/
├── prompts/
├── scripts/generate-test-report.mjs  # builds docs/TEST-REPORT.md from real runs (DEC-062)
├── docker-compose.yml          # PostgreSQL 16: dev + test databases
└── README.md
```

---

## Open points

Resolved since the first draft:

1. **Source of "now" in Prisma conditional updates.** Resolved by DEC-056: DB time read once per transaction via `SELECT now()` (section 6.4).
2. **`totalPriceCents` overflow.** Resolved by DEC-055: `BIGINT`, serialised as a JSON number (section 6.5).
3. **Oversized request body.** Resolved by DEC-058: limit 100 kB, over limit → 400 `VALIDATION_ERROR` (section 3.3).
4. **`includePast` from a non-admin.** Resolved by DEC-058: only `includePast=true` → 403; `includePast=false` is accepted; any other value → 400.

Still open:

5. **P2002 target detection.** The shape of `meta.target` (field list vs constraint name) varies across Prisma versions; the mapping must be verified by tests for both `code` and `email` once the Prisma version is pinned.
