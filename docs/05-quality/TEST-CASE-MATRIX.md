# Test Case Matrix

| | |
|---|---|
| **Status** | Draft for review (documentation stage; no tests or code exist yet, no results are reported here) |
| **Acceptance criteria** | [ACCEPTANCE-CRITERIA.md](../01-product/ACCEPTANCE-CRITERIA.md) (AC IDs) |
| **Strategy** | [TESTING-STRATEGY.md](./TESTING-STRATEGY.md) (tools, DB lifecycle, TDD workflow) |
| **Related** | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md), [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md), [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md), [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md), [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md), [IMPLEMENTATION-PLAN.md](../06-delivery/IMPLEMENTATION-PLAN.md), [SUBMISSION-CHECKLIST.md](../06-delivery/SUBMISSION-CHECKLIST.md) |

## 1. Conventions

### 1.1 IDs, layers and priorities

`TC-<LAYER>-<AREA>-nn`. AREA uses the acceptance-criteria areas (`AUTH`, `EVT`, `SRCH`, `BOOK`, `MYB`, `CAN`, `ADM`, `UI`, `NFR`).

| Layer | Tool | Runs against | Location (proposed) |
|---|---|---|---|
| `API` | Vitest + Supertest | Express app + real Postgres test DB (`backend/.env.test`, DEC-060); files run sequentially; tables truncated between tests (DEC-043) | `backend/tests/*.test.ts` |
| `CONC` | Vitest + Supertest, `Promise.all` | Same as API; Prisma pool > 1 so contention happens in Postgres | `backend/tests/concurrency.test.ts` |
| `UNIT` | Vitest | Pure functions and modules (backend config/middleware; frontend `lib/` and state helpers); `fetch` stubbed with `vi.stubGlobal` (DEC-061); `TZ=Asia/Kolkata` | `backend/tests/unit/`, `frontend/src/**/*.test.ts` |
| `UI` | Vitest + React Testing Library (jsdom, `<dialog>` polyfill if needed) | Components with stubbed `fetch` and a fresh `QueryClient` per test | `frontend/src/**/*.test.tsx` |
| `E2E` | Playwright (+ `@axe-core/playwright`) | Both apps on ports 4000 / 5173; test DB reset and seeded in global setup (DEC-060); Chromium; `timezoneId: 'Asia/Kolkata'` | `frontend/e2e/*.spec.ts` |

| Priority | Meaning |
|---|---|
| P1 | Proves a PDF requirement (REQ/BR) or a data-integrity property. Must exist and pass before submission. |
| P2 | Proves an approved decision, a boundary or an error path a reviewer is likely to probe. Should exist. |
| P3 | Defence in depth or polish. Write if time allows. |

### 1.2 Shared fixtures (backend)

