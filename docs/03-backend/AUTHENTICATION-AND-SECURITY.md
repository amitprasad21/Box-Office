# Authentication and Security

This document covers how users are authenticated and authorised in the Event Ticket Booking System, and every security requirement the implementation must meet. It merges the planned `AUTHENTICATION-AUTHORIZATION.md` and `SECURITY-REQUIREMENTS.md` into one source.

| Item | Value |
|---|---|
| Source of truth | `Event Ticket Booking System Incubyte Assessment.pdf` (p.1: register, login, token-based auth, admin-only endpoints; p.2: only the booking's user can cancel) |
| Requirements covered | REQ-03, REQ-04, REQ-05, REQ-06, REQ-09, REQ-10, REQ-12, REQ-13, REQ-14, BR-05, REQ-17 |
| Decisions applied | DEC-001, DEC-002, DEC-005, DEC-009, DEC-022, DEC-023, DEC-026, DEC-027, DEC-028, DEC-029, DEC-030, DEC-031, DEC-032, DEC-058, DEC-059, DEC-060, DEC-061 |
| Related documents | [API-SPECIFICATION.md](./API-SPECIFICATION.md), [BUSINESS-RULES.md](./BUSINESS-RULES.md), [SYSTEM-ARCHITECTURE.md](../02-architecture/SYSTEM-ARCHITECTURE.md), [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md), [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md), [DECISION-LOG.md](../discovery/DECISION-LOG.md) |

---

## 1. Authentication design

### 1.1 Overview

| Aspect | Choice | Source |
|---|---|---|
| Identity store | `User` table: `id`, `name`, `email` (unique, lowercase), `passwordHash`, `role` (`USER` \| `ADMIN`) | DEC-017 |
| Password hashing | `bcryptjs`, cost 12 (cost 4 in `NODE_ENV=test`) | DEC-028, DEC-060 |
| Token format | JWT, HS256, signed with `JWT_SECRET`, payload `{ sub }`, `expiresIn: '24h'` | DEC-009, DEC-032 |
| Token transport | `Authorization: Bearer <token>` header | DEC-009 |
| Frontend storage | `localStorage` keys `auth.token` and `auth.user` | DEC-009, DEC-026, DEC-061 |
| Refresh tokens | None | DEC-009 |
| Role source of truth | Database, loaded on every authenticated request | DEC-029 |
| Admin creation | Seed script only, from `ADMIN_EMAIL` / `ADMIN_PASSWORD` | DEC-002, DEC-031 |
| Brute-force control | `express-rate-limit` on `/api/auth/*`, 10 requests/min/IP | DEC-030 |

### 1.2 Registration flow (REQ-03, DEC-002, DEC-022, DEC-025)

Rules:

- Body schema is a strict Zod object: `{ name, email, password }`. `name` 1–100 characters after trimming, `email` a valid address of at most 254 characters, `password` 8–72 UTF-8 bytes (not trimmed; DEC-058). Any other field, including `role`, causes `400 VALIDATION_ERROR` (DEC-032).
- Email is trimmed and lowercased before the uniqueness check and before storage (DEC-017, DEC-058).
- The created user always has `role = USER` (DEC-002). The service never reads a role from the request.
- Duplicate email → `409 EMAIL_TAKEN` (DEC-022).
- Success returns `201 { token, user }` so the user is logged in immediately (DEC-025).

```mermaid
sequenceDiagram
    autonumber
    actor U as Visitor
    participant FE as React SPA
    participant RL as Rate limiter (/api/auth/*)
    participant C as Auth controller
    participant Z as Zod (strict schema)
    participant S as Auth service
    participant DB as PostgreSQL (Prisma)

    U->>FE: Fill registration form
    FE->>RL: POST /api/auth/register { name, email, password }
    alt more than 10 requests in the last minute from this IP
        RL-->>FE: 429 RATE_LIMITED
    else within limit
        RL->>C: forward
        C->>Z: parse body
        alt invalid or unknown field (e.g. role)
            Z-->>FE: 400 VALIDATION_ERROR with details[]
        else valid
            C->>S: register(name, email.toLowerCase(), password)
            S->>S: bcrypt.hash(password, cost 12; 4 in tests)
            S->>DB: user.create({ name, email, passwordHash, role: USER })
            alt unique violation on email
                DB-->>S: P2002
                S-->>FE: 409 EMAIL_TAKEN
            else created
                DB-->>S: user row
                S->>S: jwt.sign({ sub: user.id }, JWT_SECRET, HS256, 24h)
                S-->>FE: 201 { token, user: { id, name, email, role } }
                FE->>FE: store token + user in localStorage
                FE-->>U: redirect to events page
            end
        end
    end
```

The duplicate check relies on the unique index on `email` (Prisma error `P2002`) rather than a "select then insert", so two concurrent registrations with the same email cannot both succeed. A pre-check may be added for clarity, but the unique index remains the guarantee.

Example:

```http
POST /api/auth/register
Content-Type: application/json

{ "name": "Priya Sharma", "email": "Priya.Sharma@example.com", "password": "Monsoon#2027" }
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "token": "<jwt>",
  "user": { "id": "3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34", "name": "Priya Sharma", "email": "priya.sharma@example.com", "role": "USER" }
}
```

### 1.3 Login flow (REQ-04, DEC-022)

Rules:

- Body schema is strict: `{ email, password }`. Login validates only a well-formed email (trimmed, lowercased) and a non-empty password of at most 200 characters; the 8–72-byte password policy applies at registration only, so a policy change never locks out existing users (DEC-063).
- Unknown email and wrong password produce the identical response: `401 UNAUTHENTICATED`, message `"Invalid email or password."` (SEC-02).
- When the email is unknown, the service still runs `bcrypt.compare` against a fixed dummy hash (generated once at startup with the configured cost), so both failure paths take the same time (DEC-060).
- Success returns `200 { token, user }`.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as React SPA
    participant RL as Rate limiter (/api/auth/*)
    participant C as Auth controller
    participant S as Auth service
    participant DB as PostgreSQL (Prisma)

    U->>FE: Submit email + password
    FE->>RL: POST /api/auth/login { email, password }
    alt limit exceeded
        RL-->>FE: 429 RATE_LIMITED
    else within limit
        RL->>C: forward
        C->>C: Zod strict parse (400 VALIDATION_ERROR on failure)
        C->>S: login(email.toLowerCase(), password)
        S->>DB: user.findUnique({ where: { email } })
        alt no such user
            DB-->>S: null
            S->>S: bcrypt.compare(password, DUMMY_HASH) (equal timing)
            S-->>FE: 401 UNAUTHENTICATED "Invalid email or password."
        else user found
            DB-->>S: user (with passwordHash)
            S->>S: bcrypt.compare(password, passwordHash)
            alt mismatch
                S-->>FE: 401 UNAUTHENTICATED "Invalid email or password."
            else match
                S->>S: jwt.sign({ sub: user.id }, JWT_SECRET, HS256, 24h)
                S-->>FE: 200 { token, user: { id, name, email, role } }
                FE->>FE: store token + user in localStorage
                FE-->>U: redirect to events page
            end
        end
    end
```

### 1.4 Password hashing (DEC-028)

| Setting | Value | Reason |
|---|---|---|
| Library | `bcryptjs` | Pure JavaScript: no native build step on Windows or on the deployment host. |
| Cost factor (dev, prod) | 12 | 2^12 rounds. Roughly a few hundred milliseconds per hash on a typical laptop, which is acceptable for a login request and makes offline guessing of a leaked hash expensive. |
| Cost factor (`NODE_ENV=test`) | 4, the minimum `bcryptjs` accepts (DEC-060) | Registration and login run in many API tests; cost 12 in every test would make the suite slow and discourage running it during Red-Green-Refactor. The algorithm and code path are unchanged; only the work factor differs. |
| Stored value | `passwordHash` only (salt is embedded in the bcrypt string) | Plain-text passwords are never stored or logged. |
| Length limits | 8–72 **UTF-8 bytes** at validation (`Buffer.byteLength(password, 'utf8')`); never trimmed | bcrypt only uses the first 72 bytes of input; counting bytes means no part of an accepted password is silently ignored (DEC-022, DEC-058). |

The cost is read from one place (a config module keyed on `NODE_ENV`), so a test cannot accidentally ship to production.

### 1.5 JWT

| Property | Value |
|---|---|
| Algorithm | HS256 (symmetric). `jwt.verify` is called with `{ algorithms: ['HS256'] }` so tokens using `none` or any other algorithm are rejected. |
| Secret | `JWT_SECRET` env var, at least 32 characters. The process refuses to start if it is missing or shorter (SEC-11). |
| Claims | `sub` = user `id` (uuid). `iat` and `exp` are added by `jsonwebtoken`. No `role`, `email` or `name` in the token (DEC-029). |
| Expiry | `24h` (DEC-009). |
| Why no role claim | Role is loaded from the database per request, so a stale or forged role claim has nothing to influence. |

Decoded payload example:

```json
{ "sub": "3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34", "iat": 1797000000, "exp": 1797086400 }
```

### 1.6 Token transport and frontend storage (DEC-009)

- Every protected request carries `Authorization: Bearer <token>`. No cookies are used anywhere.
- After login or registration the SPA stores the token under `auth.token` and the `user` (`{ id, name, email, role }`) under `auth.user` in `localStorage` (DEC-061). The `AuthContext` reads them on startup, so a page refresh keeps the user signed in (DEC-010, DEC-026).
- The API client attaches the header to every request and, on any `401` from a protected endpoint, clears storage and sends the user to the login page (DEC-026). The login form's own `401` (wrong credentials from `POST /api/auth/login`) does **not** trigger this global logout; it is shown as an inline error (DEC-060).
- The stored `user.role` only drives UI (showing admin screens and route guards). It grants nothing: every admin action is re-checked by the server against the database role.

**Accepted trade-off.** A token in `localStorage` can be read by any script running on the page. If the SPA had an XSS bug, an attacker could steal a token valid for up to 24 hours. This was accepted in DEC-009 in exchange for no CSRF handling, no cookie configuration and straightforward testing.

**Mitigations that keep the XSS risk low:**

| Mitigation | Where | Catalogue ID |
|---|---|---|
| React escapes all interpolated text; `dangerouslySetInnerHTML` is not used anywhere | Frontend | SEC-17 |
| `imageUrl` restricted to `http:`/`https:` at the API and rendered only as `<img src>` | Backend + frontend | SEC-17 |
| No user-controlled values passed to `href` without scheme checks; no `eval`/`new Function` | Frontend | SEC-17 |
| `helmet` security headers on API responses | Backend | SEC-10 |
| Token lifetime capped at 24h | Backend | SEC-01 group |
| Deleted users are rejected even with a valid token | Backend | SEC-07 |
| Dependency audit before submission | Both | SEC-16 |

### 1.7 Why no refresh tokens

- The PDF asks only for token-based authentication. A 24-hour access token satisfies it with one code path.
- Refresh tokens need server-side storage, rotation, reuse detection and a refresh endpoint; none of that exists in the canonical API, and adding it would be scope without a requirement.
- Consequence: users sign in again after 24 hours. For a ticket booking demo this is acceptable (DEC-009).

### 1.8 Logout

| Aspect | Behaviour |
|---|---|
| Mechanism | Client side only. The SPA removes `auth.token` and `auth.user` from `localStorage`, clears the TanStack Query cache, and navigates to the login page. |
| Server endpoint | None. There is no `/api/auth/logout` in the canonical API. |
| Server-side revocation | None. There is no token denylist. |
| Consequence | A copied token stays valid until its `exp` (at most 24h), even after the user clicks Logout. |
| Partial mitigation | If the user row is deleted, the next request with that token gets `401` because the middleware loads the user each time (DEC-029). Rotating `JWT_SECRET` invalidates every token at once (an operational emergency lever, not a feature). |

---

## 2. Middleware and authorisation

### 2.1 Request pipeline

```mermaid
flowchart LR
    A[Incoming request] --> B[helmet]
    B --> C[cors allowlist]
    C --> D["express.json (limit 100 kB)"]
    D --> E{path starts with /api/auth?}
    E -- yes --> F[rate limiter 10/min/IP]
    E -- no --> G[router]
    F --> G
    G --> H{protected route?}
    H -- no --> K[controller]
    H -- yes --> I[authenticate]
    I --> J{admin route?}
    J -- yes --> J2[requireAdmin]
    J -- no --> K
    J2 --> K
    K --> L[Zod validation]
    L --> M[service: Prisma client]
    M --> N[response]
    G -. no route matched .-> NF[404 NOT_FOUND]
    I -. error .-> X[error middleware]
    J2 -. error .-> X
    L -. error .-> X
    M -. error .-> X
```

Ordering follows the canonical check order: authentication (401) → authorisation (403) → validation (400) → existence (404) → state conflicts (409). DEC-059 fixes the exceptions: ownership on cancellation (section 2.4) and the PUT order 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (past `startsAt`) → 409 `EVENT_CODE_TAKEN`; DEC-063 adds the add-seats order 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (capacity ceiling) ([API-SPECIFICATION.md §1](./API-SPECIFICATION.md#1-conventions)). A body over 100 kB is rejected by the JSON parser with `400 VALIDATION_ERROR`, and an unmatched `/api` route returns `404 NOT_FOUND` (DEC-058). The rate limiter uses the client IP as resolved by Express `trust proxy`, which is set from `TRUST_PROXY` (section 4, DEC-060).

### 2.2 `authenticate`

Responsibility: turn a Bearer token into `req.user = { id, name, email, role }` from the database, or reject with `401 UNAUTHENTICATED`.

Steps:

1. Read `Authorization`. If missing, or not exactly the scheme `Bearer` followed by one space and a non-empty token → 401.
2. `jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })`. Bad signature, malformed token, wrong algorithm, or expired (`TokenExpiredError`) → 401.
3. Check the payload has a string `sub`. Otherwise → 401.
4. `prisma.user.findUnique({ where: { id: sub }, select: { id, name, email, role } })`. `passwordHash` is never selected here.
5. No row (user deleted) → 401 (DEC-029).
6. Attach the row to `req.user` and call `next()`. The **current** database role is used for all later checks.

```ts
// Sketch only; final code lives in backend/src during Phase I.
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer (\S+)$/.exec(header);
  if (!match) return next(new UnauthenticatedError());

  let payload: JwtPayload;
  try {
    payload = jwt.verify(match[1], config.jwtSecret, { algorithms: ['HS256'] }) as JwtPayload;
  } catch {
    return next(new UnauthenticatedError()); // invalid, tampered or expired: same response
  }
  if (typeof payload.sub !== 'string') return next(new UnauthenticatedError());

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!user) return next(new UnauthenticatedError());

  req.user = user;
  next();
}
```

All 401 cases return the same body shape:

```json
{ "error": { "code": "UNAUTHENTICATED", "message": "Authentication required." } }
```

The middleware 401 message is not part of the contract: the UI shows its own copy mapped from `error.code` (DEC-063). Only the login message is fixed: `"Invalid email or password."`.

### 2.3 `requireAdmin`

Runs after `authenticate`. If `req.user.role !== 'ADMIN'` → `403 FORBIDDEN`. Applied to `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`.

`GET /api/events` is not behind `requireAdmin`; instead the controller (or a small check before validation) returns `403 FORBIDDEN` when `includePast=true` is sent by a non-admin (DEC-021). `includePast=false` is accepted from anyone (DEC-058).

### 2.4 Ownership check for cancellation (REQ-14, BR-05, DEC-032)

`POST /api/bookings/:id/cancel`:

1. `authenticate` (401).
2. Validate `:id` is a UUID and the body is absent or `{}` (any field → 400 `VALIDATION_ERROR`, DEC-063).
3. Load the booking by id. Not found → `404 NOT_FOUND`.
4. If `booking.userId !== req.user.id` → `403 FORBIDDEN`. **Admins are not exempt**: the PDF says only the user who made the booking can cancel it.
5. Proceed to the cancellation transaction (409 `ALREADY_CANCELLED` / `EVENT_STARTED` diagnosis). See [BUSINESS-RULES.md](./BUSINESS-RULES.md) and [INVENTORY-AND-CONCURRENCY.md](./INVENTORY-AND-CONCURRENCY.md).

Here the 404 is evaluated before the 403 because ownership cannot be known without loading the row (DEC-059). This is the only place where existence precedes authorisation. A consequence is that a user can learn whether a booking UUID exists; given random v4 UUIDs this reveals nothing practical (see Open points).

`GET /api/bookings/me` filters by `userId = req.user.id` in the query itself, so no other user's bookings can appear. There is no endpoint that reads a booking by id.

### 2.5 Access-control matrix

Legend: ✅ allowed; 401 / 403 = response code; "owner" = the authenticated user whose `id` equals `booking.userId`.

| Method | Path | Anonymous | USER | ADMIN | Owner rule | Source |
|---|---|---|---|---|---|---|
| GET | /api/health | ✅ | ✅ | ✅ | n/a | DEC-026 |
| POST | /api/auth/register | ✅ (rate-limited) | ✅ (creates another USER account) | ✅ (creates a USER account) | n/a | REQ-03, DEC-002, DEC-030 |
| POST | /api/auth/login | ✅ (rate-limited) | ✅ | ✅ | n/a | REQ-04, DEC-030 |
| GET | /api/events | 401 | ✅ (upcoming only); `includePast=true` → 403 | ✅; `includePast=true` allowed | n/a | REQ-07, DEC-001, DEC-021 |
| GET | /api/events/search | 401 | ✅ | ✅ | n/a | REQ-08, DEC-001 |
| POST | /api/events | 401 | 403 | ✅ | n/a | REQ-06 |
| PUT | /api/events/:id | 401 | 403 | ✅ | n/a | REQ-09 |
| DELETE | /api/events/:id | 401 | 403 | ✅ | n/a | REQ-10 |
| POST | /api/events/:id/book | 401 | ✅ | ✅ (DEC-005) | Booking is created for `req.user.id`; no `userId` accepted in body | REQ-11, DEC-005 |
| POST | /api/events/:id/add-seats | 401 | 403 | ✅ | n/a | REQ-12 |
| GET | /api/bookings/me | 401 | ✅ own bookings only | ✅ own bookings only | Query scoped to `req.user.id` | REQ-13 |
| POST | /api/bookings/:id/cancel | 401 | ✅ if owner, else 403 | ✅ if owner, else 403 | Owner only, admins included | REQ-14, BR-05, DEC-032 |

Frontend route guards mirror this (authenticated routes redirect to login; admin routes hidden for `USER`), but they are convenience only. The server is the enforcement point.

---

## 3. Security requirements catalogue

Each requirement has: what must hold, the threat it addresses, how it is implemented, and how it is verified. Verification column names the test level from [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md); concrete cases are listed in section 6 and in [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

| ID | Requirement | Threat addressed | Implementation | Verification |
|---|---|---|---|---|
| SEC-01 | Passwords are stored only as bcrypt hashes and never returned or logged. | Credential theft from a database dump or log file. | `bcryptjs.hash(password, cost)` in the auth service (cost 12; 4 in tests); only `passwordHash` persisted. Response mappers build `user` as `{ id, name, email, role }`; Prisma `select` excludes `passwordHash` in middleware and responses (DEC-027, DEC-028). | API test: after register, the DB row's `passwordHash` starts with `$2` and differs from the input; register/login responses contain no `passwordHash` key. Unit test: hash/compare round trip. |
| SEC-02 | Login does not reveal whether an email is registered. | Account enumeration via different error messages or response timing. | Unknown email and wrong password both return `401 UNAUTHENTICATED`, message `"Invalid email or password."` (DEC-022). An unknown email is compared against a dummy bcrypt hash so both paths do the same work (DEC-060). | API test: both cases return byte-identical JSON bodies and the same status. Unit test: `bcrypt.compare` is called once on the unknown-email path. |
| SEC-03 | Authentication endpoints are rate-limited. | Online brute force and credential stuffing against `/api/auth/login`; mass account creation via `/api/auth/register`. | `express-rate-limit` mounted on `/api/auth`, `windowMs: 60_000`, `limit: 10`, keyed by client IP (Express `trust proxy` from `TRUST_PROXY`, default off, `1` behind Render, DEC-060), custom handler returning `429 { error: { code: "RATE_LIMITED", message } }` in the standard error shape; disabled when `NODE_ENV=test` (DEC-030). In-memory store: per instance, resets on restart (accepted). | API test on an app built with `createApp({ rateLimit: true })`, which enables the limiter for that one test while `NODE_ENV=test` (DEC-063): 11th request in a minute → 429 `RATE_LIMITED`. Manual check against the dev server. |
| SEC-04 | Request bodies and queries accept only declared fields. | Mass assignment, e.g. `role: "ADMIN"` on register, `seatsAvailable` on PUT, `userId` on book; oversized payloads. | Zod `.strict()` object schemas on every body and query (unknown query params → 400, DEC-058); `express.json` limit 100 kB (larger → 400 `VALIDATION_ERROR`, DEC-058); services build Prisma `data` objects field by field from parsed input, never spreading `req.body` (DEC-013, DEC-032). Register hard-codes `role: USER`. | API tests: register with `role` → 400 and no user created; PUT with `capacity` or `seatsAvailable` → 400; book with extra field → 400; cancel with any body field → 400 (DEC-063); search with an unknown query param → 400; body over 100 kB → 400. |
| SEC-05 | No injection through database queries. | SQL injection via search filters, ids, codes. | All data access through the Prisma client with parameterised queries. No `$queryRawUnsafe` / `$executeRawUnsafe`; no raw SQL built from user input (DEC-032). Partial search uses Prisma `contains` with `mode: 'insensitive'`, with `%`, `_` and `\` escaped so they match literally (DEC-058). The only raw query is the parameterless `SELECT now()` / `SELECT 1` (DEC-056). | API test: search `name` containing `' OR 1=1 --` returns only literal matches (normally empty) and 200; `name=%` does not match every event. Code review / grep for `Unsafe(` in the backend before submission. |
| SEC-06 | Admin-only operations are restricted to the current ADMIN role. | Privilege escalation by a normal user; stale role claims. | `requireAdmin` on create, update, delete, add-seats; `includePast` check on list; role read from DB per request (DEC-029). | API tests: USER token on each admin endpoint → 403 and no data change; USER with `includePast=true` → 403; anonymous → 401. |
| SEC-07 | Only valid, unexpired tokens for existing users are accepted. | Forged, tampered, `alg: none`, expired tokens; tokens of deleted users. | `authenticate` middleware (section 2.2). | API tests: no header, wrong scheme, garbage token, token signed with another secret, expired token (signed with `expiresIn` in the past), token for a deleted user → all 401 `UNAUTHENTICATED`. |
| SEC-08 | A user can cancel only their own bookings and see only their own bookings. | IDOR: guessing or reusing a booking id to cancel someone else's booking. | Ownership check after load (section 2.4); `GET /api/bookings/me` scoped by `userId`; booking creation uses `req.user.id`. UUID v4 ids are not enumerable. | API tests: user B cancels user A's booking → 403, booking still `CONFIRMED`, seats unchanged; admin cancels user A's booking → 403; `/bookings/me` for B excludes A's bookings. |
| SEC-09 | Cross-origin requests are allowed only from the configured frontend origin. | A malicious site calling the API from a victim's browser with a token it obtained, or reading responses cross-origin. | `cors({ origin: FRONTEND_ORIGIN })` with an exact-match allowlist (no `*`, no `credentials: true` since no cookies). In development the Vite dev proxy makes the SPA same-origin with the API (DEC-032). | API test: request with `Origin: <FRONTEND_ORIGIN>` gets `Access-Control-Allow-Origin` echoing it; request with another origin gets no ACAO header. |
| SEC-10 | Security headers are set on all API responses. | MIME sniffing, clickjacking, referrer leakage, framework fingerprinting. | `helmet()` with defaults as the first middleware; `app.disable('x-powered-by')` (helmet does this). | API test: `GET /api/health` response includes `x-content-type-options: nosniff` and has no `x-powered-by`. |
| SEC-11 | Secrets come from the environment and are never committed. | Secret leakage via the public repo or `prompts/` folder; weak signing key. | `backend/.env` and `backend/.env.test` are git-ignored; `backend/.env.example` and `backend/.env.test.example` (committed through a `.gitignore` exception, DEC-063) hold placeholders. A config module validates env vars with Zod at startup; `JWT_SECRET` shorter than 32 characters or missing → process exits with a clear message naming the variable (not its value) (DEC-032). | Unit test of the config loader: short/missing `JWT_SECRET` throws. Checklist: `git ls-files` shows no `.env`; `prompts/` exports redacted of credentials (DEL-04). |
| SEC-12 | Admin credentials are supplied by whoever runs the seed, not stored in the repo. | Publicly known default admin password on a deployed instance. | Seed reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`, fails if either is missing, hashes the password with bcrypt, creates the user with `role: ADMIN`. README tells reviewers to set their own values (DEC-002, DEC-031). | Test or manual check: running the seed without the variables exits non-zero; repo grep finds no real password; seeded admin can log in and call an admin endpoint. |
| SEC-13 | Errors do not leak internals. | Stack traces, SQL, Prisma error text or file paths exposing implementation detail. | Central error middleware maps known errors to the canonical codes; anything else → `500 { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again later." } }` (generic message), full error logged server-side only (DEC-023, DEC-032). Health check returns 503 `{ "status": "unavailable" }` without the DB error text (DEC-058). Unmatched routes return 404 `NOT_FOUND` in the envelope, not Express's default HTML page (DEC-058). | API test: force a service to throw an unexpected error (test double) → 500 body has only `code` and generic `message`, no `stack`. |
| SEC-14 | Logs never contain secrets or credentials. | Passwords, tokens or `Authorization` headers ending up in log files, CI output or `prompts/`. | Request logging (if any) logs method, path, status and duration only; never bodies of `/api/auth/*`, never headers. Error logging logs `err.stack` but not `req.body` or `req.headers` (DEC-032). | Unit/API test: spy on the logger during a failed login and an authenticated 500; assert no logged string contains the password, the token or `Bearer`. Code review. |
| SEC-15 | Authorisation errors are consistent and correct. | Leaking or bypassing rules through inconsistent status codes. | 401 for identity problems, 403 for permission problems (non-admin on admin route, non-owner cancel, non-admin `includePast`), applied before validation per the canonical check order (DEC-023). | API tests: USER sending an invalid body to an admin endpoint gets 403 (not 400); anonymous sending an invalid body gets 401. |
| SEC-16 | Dependencies have no known high or critical vulnerabilities at submission. | Exploitable third-party packages. | Lockfiles committed; `npm audit --audit-level=high` run for backend and frontend as a pre-submission checklist item, and in CI if a CI pipeline is added (Phase L). Findings are fixed or documented. | Checklist entry in [IMPLEMENTATION-PLAN.md](../06-delivery/IMPLEMENTATION-PLAN.md); audit output reviewed (results are not recorded in advance). |
| SEC-17 | The SPA does not introduce XSS. | Script injection through event `name`, `description`, `venue`, `imageUrl` that would steal the `localStorage` token (DEC-009). | React text rendering only; no `dangerouslySetInnerHTML` anywhere; `imageUrl` validated by Zod as a URL whose protocol is `http:` or `https:` (≤ 2048 chars), so `javascript:` and `data:` URLs are rejected at the API; rendered only as `<img src>` with a placeholder on error (DEC-004). | API test: create/update with `imageUrl: "javascript:alert(1)"` → 400. Component test: an event whose description contains `<script>` renders it as text. Checklist grep for `dangerouslySetInnerHTML` returns nothing. |
| SEC-18 | Traffic is encrypted when deployed. | Token and password interception on the network. | Any deployment (optional, DEL-05) serves the SPA and the API over HTTPS only, using the platform's TLS termination; `FRONTEND_ORIGIN` is an `https://` origin. Local development over `http://localhost` is acceptable. | Deployment checklist: both URLs load over HTTPS; HTTP redirects or is unavailable. |
| SEC-19 | Path parameters are validated before use. | Malformed ids reaching the database or producing 500s. | `:id` validated as UUID by Zod → `400 VALIDATION_ERROR` (DEC-027). | API test: `POST /api/bookings/not-a-uuid/cancel` → 400 (after 401 check). |

---

## 4. Environment variables

All values below are placeholders. Real values live only in the git-ignored `backend/.env` (and in the deployment platform's secret settings).

| Name | Purpose | Example placeholder | Required in |
|---|---|---|---|
| `NODE_ENV` | Selects behaviour: `development`, `test`, `production`. In `test`: bcrypt cost 4, rate limiter disabled. | `development` | All |
| `PORT` | HTTP port of the API. | `4000` | All (development default 4000, DEC-060) |
| `DATABASE_URL` | PostgreSQL connection string for Prisma. In `backend/.env` it points at the dev database; in `backend/.env.test` (loaded by Vitest and by the Playwright global setup) it points at the separate test database. There is no `TEST_DATABASE_URL` (DEC-060). | `postgresql://<user>:<password>@localhost:5432/<dev_db>` (test: `.../<test_db>`) | All |
| `TRUST_PROXY` | Value for Express `trust proxy`, so the rate limiter sees the real client IP. Default off (unset); `1` behind Render's proxy (DEC-060). | unset (dev) / `1` (Render) | Production behind a proxy |
| `JWT_SECRET` | HS256 signing key. Must be at least 32 characters; startup fails otherwise. | `<random string of at least 32 characters>` | All (tests use a fixed non-secret test value) |
| `FRONTEND_ORIGIN` | Exact origin allowed by CORS. | `http://localhost:5173` | Development, production |
| `ADMIN_EMAIL` | Email of the admin created by the seed script. | `admin@example.com` | Seed run (development, production) |
| `ADMIN_PASSWORD` | Password of the seeded admin, hashed before storage. | `<choose-a-strong-password>` | Seed run (development, production) |

`backend/.env.example` contains every variable above with placeholder values and a one-line comment each. `backend/.env.test` holds the test values (test `DATABASE_URL`, a fixed non-secret `JWT_SECRET`, `NODE_ENV=test`); it is git-ignored, and its template `backend/.env.test.example` is committed through a `.gitignore` exception (`!backend/.env.test.example`, DEC-063); E2E runs use the same test database, reset and seeded in Playwright global setup (DEC-060). The frontend's only env var is `VITE_API_URL` (API base URL for a deployed SPA; in development the Vite server on port 5173 proxies `/api` to port 4000). A suitable `JWT_SECRET` can be generated with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

---

## 5. Explicit non-goals

| Not implemented | Reasoning |
|---|---|
| Multi-factor authentication | Not required by the PDF; needs an OTP or authenticator flow and extra UI. Disproportionate for an assessment demo. |
| Password reset / forgot password | Listed as out of scope in the discovery scope summary; requires email delivery, which is also out of scope. |
| Refresh tokens | See section 1.7: no requirement, adds storage, rotation and an endpoint (DEC-009). |
| Server-side logout / token revocation | No denylist store; logout is client-side (section 1.8). Deleted users are still rejected via the per-request lookup. |
| Account lockout after failed attempts | Lockout lets an attacker lock out any known email (denial of service) and needs per-account counters. IP rate limiting (SEC-03) is the chosen, cheaper control (DEC-030). |
| CSRF tokens | CSRF exploits credentials the browser attaches automatically (cookies). The token is sent only in an `Authorization` header set by our JavaScript, which a cross-site form or image cannot add, so there is nothing for CSRF to ride on (DEC-009). |
| Email verification | No email infrastructure; out of scope. |
| Distributed rate limit store (e.g. Redis) | Single instance; in-memory store accepted (DEC-030). |
| Password strength rules beyond length 8–72 | Kept to the approved validation rules (DEC-022). |
| Social login / SSO | Out of scope (discovery scope summary). |

---

## 6. Security test scenarios

API tests run with Vitest + Supertest against the real PostgreSQL test database (DEC-011). IDs map to section 3.

| # | Scenario | Expected | SEC |
|---|---|---|---|
| T-01 | Register valid user | 201, `token` + `user` with `role: "USER"`, no `passwordHash` in body; DB hash ≠ plain password | SEC-01 |
| T-02 | Register with `"role": "ADMIN"` | 400 `VALIDATION_ERROR`; no user created | SEC-04 |
| T-03 | Register duplicate email with different case | 409 `EMAIL_TAKEN` | SEC-01 group |
| T-04 | Register password of 7 and of 73 bytes; 25 three-byte characters (75 bytes) | 400 `VALIDATION_ERROR` with `details` on `password` | SEC-01 |
| T-05 | Login with unknown email vs wrong password | Both 401 with identical body, message `"Invalid email or password."`; the unknown-email path still runs one bcrypt compare (dummy hash) | SEC-02 |
| T-06 | Login success | 200, token whose decoded payload has only `sub`, `iat`, `exp`; `exp - iat = 86400` | SEC-07 |
| T-07 | 11 auth requests within one minute from one IP (app built with `createApp({ rateLimit: true })`, DEC-063) | 11th → 429 `RATE_LIMITED` in standard error shape | SEC-03 |
| T-08 | Protected endpoint with no header / `Basic` scheme / malformed token | 401 `UNAUTHENTICATED` | SEC-07 |
| T-09 | Token signed with a different secret; token with `alg: none` | 401 | SEC-07 |
| T-10 | Expired token | 401 | SEC-07 |
| T-11 | Valid token whose user has been deleted from the DB | 401 | SEC-07 |
| T-12 | USER calls POST/PUT/DELETE events and add-seats | 403 `FORBIDDEN`; event data unchanged | SEC-06 |
| T-13 | USER calls `GET /api/events?includePast=true` | 403 | SEC-06 |
| T-14 | User promoted to ADMIN directly in DB, same token reused | Admin endpoint now succeeds (role read from DB) | SEC-06 |
| T-15 | USER sends invalid body to admin endpoint | 403, not 400 (check order) | SEC-15 |
| T-16 | User B cancels user A's booking | 403; booking still `CONFIRMED`; seats unchanged | SEC-08 |
| T-17 | Admin cancels another user's booking | 403 | SEC-08 |
| T-18 | `/api/bookings/me` for user B | Contains none of user A's bookings | SEC-08 |
| T-19 | Book with extra field `userId` | 400 `VALIDATION_ERROR` | SEC-04 |
| T-20 | PUT event with `capacity` or `seatsAvailable` | 400 `VALIDATION_ERROR` | SEC-04 |
| T-21 | Search `name=' OR 1=1 --` | 200, literal match only | SEC-05 |
| T-22 | Create event with `imageUrl` `javascript:alert(1)` / `data:text/html,...` | 400 `VALIDATION_ERROR` | SEC-17 |
| T-23 | CORS: allowed origin vs other origin | ACAO header only for the allowed origin | SEC-09 |
| T-24 | helmet headers on `/api/health` | `x-content-type-options: nosniff`; no `x-powered-by` | SEC-10 |
| T-25 | Unexpected error in a service | 500 `INTERNAL_ERROR`, generic message, no stack in body | SEC-13 |
| T-26 | Logger spy during failed login and authenticated request | No password, token or `Bearer` string logged | SEC-14 |
| T-27 | Config loader with `JWT_SECRET` of 31 characters / missing | Throws; app does not start | SEC-11 |
| T-28 | Seed without `ADMIN_EMAIL` or `ADMIN_PASSWORD` | Exits with error; no admin created | SEC-12 |
| T-29 | Malformed UUID in path (authenticated) | 400 `VALIDATION_ERROR` | SEC-19 |
| T-30 | Frontend: event description containing `<script>` | Rendered as text (React Testing Library) | SEC-17 |
| T-31 | Frontend: any 401 from API client on a protected request | Storage cleared, redirect to login; a 401 from the login form shows an inline error and does not log out | Section 1.6 |
| T-32 | Pre-submission checklist: `npm audit`, no `.env` tracked, no `dangerouslySetInnerHTML`, no `Unsafe(` raw queries | All pass or findings documented | SEC-11, SEC-16, SEC-17, SEC-05 |
| T-33 | Unknown route `GET /api/nope`; body over 100 kB | 404 `NOT_FOUND` envelope; 400 `VALIDATION_ERROR` | SEC-04, SEC-13 |
| T-34 | Login with an empty password, a 201-character password or a malformed email; login with a 7-character password | 400 `VALIDATION_ERROR` ×3; the 7-character password is not rejected by validation (401 if wrong), because length policy applies at registration only (DEC-063) | SEC-02, SEC-04 |
| T-35 | Cancel with body `{ "reason": "x" }`; with `{}`; with no body | 400 `VALIDATION_ERROR`; 200; 200 (fresh bookings) (DEC-063) | SEC-04 |

---

## 7. Open points

1. **Test bcrypt cost value.** Resolved by DEC-060 (cost 4).
2. **Login timing side channel.** Resolved by DEC-060 (dummy-hash compare).
3. **Registration reveals registered emails.** `409 EMAIL_TAKEN` (DEC-022) necessarily tells a caller an email exists. Accepted by the approved decision; rate limiting (SEC-03) limits bulk probing. Recorded so it is not mistaken for a gap in SEC-02.
4. **Cancel check order.** Resolved by DEC-059.
5. **72-character vs 72-byte limit.** Resolved by DEC-058 (8–72 UTF-8 bytes).
6. **Generic 401 message text for middleware.** Resolved by DEC-063 item 8: the UI shows its own copy mapped from `error.code`, so the middleware message (`"Authentication required."`) is not part of the contract; only the login message is fixed.
7. **Frontend 401 handling on the login form.** Resolved by DEC-060 (the login form's 401 does not trigger global logout).
8. **Rate limiter behind a proxy.** Resolved by DEC-060 (`TRUST_PROXY`).
9. **Test database variable name.** Resolved by DEC-060 (`backend/.env.test` with its own `DATABASE_URL`).
10. **`PORT` default and frontend API base URL.** Resolved by DEC-060 (API 4000, Vite 5173, `VITE_API_URL`).
11. **Content Security Policy for the SPA.** Defined during deployment (DEC-060, DEC-066). Because `imageUrl` may point to any `https:` host, `img-src` would need to allow `https:`.
12. **Request body size limit.** Resolved by DEC-058 (100 kB, over limit → 400 `VALIDATION_ERROR`).
13. **CI pipeline existence.** Resolved by DEC-067: the GitHub Actions workflow runs `npm audit --audit-level=high` (SEC-16) on every push.