| Fixture | Definition |
|---|---|
| `admin` | Test admin created in `beforeEach` with Prisma (`role: ADMIN`) using one precomputed bcrypt hash (cost 4, DEC-060). |
| `alice`, `bob` | `USER` rows created the same way. |
| `tokenFor(user)` | `POST /api/auth/login`, or a helper signing `{ sub }` with the test `JWT_SECRET`. |
| `upcoming({ capacity, price, ... })` | Event created via `POST /api/events` as `admin`, `startsAt = now + 1 h`. |
| `past({ ... })` | Event inserted directly with Prisma, `startsAt = now − 60 s` (the API refuses past dates, BR-06). |
| `startNow(eventId)` | Prisma update `startsAt = now − 1 s` to make an event "started" after bookings exist. |
| `seats(eventId)` | Re-reads `{ capacity, seatsAvailable }` from the DB. "Unchanged" in the tables = equal to the value read before the request **and** booking count unchanged. |
| `expectInventoryInvariant(eventId)` | From [INVENTORY-AND-CONCURRENCY.md §9](../03-backend/INVENTORY-AND-CONCURRENCY.md#9-concurrency-and-integrity-situations): CHECK bounds for every event; the equation `seatsAvailable = capacity − Σ CONFIRMED tickets` for non-deleted events only (DEC-063). |

Error expectations are written `409 INSUFFICIENT_SEATS` = HTTP status plus `error.code`. `400 VALIDATION_ERROR [tickets]` additionally asserts a `details` entry for that field.

### 1.3 Counts

| Layer | Count |
|---|---|
| API | 123 |
| CONC | 9 |
| UNIT | 15 |
| UI | 48 |
| E2E | 6 |
| **Total** | **201** |

## 2. Platform and cross-cutting (API / UNIT)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-NFR-01 | Health OK | API | DB up | `GET /api/health`, no token | 200 `{ "status": "ok" }` | AC-NFR-10; REQ-02 | P2 |
| TC-API-NFR-02 | Health DB down | API | Stub the Prisma `$queryRaw` call with `vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(...)` (DEC-063) | `GET /api/health` | 503 `{ "status": "unavailable" }`; body has no DB error text | AC-NFR-10; SEC-13 | P3 |
| TC-API-NFR-03 | Security headers | API | — | `GET /api/health` | Header `x-content-type-options: nosniff`; no `x-powered-by` | AC-NFR-07; SEC-10 | P2 |
| TC-API-NFR-04 | CORS allowlist | API | `FRONTEND_ORIGIN=http://localhost:5173` | `OPTIONS`/`GET` with `Origin: http://localhost:5173`, then with `Origin: https://evil.example` | First echoes ACAO = allowed origin; second has no ACAO header | AC-NFR-07; SEC-09 | P2 |
| TC-API-NFR-05 | Unknown route | API | alice token | `GET /api/nope` | 404 `NOT_FOUND` in the standard envelope | AC-NFR-08 | P2 |
| TC-API-NFR-06 | Malformed JSON | API | — | `POST /api/auth/login` body `{"email":` with JSON content type | 400 `VALIDATION_ERROR`, `details[0].field = "body"` | AC-NFR-08; SEC-13 | P2 |
| TC-API-NFR-07 | Body over 100 kB | API | — | `POST /api/auth/register` with a 101 kB JSON body | 400 `VALIDATION_ERROR`; no user row | AC-NFR-08 | P3 |
| TC-API-NFR-08 | Unexpected error is generic | API | Stub an events service function to throw `new Error('boom at /src/x.ts')` | `GET /api/events` as alice | 500 `INTERNAL_ERROR`, generic message; body has no `stack`, no "boom" | AC-NFR-08; SEC-13 | P1 |
| TC-API-NFR-09 | DB CHECK on seats | API | `upcoming({ capacity: 5 })` | Prisma update `seatsAvailable = 6`; then `seatsAvailable = -1` | Both rejected by Postgres; re-read seats = 5 / 5 | AC-NFR-11; BR-10 | P1 |
| TC-API-NFR-10 | DB CHECK on price and tickets | API | Event via Prisma | Prisma insert event with `ticketPriceCents -1`; insert booking with `tickets 0` | Both rejected; no rows created | AC-NFR-11; BR-10 | P2 |
| TC-UNIT-NFR-01 | Logs contain no secrets | UNIT | Capture pino output | Failed login with password `S3cret-pass!`; authenticated request that hits a stubbed 500 | No log line contains the password, the token, `Bearer` or `authorization` | AC-NFR-09; SEC-14 | P2 |
| TC-UNIT-NFR-02 | Error middleware mapping | UNIT | — | Pass `ZodError`, Prisma `P2002` on `code`, `P2002` on `email`, `AppError(409, 'EVENT_STARTED')`, plain `Error` | 400 + details; 409 `EVENT_CODE_TAKEN`; 409 `EMAIL_TAKEN`; 409 `EVENT_STARTED`; 500 `INTERNAL_ERROR` generic | AC-NFR-08; SEC-13; BR-01, BR-17 | P2 |

## 3. Authentication (API / UNIT)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-AUTH-01 | Register success | API | Empty DB | `POST /api/auth/register` `{ name: "Priya Sharma", email: "priya.sharma@example.com", password: "correct-horse" }` | 201 `{ token, user }`; `user.role = "USER"`; no `passwordHash` key; token returns 200 on `GET /api/events`; DB: 1 row, role USER, `passwordHash` starts `$2` and ≠ password | AC-AUTH-01, AC-AUTH-13; REQ-03, BR-16, SEC-01 | P1 |
| TC-API-AUTH-02 | Email normalised | API | — | Register with email `"  Priya.Sharma@Example.COM "` | 201; response and DB email `priya.sharma@example.com` | AC-AUTH-03; BR-17 | P2 |
| TC-API-AUTH-03 | Name boundaries | API | — | Register with name `""`, `"   "`, 101 chars, then 1 char, 100 chars (distinct emails) | First three 400 `VALIDATION_ERROR [name]`, no rows; last two 201 | AC-AUTH-02; BR-18 | P1 |
| TC-API-AUTH-04 | Email format and length | API | — | Register with `not-an-email`; 255-char email; 254-char email | 400 `[email]`; 400 `[email]`; 201 | AC-AUTH-03; BR-18 | P2 |
| TC-API-AUTH-05 | Password length boundaries | API | — | Passwords of 7, 8, 72, 73 ASCII chars | 400 `[password]`, 201, 201, 400 `[password]` | AC-AUTH-04; BR-18 | P1 |
| TC-API-AUTH-06 | Password byte limit | API | — | Password of 25 × `€` (75 bytes), then 24 × `€` (72 bytes) | 400 `[password]`; 201 | AC-AUTH-04; SEC-01 | P3 |
| TC-API-AUTH-07 | Missing register fields | API | — | Body `{}` | 400 with `details` for `name`, `email`, `password` | AC-AUTH-02..04; BR-18 | P2 |
| TC-API-AUTH-08 | Role injection rejected | API | — | Register with valid fields + `role: "ADMIN"` | 400 `VALIDATION_ERROR [role]`; `users` count 0 | AC-AUTH-05; BR-16, SEC-04 | P1 |
| TC-API-AUTH-09 | Unknown register field | API | — | Valid body + `isVip: true` | 400 `[isVip]`; no row | AC-AUTH-05; SEC-04 | P2 |
| TC-API-AUTH-10 | Duplicate email any case | API | alice registered as `alice@x.com` | Register `Alice@X.com` | 409 `EMAIL_TAKEN`; still 1 row with that email | AC-AUTH-06; BR-17 | P1 |
| TC-API-AUTH-11 | Login success and token shape | API | alice | `POST /api/auth/login` | 200 `{ token, user }`; decoded payload keys exactly `sub, iat, exp`; `sub = alice.id`; `exp − iat = 86400`; header `alg: HS256` | AC-AUTH-07; REQ-04, SEC-07 | P1 |
| TC-API-AUTH-12 | Login email case-insensitive | API | alice | Login with `ALICE@X.COM` | 200 | AC-AUTH-07; BR-17 | P2 |
| TC-API-AUTH-13 | Generic login failure | API | alice | Login with wrong password; login with `ghost@x.com` | Both 401 `UNAUTHENTICATED`, message `"Invalid email or password."`; bodies deep-equal | AC-AUTH-08; BR-19, SEC-02 | P1 |
| TC-API-AUTH-14 | Login malformed body | API | — | `{ email }` only; `{ email, password, remember: true }` | 400 `[password]`; 400 `[remember]` | AC-AUTH-09; SEC-04 | P2 |
| TC-API-AUTH-15 | Seeded admin logs in as ADMIN | API | admin | Login as admin | 200, `user.role = "ADMIN"` | AC-AUTH-15; REQ-06 | P1 |
| TC-API-AUTH-16 | Rate limit | API | App built with `createApp({ rateLimit: true })` for this test only (DEC-063) | 11 `POST /api/auth/login` from one IP within a minute; repeat on `/register` | Requests 1–10 not 429; 11th 429 `RATE_LIMITED` in envelope | AC-AUTH-12; SEC-03 | P2 |
| TC-API-AUTH-17 | Limiter off in test env | API | `NODE_ENV=test` | 20 logins | No 429 | AC-AUTH-12; SEC-03 | P3 |
| TC-API-AUTH-18 | No token on every protected route | API | One upcoming event, one booking | Table-driven: `GET /api/events`, `GET /search`, `POST /api/events`, `PUT`, `DELETE`, `POST /book`, `POST /add-seats`, `GET /bookings/me`, `POST /cancel`, all without `Authorization` | Every call 401 `UNAUTHENTICATED`; event and booking rows unchanged | AC-AUTH-10, AC-ADM-01; REQ-05, SEC-07 | P1 |
| TC-API-AUTH-19 | Bad scheme or malformed token | API | — | `GET /api/events` with `Basic abc`, `Bearer`, `Bearer not.a.jwt` | 401 each | AC-AUTH-10; SEC-07 | P1 |
| TC-API-AUTH-20 | Forged tokens | API | alice | Token signed with another 32-char secret; unsigned `alg: none` token with `sub = alice.id` | 401 each | AC-AUTH-10; SEC-07 | P1 |
| TC-API-AUTH-21 | Expired token | API | alice | Token signed with `expiresIn: -10` | 401 | AC-AUTH-10; SEC-07 | P1 |
| TC-API-AUTH-22 | Deleted user | API | alice token | Delete alice row with Prisma; `GET /api/bookings/me` | 401 | AC-AUTH-11; BR-27, SEC-07 | P1 |
| TC-API-AUTH-23 | Role read from DB | API | admin token, alice token | Demote admin to USER in DB → `POST /api/events`; promote alice to ADMIN → `POST /api/events` | 403 `FORBIDDEN`; 201 | AC-AUTH-11; BR-27, SEC-06 | P2 |
| TC-API-AUTH-24 | Seed script guards | API | Test DB | Run seed without `ADMIN_EMAIL`; without `ADMIN_PASSWORD`; with both | Non-zero exit and no ADMIN row (twice); then exit 0, exactly 1 ADMIN row, ≥ 1 demo event | AC-AUTH-15; SEC-12, FR-62 | P2 |
| TC-API-AUTH-25 | Login validation is minimal | API | alice registered | Login with `bad-email`; empty password; 201-char password; then alice's email with a 7-char wrong password | 400 `[email]`; 400 `[password]`; 400 `[password]`; 401 `UNAUTHENTICATED` "Invalid email or password." (not 400) | AC-AUTH-16; BR-19 | P2 |
| TC-UNIT-AUTH-01 | Config loader rejects weak secret | UNIT | — | Load config with `JWT_SECRET` missing; 31 chars; 32 chars | Throws naming `JWT_SECRET` (value not in message); throws; returns config | AC-AUTH-14; SEC-11 | P1 |
| TC-UNIT-AUTH-02 | Dummy hash on unknown email | UNIT | Spy on `bcrypt.compare` | Auth service `login('ghost@x.com', 'x')` | `compare` called once against the dummy hash; throws 401 `UNAUTHENTICATED` | AC-AUTH-08; SEC-02 | P3 |
| TC-UNIT-AUTH-03 | Hash round trip | UNIT | Test cost 4 | Hash then compare correct and wrong password | `true` / `false`; hash ≠ input | AC-AUTH-13; SEC-01 | P3 |

## 4. Events (API)

### 4.1 Create — `POST /api/events`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-EVT-01 | Create success | API | admin | Valid body, capacity 50, no description/imageUrl | 201; canonical shape; `seatsAvailable 50`; `description`, `imageUrl` null; DB 1 row with `deletedAt` null | AC-EVT-01, AC-EVT-22; REQ-06, REQ-15, BR-11 | P1 |
| TC-API-EVT-02 | Code normalised | API | admin | `code: " rock-01 "` | 201, `code "ROCK-01"` in response and DB | AC-EVT-02; BR-20 | P1 |
| TC-API-EVT-03 | Code format boundaries | API | admin | Codes `AB`, 21 chars, `ROCK_01`, `ROCK 01`, then `ABC`, 20 chars | 400 `[code]` ×4 (no rows); 201 ×2 | AC-EVT-02; BR-20 | P1 |
| TC-API-EVT-04 | Name and venue boundaries | API | admin | name `""`, `"  "`, 121 chars; venue same; then 120-char name and venue | 400 `[name]` / `[venue]`; final 201 | AC-EVT-03; BR-21 | P2 |
| TC-API-EVT-05 | Category enum | API | admin | `OPERA`, `concert`; then each of CONCERT, CONFERENCE, SPORTS, THEATRE, COMEDY, OTHER | 400 `[category]` ×2; 201 ×6 | AC-EVT-03; BR-21 | P2 |
| TC-API-EVT-06 | Description and imageUrl | API | admin | description 2001 / 2000 chars; imageUrl `ftp://x/a.jpg`, `javascript:alert(1)`, `data:text/html,x`, 2049-char https, 2048-char https | 400 `[description]`, 201, 400 `[imageUrl]` ×4, 201 | AC-EVT-03; BR-21, SEC-17 | P2 |
| TC-API-EVT-07 | Price boundaries | API | admin | `ticketPriceCents` 0, 10000000, 10000001, -1, 10.5, `"100"` | 201, 201, 400 `[ticketPriceCents]` ×4 | AC-EVT-04; BR-21 | P1 |
| TC-API-EVT-08 | Capacity boundaries | API | admin | capacity 0, 1, 100000, 100001, 1.5 | 400, 201 (seats 1), 201 (seats 100000), 400, 400 | AC-EVT-05; BR-11 | P1 |
| TC-API-EVT-09 | seatsAvailable not accepted | API | admin | Valid body + `seatsAvailable: 10` | 400 `[seatsAvailable]`; no row | AC-EVT-05; BR-11, SEC-04 | P1 |
| TC-API-EVT-10 | startsAt must be future and offset-qualified | API | admin | `now − 1 min`; `"2027-01-16T14:00:00"` (no offset); `"soon"`; then `now + 1 h` with `+05:30` offset | 400 `[startsAt]` ×3, no rows; 201 with `startsAt` returned in UTC `Z` | AC-EVT-06; BR-06 | P1 |
| TC-API-EVT-11 | Duplicate code | API | `ROCK-01` exists | Create `ROCK-01`; create `rock-01 ` | 409 `EVENT_CODE_TAKEN` ×2; still 1 row with that code | AC-EVT-07; BR-01 | P1 |
| TC-API-EVT-12 | Soft-deleted code stays reserved | API | `ROCK-01` created then deleted | Create `ROCK-01` | 409 `EVENT_CODE_TAKEN` | AC-EVT-07; BR-01 | P2 |

### 4.2 List — `GET /api/events`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-EVT-13 | Upcoming only, sold-out included, sorted | API | upcoming E1 (+3 h), upcoming E2 (+1 h), sold-out E3 (+2 h, booked out), `past` P1, deleted D1 | alice `GET /api/events` | 200; items `[E2, E3, E1]`; P1 and D1 absent; `total 3` | AC-EVT-08; REQ-07, BR-14 | P1 |
| TC-API-EVT-14 | Pagination defaults and end | API | 13 upcoming events | Default; `page=2`; `page=3`; `pageSize=50` | 12 items `total 13`; 1 item; `items []` `total 13`; 13 items | AC-EVT-09; BR-26 | P2 |
| TC-API-EVT-15 | Query validation | API | — | `pageSize=51`, `pageSize=0`, `page=0`, `page=abc`, `foo=1` | 400 `VALIDATION_ERROR` each with the field in `details` | AC-EVT-09; BR-26 | P2 |
| TC-API-EVT-16 | includePast | API | upcoming E1, `past` P1, `past` P2 then deleted | admin `?includePast=true`; alice `?includePast=true`; alice `?includePast=false` | admin: E1 + P1 (P2 absent), sorted; alice true: 403 `FORBIDDEN`; alice false: 200 without P1 | AC-EVT-10; BR-14, SEC-06 | P1 |

### 4.3 Update — `PUT /api/events/:id`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-EVT-17 | Update success | API | upcoming E (capacity 10, 2 seats booked) | PUT full body with new name, venue, category, price, `startsAt + 1 day` | 200 with new values; `updatedAt` > before; DB `capacity 10`, `seatsAvailable 8` | AC-EVT-11; REQ-09 | P1 |
| TC-API-EVT-18 | Full replacement clears optionals | API | E with description and imageUrl | PUT without them; then PUT with both `null` | 200, both `null` in response and DB (both cases) | AC-EVT-12; DEC-058 | P2 |
| TC-API-EVT-19 | Missing required field | API | E | PUT body without `venue` | 400 `[venue]`; E unchanged | AC-EVT-12 | P2 |
| TC-API-EVT-20 | Keep own code | API | E code `ROCK-01` | PUT with `code: "rock-01"` | 200, code `ROCK-01` | AC-EVT-11; BR-01 | P2 |
| TC-API-EVT-21 | Seat fields rejected | API | E | PUT + `capacity: 999`; PUT + `seatsAvailable: 1` | 400 `[capacity]`; 400 `[seatsAvailable]`; E unchanged | AC-EVT-13; BR-09, SEC-04 | P1 |
| TC-API-EVT-22 | Started event read-only | API | `past` P | PUT valid body (future `startsAt`) | 409 `EVENT_STARTED`; P unchanged | AC-EVT-14; BR-07 | P1 |
| TC-API-EVT-23 | Changed startsAt must be future | API | E | PUT with `startsAt = now − 1 h` | 400 `[startsAt]`; E unchanged | AC-EVT-15; BR-08 | P1 |
| TC-API-EVT-24 | PUT check order (DEC-059) | API | E, `past` P, event X with code `TAKEN-1` | (a) alice PUT invalid body; (b) admin PUT invalid body to random UUID; (c) admin PUT invalid body to P; (d) admin PUT valid body to random UUID; (e) admin PUT P with past `startsAt`; (f) admin PUT E with past `startsAt` and code `TAKEN-1` | (a) 403; (b) 400; (c) 400; (d) 404; (e) 409 `EVENT_STARTED`; (f) 400 `[startsAt]` | AC-EVT-15, AC-ADM-01; SEC-15 | P2 |
| TC-API-EVT-25 | Code conflict on update | API | A `ROCK-01`, B `JAZZ-01` | PUT B with `code: "rock-01"` | 409 `EVENT_CODE_TAKEN`; B still `JAZZ-01` | AC-EVT-16; BR-01 | P1 |
| TC-API-EVT-26 | Update unknown / deleted / malformed | API | Deleted D | PUT random UUID; PUT D; PUT `/api/events/abc` | 404; 404; 400 `[id]` | AC-EVT-17; BR-13, BR-28, SEC-19 | P1 |

### 4.4 Delete — `DELETE /api/events/:id`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-EVT-27 | Delete upcoming cancels confirmed bookings | API | upcoming E capacity 10; alice books 2 and 1; bob books 1 then cancels (`cancelledAt` T1); seats 7 | admin DELETE E | 204, empty body; DB `deletedAt` set; alice's 2 bookings `CANCELLED`, `cancelledAt` set; bob's `cancelledAt` = T1; `seatsAvailable` 7 | AC-EVT-18; REQ-10, BR-13 | P1 |
| TC-API-EVT-28 | Delete started event keeps bookings | API | `past` P inserted with 5 seats + `CONFIRMED` booking (Prisma) | admin DELETE P | 204; `deletedAt` set; booking still `CONFIRMED`, `cancelledAt` null | AC-EVT-19; BR-07, BR-13 | P1 |
| TC-API-EVT-29 | Deleted event invisible | API | upcoming E (code `DEL-01`) deleted | list; search `name=<E.name>`; book; PUT; add-seats; DELETE again | E absent from list and search; book/PUT/add-seats/DELETE → 404 `NOT_FOUND` | AC-EVT-20; BR-13 | P1 |
| TC-API-EVT-30 | Delete unknown / malformed | API | — | DELETE random UUID; DELETE `/api/events/abc` | 404; 400 `[id]` | AC-EVT-21; BR-28, SEC-19 | P2 |
| TC-API-EVT-31 | Response shape exact | API | E | Create, list, PUT, add-seats responses | Keys exactly the canonical event set; no `deletedAt`; `startsAt` ISO UTC with `Z` | AC-EVT-22; REQ-15 | P2 |

## 5. Search (API) — `GET /api/events/search`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-SRCH-01 | Name partial, case-insensitive | API | "ROCK Night", "Hard Rock Live", "Jazz Evening" | `?name=rock` | 2 items (the rock events) | AC-SRCH-01; REQ-08, BR-15 | P1 |
| TC-API-SRCH-02 | Venue partial | API | venues "Bandra Kurla Arena", "NSCI Dome" | `?venue=ARENA` | Only the Arena event | AC-SRCH-02; BR-15 | P1 |
| TC-API-SRCH-03 | Category exact | API | CONCERT and SPORTS events | `?category=SPORTS` | Only SPORTS | AC-SRCH-02; BR-15 | P1 |
| TC-API-SRCH-04 | Filters AND-combined | API | Arena CONCERT, Arena SPORTS, Dome CONCERT | `?venue=arena&category=CONCERT` | Only Arena CONCERT | AC-SRCH-02; BR-15 | P1 |
| TC-API-SRCH-05 | Date range inclusive | API | Events at T, T+1d, and T−1 ms, T+1d+1 ms (T ≥ now + 1 h) | `?from=T&to=T+1d` | Exactly the events at T and T+1d | AC-SRCH-03; BR-15 | P1 |
| TC-API-SRCH-06 | Price range inclusive | API | Prices 49999, 50000, 100000, 100001 | `?minPriceCents=50000&maxPriceCents=100000` | Exactly 50000 and 100000 | AC-SRCH-04; BR-15 | P1 |
| TC-API-SRCH-07 | Upcoming, non-deleted only | API | Matching `past` P and deleted D | `?name=<common>&from=<now − 7 d>` | Neither P nor D returned | AC-SRCH-05; BR-15, BR-13 | P1 |
| TC-API-SRCH-08 | Inconsistent ranges | API | — | `minPriceCents=500&maxPriceCents=100`; `from=2027-02-01T00:00:00Z&to=2027-01-01T00:00:00Z` | 400 `VALIDATION_ERROR` with `details` each | AC-SRCH-06; BR-15 | P1 |
| TC-API-SRCH-09 | Invalid filter values | API | — | `category=OPERA`, `category=concert`, `from=yesterday`, `minPriceCents=-1`, `minPriceCents=1.5`, `pageSize=51`, `sort=name` | 400 each, field named in `details` | AC-SRCH-06; BR-15, BR-26 | P2 |
| TC-API-SRCH-10 | Wildcards are literal | API | "50% Off Comedy", "500 Club Night", "A_B Show", "AXB Show" | `?name=50%`; `?name=A_B` | Only "50% Off Comedy"; only "A_B Show" | AC-SRCH-07; DEC-058 | P2 |
| TC-API-SRCH-11 | Injection string is literal | API | 2 events | `?name=' OR 1=1 --` | 200, `items []` | AC-SRCH-07; SEC-05 | P2 |
| TC-API-SRCH-12 | No filters, empty result, pagination | API | 13 upcoming events | `/search` with no filters; `/search?name=zzz` | Same items/total as `GET /api/events`; `{ items: [], page: 1, pageSize: 12, total: 0 }` | AC-SRCH-08; BR-26 | P2 |
| TC-API-SRCH-13 | Route order | API | alice | `GET /api/events/search` | 200 page (not 400 for malformed UUID, not 404) | AC-SRCH-08 | P1 |
| TC-API-SRCH-14 | Empty params treated as absent | API | 13 upcoming events | `?name=&venue=%20%20&category=&from=` | 200; same items and `total` as `/search` with no filters (DEC-063) | AC-SRCH-12; BR-15 | P2 |

## 6. Booking (API) — `POST /api/events/:id/book`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-BOOK-01 | Book success | API | upcoming E capacity 10, price 50000 | alice books `{ tickets: 2 }` | 201: `tickets 2`, `unitPriceCents 50000`, `totalPriceCents 100000`, `status CONFIRMED`, `createdAt` set, `cancelledAt null`, `event { id, code, name, venue, startsAt, isDeleted: false }`; DB seats 8, 1 row with alice's `userId` | AC-BOOK-01; REQ-11, BR-04 | P1 |
| TC-API-BOOK-02 | Invalid tickets values | API | E capacity 5 | `tickets`: `0`, `-1`, `1.5`, `"2"`, `null`, `true`, missing | 400 `VALIDATION_ERROR [tickets]` each; seats 5; 0 bookings | AC-BOOK-02; BR-02 | P1 |
| TC-API-BOOK-03 | Extra field rejected | API | E capacity 5 | `{ tickets: 1, userId: bob.id }` | 400 `[userId]`; seats unchanged | AC-BOOK-03; SEC-04 | P1 |
| TC-API-BOOK-04 | One ticket | API | E capacity 5 | `{ tickets: 1 }` | 201; seats 4 | AC-BOOK-04; BR-02 | P1 |
| TC-API-BOOK-05 | Exactly all remaining seats | API | E capacity 5 | `{ tickets: 5 }`; then bob `{ tickets: 1 }` | 201, seats 0; then 409 `INSUFFICIENT_SEATS`, seats 0 | AC-BOOK-04, AC-BOOK-05; BR-02, BR-24 | P1 |
| TC-API-BOOK-06 | One more than available | API | E capacity 5 | `{ tickets: 6 }`; `{ tickets: 100000 }` | 409 `INSUFFICIENT_SEATS` ×2; seats 5; 0 bookings | AC-BOOK-05; BR-02 | P1 |
| TC-API-BOOK-07 | Started event | API | `past` P capacity 5 | `{ tickets: 1 }` | 409 `EVENT_STARTED`; seats 5; 0 bookings | AC-BOOK-06; BR-03 | P1 |
| TC-API-BOOK-08 | Started and short of seats | API | `past` P with `seatsAvailable 0` | `{ tickets: 1 }` | 409 `EVENT_STARTED` | AC-BOOK-06; BR-03 | P3 |
| TC-API-BOOK-09 | Unknown, deleted, malformed | API | Deleted D | Book random UUID; book D; `POST /api/events/abc/book` | 404; 404; 400 `[id]`; no bookings | AC-BOOK-07; BR-13, BR-28 | P1 |
| TC-API-BOOK-10 | Admin may book | API | E | admin `{ tickets: 1 }` | 201 | AC-BOOK-11; BR-23 | P2 |
| TC-API-BOOK-11 | Multiple bookings, same event | API | E capacity 10 | alice books 2, then 3 | 201 ×2; 2 rows; seats 5 | AC-BOOK-11; BR-24 | P2 |
| TC-API-BOOK-12 | Historical price integrity | API | E price 50000 | alice books 2; admin PUT price 75000; `GET /api/bookings/me`; alice books 1 | First booking still unit 50000 / total 100000 (response and DB); new booking unit 75000 / total 75000 | AC-BOOK-08; BR-04, BR-22 | P1 |
| TC-API-BOOK-13 | BIGINT total as JSON number | API | E price 10000000, capacity 100000 | Book 100000 tickets; `GET /api/bookings/me` | `totalPriceCents === 1000000000000` and `typeof` number in both bodies | AC-BOOK-12; DEC-055 | P2 |
| TC-API-BOOK-14 | Rollback after decrement | API | E capacity 5 | Call service `bookTickets(randomUUID(), E.id, 2)` (user FK fails after decrement) | Rejects; seats 5; 0 bookings for E | AC-BOOK-10; BR-02 | P1 |
| TC-API-BOOK-15 | Book check order | API | — | No token + body `{ tickets: 0 }`; alice, `/api/events/abc/book` + `{ tickets: 0 }`; alice, random UUID + `{ tickets: 0 }` | 401; 400; 400 (validation before existence) | AC-BOOK-02, AC-BOOK-07; SEC-15 | P3 |
| TC-API-BOOK-16 | tickets schema maximum | API | E capacity 100000 | `{ tickets: 100001 }`; `{ tickets: 2147483648 }`; then `{ tickets: 100000 }` | 400 `VALIDATION_ERROR [tickets]` ×2 (never 500), seats 100000, 0 bookings; then 201, seats 0 | AC-BOOK-13, AC-BOOK-02; BR-02, DEC-063 | P2 |

## 7. My Bookings and Cancellation (API)

### 7.1 `GET /api/bookings/me`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-MYB-01 | Own bookings only | API | alice 2 bookings, bob 1 | alice `GET /api/bookings/me`; bob same | alice: exactly her 2; bob: exactly his 1; no item has `userId` | AC-MYB-01; REQ-13, BR-25, SEC-08 | P1 |
| TC-API-MYB-02 | Order, statuses, shape | API | alice books B1, B2, cancels B1, books B3 | alice lists | `[B3, B2, B1]` by `createdAt` desc; B1 `CANCELLED` with `cancelledAt`; each item has booking shape with event summary | AC-MYB-02; BR-25 | P1 |
| TC-API-MYB-03 | Empty for new user | API | New user | List | 200 `{ items: [] }` | AC-MYB-03 | P2 |
| TC-API-MYB-04 | Deleted event flagged | API | alice booking on E; E deleted | List | Item present, `status CANCELLED`, `event.isDeleted true`, event name/code/venue present | AC-MYB-04; BR-25, BR-13 | P1 |
| TC-API-MYB-05 | Not paginated | API | alice 60 bookings | List | 60 items; no `page`/`total` keys | AC-MYB-02; BR-25 | P3 |
| TC-API-MYB-06 | Tie-break on equal createdAt | API | alice; two bookings inserted with Prisma with the same `createdAt` | List twice | Both calls return the two bookings in `id` descending order | AC-MYB-08; BR-25, DEC-063 | P3 |

### 7.2 `POST /api/bookings/:id/cancel`

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-CAN-01 | Owner cancels | API | E capacity 5; alice booking B (2 tickets); seats 3 | alice cancels B | 200 booking `status CANCELLED`, `cancelledAt` set; DB B `CANCELLED`; seats 5 | AC-CAN-01; REQ-14, BR-05 | P1 |
| TC-API-CAN-02 | Other user forbidden | API | as CAN-01 | bob cancels B | 403 `FORBIDDEN`; B `CONFIRMED`; seats 3 | AC-CAN-02; BR-05, SEC-08 | P1 |
| TC-API-CAN-03 | Admin forbidden on others' booking | API | as CAN-01 | admin cancels B | 403 `FORBIDDEN`; B unchanged | AC-CAN-02; BR-05, SEC-08 | P1 |
| TC-API-CAN-04 | Cancel twice | API | B cancelled at T1, seats 5 | alice cancels B again | 409 `ALREADY_CANCELLED`; `cancelledAt` = T1; seats 5 | AC-CAN-03; BR-05 | P1 |
| TC-API-CAN-05 | Started event | API | as CAN-01, then `startNow(E)` | alice cancels B | 409 `EVENT_STARTED`; B `CONFIRMED`; seats 3 | AC-CAN-04; BR-05 | P1 |
| TC-API-CAN-06 | Unknown and malformed | API | — | Cancel random UUID; cancel `not-a-uuid` | 404 `NOT_FOUND`; 400 `[id]` | AC-CAN-05; BR-28, SEC-19 | P1 |
| TC-API-CAN-07 | Cancel check order (DEC-059) | API | B cancelled; B2 on started event | No token + `not-a-uuid`; bob cancels B; bob cancels B2; bob cancels random UUID | 401; 403; 403; 404 | AC-CAN-05; SEC-15 | P2 |
| TC-API-CAN-08 | Booking of deleted upcoming event | API | alice booking on E; E deleted | alice cancels | 409 `ALREADY_CANCELLED`; seats unchanged | AC-CAN-07; BR-13 | P1 |
| TC-API-CAN-09 | Booking of deleted started event | API | `past` P with alice `CONFIRMED` booking (Prisma); P deleted | alice cancels | 409 `EVENT_STARTED`; booking `CONFIRMED`; seats unchanged | AC-CAN-07; DEC-057 | P2 |
| TC-API-CAN-10 | Cancelled and started | API | B cancelled, then `startNow(E)` | alice cancels B | 409 `ALREADY_CANCELLED` | AC-CAN-03 | P3 |
| TC-API-CAN-11 | Released seats are bookable | API | E capacity 2; alice books 2 (sold out) | alice cancels; bob books 2 | 200; 201; seats 0 | AC-CAN-01; BR-05 | P2 |
| TC-API-CAN-12 | Cancel body rules | API | E capacity 10; alice bookings B1, B2, B3 | Cancel B1 with body `{ "reason": "x" }`; B1 with no body; B2 with `{}` | 400 `VALIDATION_ERROR [reason]`, B1 still `CONFIRMED`, seats unchanged; then 200; 200 | AC-CAN-12; BR-05, SEC-04, DEC-063 | P2 |

## 8. Admin (API) — authorisation and add-seats

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-API-ADM-01 | Authorisation matrix | API | E upcoming; alice and admin tokens | Table-driven over the rows of §8.1 with each persona | Exactly the statuses in §8.1; for every 403, event and booking rows unchanged | AC-ADM-01; SEC-06, SEC-15 | P1 |
| TC-API-ADM-02 | USER with invalid body gets 403 | API | alice | `POST /api/events {}`; `POST /api/events/:id/add-seats { seats: 0 }` | 403 each (not 400) | AC-ADM-01; SEC-15 | P2 |
| TC-API-ADM-03 | Add seats success | API | E capacity 10, 3 booked (seats 7) | admin add-seats `{ seats: 5 }` | 200 event `capacity 15`, `seatsAvailable 12`; DB same | AC-ADM-02; REQ-12, BR-12 | P1 |
| TC-API-ADM-04 | Sold-out event becomes bookable | API | E capacity 5, sold out | add-seats 5; alice books 1 | 200 (`capacity 10`, seats 5); 201, seats 4 | AC-ADM-03; BR-12 | P1 |
| TC-API-ADM-05 | seats validation | API | E capacity 10 | `seats`: 0, -1, 1.5, `"5"`, missing, 100001; `{ seats: 1, note: "x" }`; then `{ seats: 1 }` | 400 `[seats]`/`[note]` ×7, E unchanged; last 200 capacity 11 | AC-ADM-04; BR-12 | P1 |
| TC-API-ADM-06 | Cumulative capacity cap | API | E capacity 1; F capacity 100 | E +99999; E +1; F +100000 | 200 capacity 100000; 400 `VALIDATION_ERROR`, capacity still 100000; 400, F unchanged | AC-ADM-05; DEC-055 | P1 |
| TC-API-ADM-07 | Add seats unknown / deleted / malformed | API | Deleted D | add-seats random UUID; D; `/api/events/abc/add-seats` | 404; 404; 400 `[id]` | AC-ADM-06; BR-13, BR-28 | P1 |
| TC-API-ADM-08 | Add seats to started event | API | `past` P | add-seats `{ seats: 5 }` | 409 `EVENT_STARTED`; P unchanged | AC-ADM-06; BR-07 | P1 |
| TC-API-ADM-09 | Add-seats check order (DEC-063) | API | `past` P with capacity 99990 (Prisma) | alice add-seats `{ seats: 0 }`; admin add-seats `/api/events/<random UUID>` `{ seats: 20 }`; admin add-seats P `{ seats: 20 }` | 403; 404; 409 `EVENT_STARTED` (state before the ceiling 400) | AC-ADM-15; BR-12 | P2 |

### 8.1 Authorisation matrix (expected status per persona, valid body)

| Endpoint | Anonymous | USER (alice) | ADMIN | Owner-only notes |
|---|---|---|---|---|
| `GET /api/health` | 200 | 200 | 200 | — |
| `GET /api/events` | 401 | 200 | 200 | — |
| `GET /api/events?includePast=true` | 401 | 403 | 200 | — |
| `GET /api/events/search` | 401 | 200 | 200 | — |
| `POST /api/events` | 401 | 403 | 201 | — |
| `PUT /api/events/:id` | 401 | 403 | 200 | — |
| `DELETE /api/events/:id` | 401 | 403 | 204 | — |
| `POST /api/events/:id/add-seats` | 401 | 403 | 200 | — |
| `POST /api/events/:id/book` | 401 | 201 | 201 | — |
| `GET /api/bookings/me` | 401 | 200 (own) | 200 (own) | — |
| `POST /api/bookings/:id/cancel` (alice's booking) | 401 | 200 (alice) / 403 (bob) | 403 | Owner only, admins included |

## 9. Concurrency (CONC)

All end with `expectInventoryInvariant(eventId)` and assert that no response was 500. Cases marked "×5" run in a loop with a fresh event each iteration.

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-CONC-BOOK-01 | 20 parallel single-ticket bookings vs 5 seats (×5) | CONC | E capacity 5; 20 distinct users | `Promise.all` of 20 × `book { tickets: 1 }` | Exactly 5 × 201, 15 × 409 `INSUFFICIENT_SEATS`, no other status; DB seats 0; exactly 5 `CONFIRMED` rows, sum tickets 5 | AC-BOOK-09; REQ-11, BR-02, BR-10 | P1 |
| TC-CONC-BOOK-02 | 10 parallel two-ticket bookings vs 5 seats (×5) | CONC | E capacity 5; 10 users | 10 × `book { tickets: 2 }` | 2 × 201, 8 × 409; seats 1; sum tickets 4 | AC-BOOK-09; BR-02 | P2 |
| TC-CONC-CAN-01 | Concurrent double cancel | CONC | E capacity 5; alice B (2), seats 3 | `Promise.all` 2 × cancel B; repeat on a fresh booking with 10 × cancel | Exactly one 200, others 409 `ALREADY_CANCELLED`; seats 5 each time; B `CANCELLED` | AC-CAN-06; BR-05 | P1 |
| TC-CONC-CAN-02 | Cancel vs delete (×10) | CONC | E capacity 10; alice B (2), seats 8 | `Promise.all([cancel B by alice, DELETE E by admin])` | DELETE 204; cancel 200 or 409 `ALREADY_CANCELLED`; B `CANCELLED`; seats 10 if cancel was 200, else 8; zero `CONFIRMED` for E; no deadlock 500 | AC-CAN-08; BR-05, BR-13 | P1 |
| TC-CONC-EVT-01 | Book vs delete (×5) | CONC | E capacity 20; 10 users | `Promise.all([DELETE E, ...10 × book { tickets: 1 }])` | DELETE 204; each book 201 or 404; afterwards zero `CONFIRMED` bookings for E | AC-EVT-18, AC-EVT-20; BR-13 | P1 |
| TC-CONC-EVT-02 | Parallel create same code | CONC | admin | 2 × create `PAR-01` in parallel | One 201, one 409 `EVENT_CODE_TAKEN`; 1 row | AC-EVT-07; BR-01 | P2 |
| TC-CONC-ADM-01 | Add seats vs book (×5) | CONC | E capacity 5; 10 users | `Promise.all` 10 × add-seats `{ seats: 1 }` + 10 × book `{ tickets: 1 }` | All add-seats 200; k bookings 201 with 5 ≤ k ≤ 10, others 409 `INSUFFICIENT_SEATS`; capacity 15; seats 15 − k | AC-ADM-07; BR-10, BR-12 | P1 |
| TC-CONC-ADM-02 | Parallel add-seats at the cap | CONC | E capacity 99990 | 2 × add-seats `{ seats: 10 }` in parallel | One 200, one 400 `VALIDATION_ERROR`; capacity 100000 (never above), because the ceiling is in the conditional update (DEC-063) | AC-ADM-05, AC-ADM-15; DEC-055 | P2 |
| TC-CONC-AUTH-01 | Parallel register same email | CONC | — | 2 × register `new@x.com` in parallel | One 201, one 409 `EMAIL_TAKEN`; 1 row | AC-AUTH-06; BR-17 | P2 |

## 10. Frontend (UNIT / UI)

### 10.1 Pure modules (UNIT)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-UNIT-UI-01 | `getBookState` | UNIT | Fixed `now` | Cases: `startsAt = now`; `startsAt = now − 1 ms`, seats 3; `startsAt = now + 1 ms`, seats 0; started and seats 0; upcoming seats 3 | "Started"; "Started"; "Sold out"; "Started"; "Book" (enabled) | AC-UI-08; REQ-20, BR-02, BR-03 | P1 |
| TC-UNIT-UI-02 | `canCancel` | UNIT | Fixed `now` | CONFIRMED + future + not deleted; CANCELLED + future; CONFIRMED + `startsAt = now`; CONFIRMED + future + `isDeleted` | true; false; false; false | AC-CAN-09; REQ-21, BR-05 | P1 |
| TC-UNIT-UI-03 | `formatPrice` | UNIT | — | 0, 149900, 10000000 | "Free", "₹1,499.00", "₹1,00,000.00" | AC-UI-13; BR-04 | P2 |
| TC-UNIT-UI-04 | Rupees to paise | UNIT | — | "0.29", "1499", "1499.5", "1000.50" | 29, 149900, 149950, 100050 | AC-UI-13, AC-SRCH-10 | P2 |
| TC-UNIT-UI-05 | Date filter bounds | UNIT | `TZ=Asia/Kolkata` | from `2027-03-14`; to `2027-03-14` | `2027-03-13T18:30:00.000Z`; `2027-03-14T18:29:59.999Z` | AC-SRCH-10; DEC-061 | P2 |
| TC-UNIT-UI-06 | `formatDateTime` | UNIT | `TZ=Asia/Kolkata`, locale en-IN | `2027-03-14T14:00:00.000Z` | "Sun, 14 Mar 2027, 7:30 pm IST" | AC-UI-13 | P3 |
| TC-UNIT-UI-07 | `api.ts` adds token and parses errors | UNIT | `auth.token` in localStorage; stubbed `fetch` | Call GET; stub 409 envelope with code; stub 400 with `details`; stub rejected fetch | Request has `Authorization: Bearer <token>`; throws typed error exposing `status`, `code`, `details`; network error typed separately | AC-UI-05, AC-UI-11; REQ-05 | P1 |
| TC-UNIT-UI-08 | `api.ts` 401 handling | UNIT | `onUnauthorized` spy | 401 on `GET /api/events`; 401 on `POST /api/auth/login` | Spy called once for the first; not called for login | AC-UI-03, AC-UI-05; DEC-060 | P1 |
| TC-UNIT-UI-09 | Events request builder | UNIT | — | `{}`; `{ category: 'CONCERT', name: '' }`; `{ name: ' rock ' }` | `/api/events?page=1&pageSize=12`; `/api/events/search?category=CONCERT&page=1&pageSize=12`; `name=rock` | AC-SRCH-09; DEC-061 | P2 |
| TC-UNIT-UI-10 | Error copy mapping | UNIT | — | `errorMessage(new ApiError(409, 'INSUFFICIENT_SEATS', 'server text'), 'booking')`; same for `EVENT_STARTED` in the cancel context; an `ApiError` with an unmapped code and message `server text` | Mapped copy from SCREEN-SPECIFICATIONS §3.3 / §5.4 / §6.3 (not `server text`); context-specific copy; `server text` as the fallback | AC-UI-16; DEC-063 | P2 |

### 10.2 Auth screens, guards and shell (UI)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-UI-AUTH-01 | Login client validation | UI | `/login` | Submit empty; type `bad` email and submit | "Enter your email.", "Enter your password."; "Enter a valid email address."; `fetch` not called | AC-UI-02; REQ-17 | P2 |
| TC-UI-AUTH-02 | Login success | UI | Stub 200 `{ token, user }`; came from `/bookings` | Submit valid credentials | localStorage `auth.token`, `auth.user` set; navigates to `/bookings` (else `/events`) | AC-UI-03, AC-UI-01; REQ-17 | P1 |
| TC-UI-AUTH-03 | Login 401 and 429 | UI | Stub 401 then 429 | Submit twice | Alert "Invalid email or password." (`role="alert"`), still on `/login`, storage untouched, no session-ended notice; then "Too many attempts. Wait a minute, then try again." | AC-UI-03; BR-19, SEC-02 | P1 |
| TC-UI-AUTH-04 | Register success | UI | `/login?mode=register`; stub 201 | Fill name, email, 8-char password; submit | Hint "8 to 72 characters." visible; navigates to `/events`; toast "Welcome, Priya Sharma. Your account is ready." | AC-UI-04; REQ-03, REQ-17 | P1 |
| TC-UI-AUTH-05 | Register client password rule | UI | register mode | 7-char password; submit | "Use 8 to 72 characters."; no request | AC-UI-04; BR-18 | P2 |
| TC-UI-AUTH-06 | Register server errors | UI | Stub 409 `EMAIL_TAKEN`; then 400 with `details [{ field: 'name' }]` | Submit; click "Log in instead"; resubmit | Email field error with link; link switches to login keeping email; name field shows server message | AC-UI-04; BR-17 | P2 |
| TC-UI-AUTH-07 | Submitting state | UI | Stub pending fetch | Submit login | Button disabled, `aria-busy="true"`, label "Logging in…" | AC-UI-03 | P3 |
| TC-UI-AUTH-08 | Route guards | UI | Memory router | No token → `/events`, `/bookings`, `/admin/events`; USER → `/admin/events`; ADMIN → `/admin/events`; `/`; authed → `/login` | `/login` ×3; `/events`; admin page; `/events`; `/events` | AC-UI-01, AC-ADM-08; REQ-05, SEC-06 | P1 |
| TC-UI-AUTH-09 | Global 401 logout | UI | Logged in; events query stub 401 | Render `/events` | `auth.token`/`auth.user` removed; query cache cleared; at `/login` with "Your session has ended. Log in again to continue." | AC-UI-05; REQ-05 | P1 |
| TC-UI-AUTH-10 | Logout and role nav | UI | USER then ADMIN | Render shell; click "Log out" | USER nav lacks "Manage events", ADMIN has it; logout clears storage, lands on `/login` | AC-UI-06, AC-ADM-08 | P2 |

### 10.3 Events page and booking (UI)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-UI-EVT-01 | Card content | UI | Stub page with priced, free and sold-out events | Render `/events` | Name, venue, category, code, date "… IST", "₹1,499.00", "Free", "34 of 200 seats left", "Sold out" | AC-UI-07; REQ-18, REQ-15 | P2 |
| TC-UI-EVT-02 | Image placeholder | UI | One event `imageUrl null`, one with URL | Render; fire `error` on the image | Placeholder shown for both | AC-UI-07; DEC-004 | P3 |
| TC-UI-EVT-03 | Loading state | UI | Pending fetch | Render | 6 skeletons `aria-hidden`; region `aria-busy="true"`; "Loading events…" | AC-UI-12; REQ-23 | P2 |
| TC-UI-EVT-04 | Empty state | UI | Stub `{ items: [], total: 0 }`, as USER then ADMIN | Render | "No upcoming events yet."; ADMIN also sees "Create an event" link | AC-UI-12 | P2 |
| TC-UI-EVT-05 | Error state | UI | Stub 500 then 200 | Render; click "Try again" | "We couldn't load events." alert; retry renders cards | AC-UI-12 | P2 |
| TC-UI-EVT-06 | Load more | UI | Stub page 1 (12, total 13), page 2 (1) | Click "Load more" | 13 cards; request `page=2`; "That's every upcoming event." | AC-UI-12; BR-26 | P2 |
| TC-UI-EVT-07 | Text is escaped | UI | Event name/description `<script>alert(1)</script>` | Render card; open dialog | Literal text visible; no `script` element created | AC-UI-14; SEC-17 | P2 |
| TC-UI-BOOK-01 | Book enabled | UI | Upcoming, seats 3 | Click "Book" | Button enabled; dialog opens (`showModal`) with event name | AC-UI-08; REQ-20 | P1 |
| TC-UI-BOOK-02 | Sold out disabled | UI | Upcoming, seats 0 | Render | `getByRole('button', { name: 'Sold out' })` disabled; no dialog on click | AC-UI-08, AC-NFR-03; REQ-20, BR-02 | P1 |
| TC-UI-BOOK-03 | Started disabled | UI | `startsAt` past, seats 3; second card past and seats 0 | Render | Both buttons "Started" and disabled | AC-UI-08; REQ-20, BR-03 | P1 |
| TC-UI-BOOK-04 | Quantity and live total | UI | Seats 3, price 149900 | Open dialog; click "Increase tickets" twice | Default 1 / "₹1,499.00"; − disabled at 1; at 3 + disabled and total "₹4,497.00" in `aria-live` region | AC-UI-09; BR-02 | P1 |
| TC-UI-BOOK-05 | Client ticket validation | UI | Seats 3 | Type 0, 1.5, 4; click Confirm each time | "Enter a whole number of tickets, 1 or more." ×2; "Only 3 seats are left."; `fetch` not called | AC-UI-09; BR-02 | P1 |
| TC-UI-BOOK-06 | Request and pending | UI | Pending POST stub | Set 2; Confirm; press Escape | Body `{"tickets":2}` (number); "Booking…" disabled `aria-busy`; dialog stays open | AC-UI-10; REQ-11 | P2 |
| TC-UI-BOOK-07 | Success state | UI | Stub 201 with `totalPriceCents 299800` | Confirm | "You're booked" focused; "2 tickets", total "₹2,998.00" from response; invalidation of `['events']` and `['bookings','me']` (spy) | AC-UI-10; BR-04 | P1 |
| TC-UI-BOOK-08 | INSUFFICIENT_SEATS | UI | Stub 409, refetch returns seats 1, then seats 0 | Confirm 3 tickets | Mapped message; events refetched; max clamped to 1; at 0 Confirm replaced by "This event just sold out." | AC-UI-11; BR-02 | P1 |
| TC-UI-BOOK-09 | EVENT_STARTED and NOT_FOUND | UI | Stub 409 `EVENT_STARTED`; then 404 | Confirm | "This event has already started and can't be booked." / "This event is no longer available."; Confirm hidden | AC-UI-11; BR-03 | P2 |
| TC-UI-BOOK-10 | Network or 500 | UI | Stub rejected fetch | Confirm | "Can't reach the server…"; Confirm still enabled | AC-UI-11 | P3 |
| TC-UI-NFR-01 | Dialog keyboard and focus | UI | Upcoming card | Focus Book, press Enter; Tab through; Escape | Focus inside dialog; focus returns to the Book button after close | AC-NFR-02; REQ-23 | P2 |
| TC-UI-NFR-02 | Explicit focus return and fallbacks | UI | jsdom dialog polyfill (whose `close()` does not move focus, so only explicit restoration passes) | (a) Open cancel dialog, click "Keep booking"; (b) book the last seat and click "Done"; (c) open add-seats from a row, press Escape | (a) `document.activeElement` is the card's "Cancel booking" button; (b) the card heading (the Book button is now disabled "Sold out"); (c) the row's Add seats button | AC-NFR-13, AC-NFR-02; REQ-23, DEC-063 | P2 |

### 10.4 Filter bar (UI)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-UI-SRCH-01 | Endpoint switch | UI | Stub both endpoints | Render (no filters); choose Category Concert; Search | First call `/api/events?page=1&pageSize=12`; then `/api/events/search?category=CONCERT&page=1&pageSize=12` | AC-SRCH-09; REQ-19 | P1 |
| TC-UI-SRCH-02 | Client range checks | UI | — | To before From; Search. Max 100, Min 500; Search | "End date must be on or after the start date."; "Maximum price must be at least the minimum."; no request | AC-SRCH-10; BR-15 | P2 |
| TC-UI-SRCH-03 | Filtered empty and Clear | UI | Search stub returns empty | Filter; Search; click "Clear filters" | "No events match these filters."; fields reset; next call to `/api/events` | AC-SRCH-11; REQ-19 | P2 |
| TC-UI-SRCH-04 | Server details mapped | UI | Stub 400 `details [{ field: 'from' }]` | Search | Message under From field | AC-SRCH-10 | P3 |

### 10.5 My Bookings and cancel (UI)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-UI-MYB-01 | List content | UI | Stub 3 bookings | Render `/bookings` | "3 bookings"; cards in API order; "2 tickets × ₹1,499.00", total "₹2,998.00", booked-on date, code | AC-MYB-05; REQ-21, BR-04 | P2 |
| TC-UI-MYB-02 | Status badges | UI | Upcoming CONFIRMED; started CONFIRMED; CANCELLED; CANCELLED + deleted | Render | "Confirmed"; "Confirmed" + "Event has started"; "Cancelled" + date; "Cancelled" + "Event removed" badge + "Cancelled {date}" | AC-MYB-06, AC-NFR-03; REQ-21 | P1 |
| TC-UI-MYB-03 | Page states | UI | Pending; `{ items: [] }`; 500 | Render each | Skeletons + "Loading your bookings…"; "You haven't booked anything yet." + "Browse events" → `/events`; "We couldn't load your bookings." + "Try again" | AC-MYB-07; REQ-23 | P2 |
| TC-UI-CAN-01 | Cancel button only when eligible | UI | The four bookings of MYB-02 | Render | "Cancel booking" only on the upcoming CONFIRMED card | AC-CAN-09; REQ-21, BR-05 | P1 |
| TC-UI-CAN-02 | Confirmation dialog | UI | Eligible booking | Click "Cancel booking"; click "Keep booking" | Dialog "Cancel this booking?" with focus on "Keep booking"; closes; `fetch` not called | AC-CAN-10, AC-NFR-02 | P2 |
| TC-UI-CAN-03 | Cancel success | UI | Stub 200 | Open dialog; confirm | POST `/api/bookings/:id/cancel`; "Cancelling…" while pending; toast "Booking cancelled. 2 tickets released."; `['bookings','me']` and `['events']` invalidated | AC-CAN-10; REQ-14, REQ-21 | P1 |
| TC-UI-CAN-04 | Cancel errors | UI | Stub 409 `ALREADY_CANCELLED`, 409 `EVENT_STARTED`, 403, 404 (separate renders) | Confirm | Mapped copy from SCREEN-SPECIFICATIONS §6.3; button becomes "Close"; bookings refetched | AC-CAN-11; BR-05 | P2 |

### 10.6 Admin screen (UI)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-UI-ADM-01 | Table and row actions | UI | ADMIN; stub started, sold-out, upcoming events | Render `/admin/events` | Request has `includePast=true&pageSize=50`; statuses "Started", "Sold out", "Upcoming"; started row shows only Delete + "Started events can't be edited." | AC-ADM-09; REQ-22, BR-07 | P1 |
| TC-UI-ADM-02 | Create event | UI | Stub 201 | New event; fill code ` arj-24 `, price 1499.00, capacity 200, future date; leave image/description empty; submit | Body `code "arj-24"` trimmed, `ticketPriceCents 149900`, `capacity 200`, `startsAt` ISO UTC, no `imageUrl`/`description` keys; toast "Event created."; `['events']` invalidated | AC-ADM-10; REQ-06, REQ-22 | P1 |
| TC-UI-ADM-03 | Create errors | UI | Stub 409 `EVENT_CODE_TAKEN`; then 400 `details [{ field: 'ticketPriceCents' }]` | Submit | "This event code is already in use. Choose another." under Code, values kept; server message under Ticket price | AC-ADM-10; BR-01 | P1 |
| TC-UI-ADM-04 | Create client validation | UI | — | Code `ab`, capacity 0, image `ftp://x`; submit | Field messages from SCREEN-SPECIFICATIONS §7.1; no request | AC-ADM-10; BR-20, BR-21 | P2 |
| TC-UI-ADM-05 | Edit event | UI | Upcoming row; stub 200 then 409 `EVENT_STARTED` | Edit; change name; save; repeat | Pre-filled; capacity read-only text "Capacity 200. Use Add seats to increase it."; PUT body has no `capacity`/`seatsAvailable`; toast "Changes saved."; second time alert "This event has started and can no longer be changed." and refetch | AC-ADM-11; REQ-09, BR-09 | P1 |
| TC-UI-ADM-06 | Add seats | UI | Row 34 / 200; stub 200 | Add seats; type 0, then 100001, then 50; submit | "Enter a whole number of seats, 1 or more."; "Capacity can't exceed 100,000. You can add up to 99,800 seats."; no request; preview "New totals: 84 of 250"; body `{ seats: 50 }`; toast "Added 50 seats to Arijit Live." | AC-ADM-12; REQ-12 | P2 |
| TC-UI-ADM-07 | Delete confirmation | UI | Stub 204; then 404 | Delete; confirm | Copy mentions bookings cancelled and seats not restored; focus "Keep event"; toast "Event deleted. Its confirmed bookings were cancelled."; `['events']` and `['bookings','me']` invalidated; 404 → "This event was already deleted." | AC-ADM-13; REQ-10, REQ-22 | P1 |
| TC-UI-ADM-08 | Page states and names | UI | Pending; empty; 500 | Render | Table skeleton + "Loading events…"; "No events yet." + "New event"; "We couldn't load events." + "Try again"; action buttons named e.g. "Edit Arijit Live" | AC-ADM-14, AC-ADM-09 | P3 |

## 11. End-to-end (E2E) and manual checks

### 11.1 Playwright (DEC-045)

| ID | Title | Layer | Preconditions / setup | Steps | Expected result | Covers | Pri |
|---|---|---|---|---|---|---|---|
| TC-E2E-BOOK-01 | Flow 1: register → book → cancel | E2E | Test DB reset + seed (admin, upcoming event with ≥ 5 seats) | Register a new user; land on `/events`; Book 2 tickets; see "You're booked"; View my bookings; Cancel booking; confirm | Booking card "Confirmed" with correct total; after cancel "Cancelled" and toast; back on `/events` the seat count is restored | AC-UI-04, AC-UI-10, AC-CAN-10, AC-MYB-05; REQ-03, REQ-11, REQ-14, REQ-17, REQ-18, REQ-20, REQ-21 | P1 |
| TC-E2E-BOOK-02 | Flow 3: sold-out disabled Book | E2E | Seed includes a sold-out upcoming event | Log in as user; find the card | Button "Sold out" is disabled; seats line "Sold out"; clicking opens no dialog | AC-UI-08; REQ-20, BR-02 | P1 |
| TC-E2E-ADM-01 | Flow 2: admin create → add seats → delete | E2E | Seeded admin | Log in as admin; New event (capacity 2); add 3 seats; check "5 / 5"; Delete with confirmation | Row appears; seats updated; after delete the row is gone and the event is absent from `/events` | AC-ADM-10, AC-ADM-12, AC-ADM-13; REQ-06, REQ-10, REQ-12, REQ-22 | P1 |
| TC-E2E-NFR-01 | Accessibility scan | E2E | Logged in as user and as admin | Run `AxeBuilder` with tags `wcag2a, wcag2aa, wcag21aa, wcag22aa` on `/login`, `/events` (+ booking dialog), `/bookings` (+ cancel dialog), `/admin/events` (+ event dialog) | Zero violations with impact serious or critical | AC-NFR-01; REQ-23 | P1 |
| TC-E2E-NFR-02 | Responsive widths | E2E | — | Each screen at 360, 768, 1024, 1440 px | `document.documentElement.scrollWidth <= clientWidth`; "Menu" button below 768 px; admin rows stacked at 360 px | AC-NFR-05; REQ-23 | P2 |
| TC-E2E-NFR-03 | Reduced motion | E2E | `reducedMotion: 'reduce'` | Open and close booking dialog; trigger toast | Computed `transition-duration`/`animation-duration` of dialog and toast ≈ 0 s or opacity-only | AC-NFR-04; REQ-23 | P3 |

### 11.2 Checks outside the automated suite

These have no TC ID because they are not automated tests; their results are recorded in the test report or submission checklist only after being performed.

| Check | Procedure | Covers |
|---|---|---|
| Keyboard pass | Complete login, book, cancel, create, add seats and delete using only the keyboard | AC-NFR-02 |
| Performance | PERF-01..06 in [QUALITY-CHECKLIST.md](./QUALITY-CHECKLIST.md): measure p95 of `GET /api/events` and `/search` against seed data; record the measured number (DEC-063) | AC-NFR-06; NFR-03 |
| Browser smoke | Run the three E2E journeys manually in Edge, Firefox and Safari (latest 2) | AC-NFR-12; NFR-10 |
| Design review | Impeccable critique/audit of the four screens (DEC-033) | REQ-23 |
| Code review of stack | Confirm React + Vite + TS + Tailwind + React Router + TanStack Query | AC-UI-15; REQ-16 |
| Rate limit on dev server | 11 logins in a minute against `npm run dev` → 429 | AC-AUTH-12; SEC-03 |

## 12. Requirements traceability matrix

Phase names are the implementation phases P0 Setup, P1 Auth, P2 Events, P3 Booking, P4 Cancellation, P5 Frontend foundation, P6 Customer UI, P7 Admin UI, P8 E2E and polish, P9 Delivery (task breakdown in [IMPLEMENTATION-PLAN.md](../06-delivery/IMPLEMENTATION-PLAN.md)).

### 12.1 REQ

| ID | FR | API endpoint / UI screen | AC | TC | Phase |
|---|---|---|---|---|---|
| REQ-01 | FR-70 (stack), NFR-06 | Backend (Express + TS) | — (code review) | Whole API suite runs on it | P0 Setup |
| REQ-02 | NFR-09 | PostgreSQL 16 via Prisma | AC-NFR-10, AC-NFR-11 | TC-API-NFR-01, 02, 09, 10; all API/CONC tests use the real test DB | P0 Setup |
| REQ-03 | FR-01, FR-02, FR-03, FR-07 | `POST /api/auth/register`; `/login?mode=register` | AC-AUTH-01..06, 12, 13; AC-UI-04 | TC-API-AUTH-01..10, 16; TC-CONC-AUTH-01; TC-UI-AUTH-04..06; TC-E2E-BOOK-01 | P1 Auth; P5 Frontend foundation |
| REQ-04 | FR-04, FR-05, FR-07 | `POST /api/auth/login`; `/login` | AC-AUTH-07..09, 12, 16; AC-UI-02, 03 | TC-API-AUTH-11..17, 25; TC-UNIT-AUTH-02; TC-UI-AUTH-01..03, 07 | P1 Auth; P5 Frontend foundation |
| REQ-05 | FR-06, FR-72 | All protected endpoints; `RequireAuth`, `RequireAdmin` | AC-AUTH-10, 11, 14; AC-UI-01, 05 | TC-API-AUTH-18..23; TC-UNIT-AUTH-01; TC-UNIT-UI-07, 08; TC-UI-AUTH-08, 09 | P1 Auth; P5 Frontend foundation |
| REQ-06 | FR-11, FR-60, FR-62 | `POST /api/events`; admin create dialog | AC-EVT-01..07; AC-ADM-01, 10; AC-AUTH-15 | TC-API-EVT-01..12; TC-API-AUTH-15, 24; TC-API-ADM-01; TC-CONC-EVT-02; TC-UI-ADM-02..04; TC-E2E-ADM-01 | P2 Events; P7 Admin UI |
| REQ-07 | FR-13, FR-14 | `GET /api/events`; `/events` | AC-EVT-08..10; AC-NFR-06 | TC-API-EVT-13..16; PERF checks (QUALITY-CHECKLIST) | P2 Events |
| REQ-08 | FR-20, FR-21 | `GET /api/events/search` | AC-SRCH-01..08, 12; AC-NFR-06 | TC-API-SRCH-01..14; PERF checks (QUALITY-CHECKLIST) | P2 Events |
| REQ-09 | FR-15, FR-16, FR-60 | `PUT /api/events/:id`; edit dialog | AC-EVT-11..17; AC-ADM-11 | TC-API-EVT-17..26; TC-UI-ADM-05 | P2 Events; P7 Admin UI |
| REQ-10 | FR-17, FR-60 | `DELETE /api/events/:id`; delete confirmation | AC-EVT-18..21; AC-ADM-13 | TC-API-EVT-27..30; TC-CONC-EVT-01; TC-CONC-CAN-02; TC-UI-ADM-07; TC-E2E-ADM-01 | P2 Events; P4 Cancellation (booking side effects); P7 Admin UI |
| REQ-11 | FR-30 | `POST /api/events/:id/book`; booking dialog | AC-BOOK-01, 02, 04, 07, 09, 10, 13; AC-UI-10 | TC-API-BOOK-01..16; TC-CONC-BOOK-01, 02; TC-UI-BOOK-06, 07; TC-E2E-BOOK-01 | P3 Booking; P6 Customer UI |
| REQ-12 | FR-60, FR-61 | `POST /api/events/:id/add-seats`; add-seats dialog | AC-ADM-02..07, 12, 15 | TC-API-ADM-03..09; TC-CONC-ADM-01, 02; TC-UI-ADM-06; TC-E2E-ADM-01 | P2 Events; P3 Booking (concurrency); P7 Admin UI |
| REQ-13 | FR-40 | `GET /api/bookings/me` | AC-MYB-01..04, 08 | TC-API-MYB-01..06 | P3 Booking |
| REQ-14 | FR-50..FR-53 | `POST /api/bookings/:id/cancel` | AC-CAN-01..08, 12 | TC-API-CAN-01..12; TC-CONC-CAN-01, 02; TC-UI-CAN-03; TC-E2E-BOOK-01 | P4 Cancellation |
| REQ-15 | FR-10, FR-11 | Event model and responses | AC-EVT-01, 03, 22; AC-UI-07 | TC-API-EVT-01, 31; TC-UI-EVT-01 | P2 Events |
| REQ-16 | FR-70 | Frontend app | AC-UI-15; AC-NFR-12 | Code review (§11.2); all UI tests | P5 Frontend foundation |
| REQ-17 | FR-71, FR-72 | `/login` | AC-UI-01..06, 16 | TC-UI-AUTH-01..10; TC-UNIT-UI-10; TC-E2E-BOOK-01 | P5 Frontend foundation |
| REQ-18 | FR-73 | `/events` | AC-UI-07, 12..14 | TC-UI-EVT-01..07; TC-UNIT-UI-03, 06; TC-E2E-BOOK-01 | P6 Customer UI |
| REQ-19 | FR-74 | `/events` filter bar | AC-SRCH-09..11 | TC-UI-SRCH-01..04; TC-UNIT-UI-04, 05, 09 | P6 Customer UI |
| REQ-20 | FR-75, FR-76 | Event card Book button; booking dialog | AC-UI-08..11, 16; AC-NFR-03 | TC-UNIT-UI-01, 10; TC-UI-BOOK-01..10; TC-E2E-BOOK-01, 02 | P6 Customer UI |
| REQ-21 | FR-76, FR-77 | `/bookings` | AC-MYB-05..07; AC-CAN-09..11 | TC-UNIT-UI-02; TC-UI-MYB-01..03; TC-UI-CAN-01..04; TC-E2E-BOOK-01 | P6 Customer UI |
| REQ-22 | FR-14, FR-78 | `/admin/events` | AC-EVT-10; AC-ADM-08..14 | TC-UI-ADM-01..08; TC-UI-AUTH-08, 10; TC-E2E-ADM-01 | P7 Admin UI |
| REQ-23 | FR-79; NFR-04, NFR-05 | All screens | AC-NFR-01..05, 12, 13; AC-UI-12; AC-MYB-07; AC-ADM-14 | TC-E2E-NFR-01..03; TC-UI-NFR-01, 02; TC-UI-EVT-03..05; TC-UI-MYB-03; TC-UI-ADM-08; manual checks §11.2 | P6 Customer UI; P7 Admin UI; P8 E2E and polish |
| REQ-24 | NFR-07 | TDD process | — | Whole suite; test/feat/refactor commit sequence (DEC-042) | All phases; verified P9 Delivery |
| REQ-25 | NFR-06 | Code structure | — | Code review; TC-UNIT-NFR-02 | All phases |
| REQ-26 | — | Git history | — | SUBMISSION-CHECKLIST §3 | All phases; verified P9 Delivery |
| REQ-27 | — | Commit trailers | — | SUBMISSION-CHECKLIST §3 | All phases; verified P9 Delivery |
| REQ-28 | — | README "My AI Usage" | — | SUBMISSION-CHECKLIST §1 | P9 Delivery |
| REQ-29 | — | Interview readiness | — | SUBMISSION-CHECKLIST §10 | P9 Delivery |

### 12.2 BR

| ID | FR | API endpoint / UI screen | AC | TC | Phase |
|---|---|---|---|---|---|
| BR-01 | FR-12 | `POST`/`PUT /api/events`; event dialog | AC-EVT-07, 16; AC-ADM-10 | TC-API-EVT-11, 12, 20, 25; TC-CONC-EVT-02; TC-UNIT-NFR-02; TC-UI-ADM-03 | P2 Events; P7 Admin UI |
| BR-02 | FR-31, FR-32, FR-75 | `POST /book`; booking dialog | AC-BOOK-02..05, 09, 10, 13; AC-UI-08, 09, 11 | TC-API-BOOK-02..06, 14, 16; TC-CONC-BOOK-01, 02; TC-UNIT-UI-01; TC-UI-BOOK-02, 04, 05, 08; TC-E2E-BOOK-02 | P3 Booking; P6 Customer UI |
| BR-03 | FR-33, FR-75 | `POST /book`; Book button | AC-BOOK-06; AC-UI-08, 11 | TC-API-BOOK-07, 08; TC-UNIT-UI-01; TC-UI-BOOK-03, 09 | P3 Booking; P6 Customer UI |
| BR-04 | FR-16, FR-34 | `POST /book`; Booking model; success state | AC-BOOK-01, 08, 12; AC-UI-10 | TC-API-BOOK-01, 12, 13; TC-UI-BOOK-07; TC-UI-MYB-01 | P3 Booking; P6 Customer UI |
| BR-05 | FR-50..FR-53, FR-77 | `POST /cancel`; My Bookings | AC-CAN-01..12 | TC-API-CAN-01..12; TC-CONC-CAN-01, 02; TC-UNIT-UI-02; TC-UI-CAN-01..04 | P4 Cancellation; P6 Customer UI |
| BR-06 | FR-11 | `POST /api/events` | AC-EVT-06 | TC-API-EVT-10 | P2 Events |
| BR-07 | FR-16, FR-61 | `PUT`, `add-seats`, `DELETE` | AC-EVT-14, 19; AC-ADM-06, 09, 11 | TC-API-EVT-22, 28; TC-API-ADM-08; TC-UI-ADM-01, 05 | P2 Events; P3 Booking; P7 Admin UI |
| BR-08 | FR-16 | `PUT /api/events/:id` | AC-EVT-15 | TC-API-EVT-23, 24 | P2 Events |
| BR-09 | FR-15 | `PUT /api/events/:id` | AC-EVT-13; AC-ADM-11 | TC-API-EVT-21; TC-UI-ADM-05 | P2 Events |
| BR-10 | NFR-01 | DB CHECK; all seat writes | AC-NFR-11; AC-BOOK-09; AC-CAN-06; AC-ADM-07, 15 | TC-API-NFR-09, 10; all TC-CONC-* | P0 Setup; P3 Booking |
| BR-11 | FR-11 | `POST /api/events` | AC-EVT-01, 05 | TC-API-EVT-01, 08, 09 | P2 Events |
| BR-12 | FR-61 | `POST /add-seats` | AC-ADM-02..06, 15 | TC-API-ADM-03..09; TC-CONC-ADM-01, 02 | P2 Events; P3 Booking (concurrency) |
| BR-13 | FR-17 | `DELETE /api/events/:id` | AC-EVT-17..20; AC-MYB-04; AC-CAN-07, 08 | TC-API-EVT-26..29; TC-API-BOOK-09; TC-API-MYB-04; TC-API-CAN-08, 09; TC-API-ADM-07; TC-CONC-EVT-01; TC-CONC-CAN-02 | P2 Events; P4 Cancellation |
| BR-14 | FR-13, FR-14 | `GET /api/events` | AC-EVT-08, 10 | TC-API-EVT-13, 16 | P2 Events |
| BR-15 | FR-20, FR-21 | `GET /api/events/search` | AC-SRCH-01..07, 10, 12 | TC-API-SRCH-01..11, 14; TC-UI-SRCH-02 | P2 Events; P6 Customer UI |
| BR-16 | FR-01 | `POST /register` | AC-AUTH-01, 05 | TC-API-AUTH-01, 08, 09 | P1 Auth |
| BR-17 | FR-03 | `POST /register` | AC-AUTH-03, 06 | TC-API-AUTH-02, 10, 12; TC-CONC-AUTH-01 | P1 Auth |
| BR-18 | FR-01 | `POST /register` | AC-AUTH-02..04 | TC-API-AUTH-03..07; TC-UI-AUTH-05 | P1 Auth |
| BR-19 | FR-05 | `POST /login` | AC-AUTH-08, 16; AC-UI-03 | TC-API-AUTH-13, 25; TC-UNIT-AUTH-02; TC-UI-AUTH-03 | P1 Auth |
| BR-20 | FR-11 | `POST`/`PUT /api/events` | AC-EVT-02 | TC-API-EVT-02, 03; TC-UI-ADM-04 | P2 Events |
| BR-21 | FR-10, FR-11 | `POST`/`PUT /api/events` | AC-EVT-03, 04 | TC-API-EVT-04..07; TC-UI-ADM-04 | P2 Events |
| BR-22 | FR-16, FR-34 | `PUT /api/events/:id`; bookings | AC-BOOK-08 | TC-API-BOOK-12 | P3 Booking |
| BR-23 | FR-30 | `POST /book` | AC-BOOK-11 | TC-API-BOOK-10 | P3 Booking |
| BR-24 | FR-32, FR-34 | `POST /book` | AC-BOOK-04, 11 | TC-API-BOOK-05, 11 | P3 Booking |
| BR-25 | FR-40 | `GET /api/bookings/me` | AC-MYB-01, 02, 04, 08 | TC-API-MYB-01, 02, 04, 05, 06 | P3 Booking |
| BR-26 | FR-13, FR-20 | List and search pagination | AC-EVT-09; AC-SRCH-06, 08 | TC-API-EVT-14, 15; TC-API-SRCH-09, 12; TC-UI-EVT-06 | P2 Events |
| BR-27 | FR-06 | Auth middleware | AC-AUTH-11 | TC-API-AUTH-22, 23 | P1 Auth |
| BR-28 | FR-15, FR-17, FR-30, FR-50 | All `:id` routes | AC-EVT-17, 21; AC-BOOK-07; AC-CAN-05; AC-ADM-06 | TC-API-EVT-26, 30; TC-API-BOOK-09; TC-API-CAN-06; TC-API-ADM-07 | P2 Events; P3 Booking; P4 Cancellation |

### 12.3 DEL (mapped to the submission checklist, not tests)

| ID | FR | Artefact | AC | Checklist item | Phase |
|---|---|---|---|---|---|
| DEL-01 | — | Public repo link or git bundle | — | [SUBMISSION-CHECKLIST §7](../06-delivery/SUBMISSION-CHECKLIST.md#7-submission-format) | P9 Delivery |
| DEL-02 | — | Root README (explanation, setup, screenshots, "My AI Usage") | — | [SUBMISSION-CHECKLIST §1](../06-delivery/SUBMISSION-CHECKLIST.md#1-readme) | P9 Delivery |
| DEL-03 | NFR-07 | `docs/TEST-REPORT.md` generated from real runs (`scripts/generate-test-report.mjs`) | — | [SUBMISSION-CHECKLIST §2](../06-delivery/SUBMISSION-CHECKLIST.md#2-test-report-and-tdd) | P8 E2E and polish; P9 Delivery |
| DEL-04 | — | `prompts/` raw session exports | — | [SUBMISSION-CHECKLIST §4](../06-delivery/SUBMISSION-CHECKLIST.md#4-prompts-folder) | All phases; verified P9 Delivery |
| DEL-05 | — | Live deployment on Render + Vercel (DEC-066) | — | [SUBMISSION-CHECKLIST §8](../06-delivery/SUBMISSION-CHECKLIST.md#8-optional-live-deployment) | P9 Delivery |
| DEL-06 | — | Fresh repository, original work | — | [SUBMISSION-CHECKLIST §6](../06-delivery/SUBMISSION-CHECKLIST.md#6-fresh-repository-and-originality) | P0 Setup; verified P9 Delivery |
| DEL-07 | — | Git bundle procedure (if chosen) | — | [SUBMISSION-CHECKLIST §7](../06-delivery/SUBMISSION-CHECKLIST.md#7-submission-format) | P9 Delivery |

## 13. Open points

1. **Inventory invariant helper vs DEC-057.** Resolved by DEC-063 item 3: the equation is asserted for non-deleted events only.
2. **`tickets` upper bound.** Resolved by DEC-063 item 1 (TC-API-BOOK-16).
3. **Add-seats cap check order and atomicity.** Resolved by DEC-063 item 2 (TC-API-ADM-09, TC-CONC-ADM-02).
4. **Health-check stub point.** Resolved by DEC-063 item 11 (`vi.spyOn` on the Prisma call, TC-API-NFR-02).
5. **Phase mapping.** Checked against [IMPLEMENTATION-PLAN.md](../06-delivery/IMPLEMENTATION-PLAN.md): add-seats is built in P2 Events (T-P2.11, T-P2.12) with its concurrency test in P3 Booking (T-P3.8); delete's booking side effects are in P4 Cancellation (T-P4.5).
6. **Rate-limit test seam.** Resolved by DEC-063 item 11 (`createApp({ rateLimit: true })`, TC-API-AUTH-16).
