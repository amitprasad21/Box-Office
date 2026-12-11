# API Specification

REST API contract for the Event Ticket Booking System backend (Express + TypeScript + Prisma + PostgreSQL 16).
This document is the single source for endpoint behaviour, request and response shapes, error codes and the API test scenarios. It also contains the API error conventions, which earlier planning listed as a separate `API-ERROR-CONVENTIONS.md`.

**Sources:** the assessment PDF (p.1–2), [REQUIREMENTS-REGISTER.md](../discovery/REQUIREMENTS-REGISTER.md) (REQ, BR, DEL IDs) and [DECISION-LOG.md](../discovery/DECISION-LOG.md) (DEC IDs).

**Related documents:**
[BUSINESS-RULES.md](./BUSINESS-RULES.md) ·
[INVENTORY-AND-CONCURRENCY.md](./INVENTORY-AND-CONCURRENCY.md) ·
[AUTHENTICATION-AND-SECURITY.md](./AUTHENTICATION-AND-SECURITY.md) ·
[DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md) ·
[SYSTEM-ARCHITECTURE.md](../02-architecture/SYSTEM-ARCHITECTURE.md) ·
[TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md) ·
[TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md)

---

## Contents

1. [Conventions](#1-conventions)
2. [Error conventions](#2-error-conventions)
3. [Endpoint summary](#3-endpoint-summary)
4. [Shared resource shapes](#4-shared-resource-shapes)
5. [Endpoints](#5-endpoints)
   - 5.1 [GET /api/health](#51-get-apihealth)
   - 5.2 [POST /api/auth/register](#52-post-apiauthregister)
   - 5.3 [POST /api/auth/login](#53-post-apiauthlogin)
   - 5.4 [GET /api/events](#54-get-apievents)
   - 5.5 [GET /api/events/search](#55-get-apieventssearch)
   - 5.6 [POST /api/events](#56-post-apievents)
   - 5.7 [PUT /api/events/:id](#57-put-apieventsid)
   - 5.8 [DELETE /api/events/:id](#58-delete-apieventsid)
   - 5.9 [POST /api/events/:id/book](#59-post-apieventsidbook)
   - 5.10 [POST /api/events/:id/add-seats](#510-post-apieventsidadd-seats)
   - 5.11 [GET /api/bookings/me](#511-get-apibookingsme)
   - 5.12 [POST /api/bookings/:id/cancel](#512-post-apibookingsidcancel)
6. [Open points](#6-open-points)

---

## 1. Conventions

| Topic | Convention | Source |
|---|---|---|
| Base path | Every route is mounted under `/api`. There is no version segment. | PDF p.1, DEC-027 |
| Content type | Requests with a body send `Content-Type: application/json`. All responses with a body are `application/json; charset=utf-8`. `DELETE /api/events/:id` returns `204` with no body. | DEC-023 |
| JSON casing | All JSON keys are camelCase (`ticketPriceCents`, `seatsAvailable`, `startsAt`). Enum values are UPPER_SNAKE (`CONCERT`, `CONFIRMED`, `ADMIN`). | DEC-027 |
| Strict bodies and queries | Request bodies **and** the list/search query strings are validated with Zod **strict** schemas. Any unknown key (for example `role` on register, `capacity` on update, or `sort=name` on search) is rejected with `400 VALIDATION_ERROR`. | DEC-013, DEC-032, DEC-058 |
| String input | All string inputs are trimmed before validation, so length limits apply to the trimmed value. `email` is also lowercased and limited to 254 characters. `password` is the exception: it is never trimmed, and its limit is 8–72 **UTF-8 bytes** (the bcrypt input limit). | DEC-058 |
| Body size | `express.json({ limit: '100kb' })`. A larger body is rejected with `400 VALIDATION_ERROR` (field `body`). | DEC-058 |
| Unknown routes | Any unmatched path or method under `/api` returns `404 NOT_FOUND` in the standard error envelope. | DEC-058 |
| Ports | API on `PORT` 4000 in development; the Vite dev server on 5173 proxies `/api` to it. | DEC-060 |
| Sensitive fields | `passwordHash` is never returned. `deletedAt` is never returned; bookings expose `event.isDeleted` instead. | DEC-027, DEC-014 |
| Authentication header | `Authorization: Bearer <jwt>`. HS256, payload `{ sub: <userId> }`, expiry 24 h. On every authenticated request the middleware loads the user by `sub`; a missing user gives `401`. Authorisation uses the role currently stored in the database, never a token claim. | DEC-009, DEC-029, DEC-032 |
| Access levels | **Public** (no token), **Authenticated** (any valid token, `USER` or `ADMIN`), **Admin** (`role = ADMIN`), **Owner** (authenticated and owns the booking). | DEC-001, DEC-005 |
| Pagination | Applies to `GET /api/events` and `GET /api/events/search` only. Query `page` (integer ≥ 1, default 1) and `pageSize` (integer 1–50, default 12). Response envelope `{ items, page, pageSize, total }`, where `total` is the number of matching rows across all pages. A `page` beyond the last page returns `200` with `items: []`. `GET /api/bookings/me` is not paginated. | DEC-024 |
| Sorting | Event lists are always sorted by `startsAt` ascending; the client cannot change the sort. Bookings are sorted by `createdAt` descending (newest first), then by `id` descending as a tie-break so the order is deterministic. | DEC-021, DEC-027, DEC-063 |
| Empty query values | On `GET /api/events/search`, a parameter whose value is empty or whitespace only (for example `name=` or `venue=%20`) is treated as absent, not rejected. | DEC-063 |
| Body-less POSTs | `POST /api/bookings/:id/cancel` takes no body. No body or `{}` is accepted; a body with any field is rejected with `400 VALIDATION_ERROR` (strict empty schema). | DEC-063 |
| Dates and times | ISO 8601 strings in UTC with a `Z` suffix and millisecond precision on output, for example `2027-01-16T14:00:00.000Z`. Inputs must be ISO 8601 date-times with an explicit offset (`Z` or `+05:30`); they are converted to UTC and stored as `timestamptz`. The browser displays them in local time. | DEC-017 |
| "Now" | "Started", "upcoming" and "must be in the future" are all decided against the **database clock**. Each service reads it once per transaction (or once per read-only request) with a parameterless `SELECT now()` (`$queryRaw`) and passes that value into the Prisma filters and comparisons. The API server clock is never used for these rules. | DEC-017, DEC-018, DEC-056 |
| Money | Integer paise, currency INR, never floats. Example: `149900` = ₹1,499.00. Fields end in `Cents` for historical naming (`ticketPriceCents`, `unitPriceCents`, `totalPriceCents`, `minPriceCents`, `maxPriceCents`); the unit is paise. `ticketPriceCents` and `unitPriceCents` are `INTEGER`; `totalPriceCents` is `BIGINT` in the database (Prisma `BigInt`) and is serialised as a plain JSON **number** (its maximum, 100,000 × 10,000,000 = 10¹², is below 2⁵³). The frontend formats with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`. | DEC-015, DEC-055 |
| Identifiers | All ids are UUIDs. Path parameters `:id` are validated as UUIDs; a malformed value gives `400 VALIDATION_ERROR` (field `id`), a well-formed but unknown value gives `404 NOT_FOUND`. | DEC-017, DEC-027 |
| Route ordering | `GET /api/events/search` is registered **before** any `/api/events/:id` route, so `search` is never parsed as an `:id` (which would otherwise produce `400` for a malformed UUID). A test asserts this. | DEC-027 |
| Check order | Each request is checked in this order and stops at the first failure: **authentication (401) → authorisation (403) → validation (400) → existence (404) → state conflict (409)**. Cancel, PUT and add-seats have documented exceptions (notes below). | Brief, DEC-023, DEC-059 |
| Rate limiting | `express-rate-limit` on `/api/auth/*`: 10 requests per minute per IP, then `429 RATE_LIMITED`. Disabled when `NODE_ENV=test`. Behind a proxy the client IP comes from Express `trust proxy`, set by the `TRUST_PROXY` env var (default off; `1` on Render). | DEC-030, DEC-060 |
| CORS and headers | `helmet` defaults; CORS allowlist is the single origin in `FRONTEND_ORIGIN`. In development the Vite dev server proxies `/api`. | DEC-032 |

**Check-order note (ownership, DEC-059).** For `POST /api/bookings/:id/cancel` the "is this your booking?" check needs the booking row, so the order there is 401 → 400 (malformed id) → 404 (unknown booking) → 403 (not owner) → 409. Role-based 403s (admin routes, `includePast`) do not need a row and always come before validation.

**Check-order note (state rules that need the row, DEC-059).** On `PUT /api/events/:id` the order is 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (new `startsAt` not in the future) → 409 `EVENT_CODE_TAKEN`. "A changed `startsAt` must be in the future" can only be evaluated once the current event is known, but it still returns `400 VALIDATION_ERROR`. The same pattern applies to the add-seats capacity ceiling (DEC-055): 404 → 409 `EVENT_STARTED` → 400 (resulting `capacity` above 100,000), see 5.10.

---

## 2. Error conventions

### 2.1 Envelope

Every non-2xx response (except `503` from `/api/health`, see 5.1) uses one shape (DEC-023):

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 3 seats are available for this event."
  }
}
```

| Key | Type | Presence | Meaning |
|---|---|---|---|
| `error.code` | string | always | Machine-readable code from the table in 2.2. The frontend branches on this, never on `message`, and shows its own copy mapped from the code; the server `message` is only a fallback for unmapped codes (DEC-063). |
| `error.message` | string | always | Human-readable English sentence, safe to show to the user. Never contains stack traces, SQL, tokens or passwords. |
| `error.details` | array of `{ field, message }` | only for `VALIDATION_ERROR` | One entry per failing field. `field` is a dot path relative to its source (`tickets`, `id`, `pageSize`); for unknown keys it is the unknown key name. |

### 2.2 Error code table

| Code | HTTP | When | Example message |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Body, query or path fails the Zod schema (missing field, wrong type, out of range such as `tickets` > 100,000, unknown key or query param, any field in a cancel body, malformed UUID, malformed JSON, body over 100 kB); `from > to`; `minPriceCents > maxPriceCents`; `startsAt` not in the future on create or when changed on update; add-seats that would take `capacity` above 100,000. | `Request validation failed.` |
| `UNAUTHENTICATED` | 401 | No `Authorization` header, malformed header, bad signature, expired token, token whose user no longer exists; wrong email or password on login. | `Authentication required.` / `Invalid email or password.` (login, exact text) |
| `FORBIDDEN` | 403 | Non-admin calls an admin route; non-admin sends `includePast=true`; caller is not the booking owner on cancel (admins included). | `You do not have permission to perform this action.` |
| `NOT_FOUND` | 404 | Event id unknown or soft-deleted; booking id unknown; unmatched `/api` route or method. | `Event not found.` / `Booking not found.` / `Route not found.` |
| `EVENT_CODE_TAKEN` | 409 | Create or update with a `code` that (after trim + uppercase) already belongs to another event, including a soft-deleted one (codes of deleted events stay reserved, DEC-057). | `Event code MBL-MUM-2027 is already in use.` |
| `EMAIL_TAKEN` | 409 | Register with an email (lowercased) that already exists. | `An account with this email already exists.` |
| `INSUFFICIENT_SEATS` | 409 | `tickets` exceeds `seatsAvailable` at the moment of the atomic decrement (includes sold-out events). | `Only 3 seats are available for this event.` |
| `EVENT_STARTED` | 409 | Book, cancel, update or add seats when the event's `startsAt <= now()`. | `This event has already started.` |
| `ALREADY_CANCELLED` | 409 | Cancel a booking whose status is already `CANCELLED` (including bookings cancelled by an event deletion). | `This booking is already cancelled.` |
| `RATE_LIMITED` | 429 | More than 10 requests per minute per IP on `/api/auth/*`. | `Too many requests. Please try again in a minute.` |
| `INTERNAL_ERROR` | 500 | Any unexpected error. The stack is logged server-side only. | `Something went wrong. Please try again later.` |

Messages other than the login message are illustrative; tests assert on `status` and `error.code`, and on the exact login message (to prove the generic response).

### 2.3 Validation error example

`POST /api/events` with an empty name, a negative price, a lower-case code containing a space and an unknown key:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      { "field": "code", "message": "Code must be 3-20 characters: A-Z, 0-9 or hyphen." },
      { "field": "name", "message": "Name must be between 1 and 120 characters." },
      { "field": "ticketPriceCents", "message": "Ticket price must be an integer between 0 and 10000000." },
      { "field": "seatsAvailable", "message": "Unrecognized key." }
    ]
  }
}
```

### 2.4 How errors are produced

- Services throw typed application errors (one class carrying `status` and `code`); a single Express error middleware maps them to the envelope.
- `ZodError` → `400 VALIDATION_ERROR` with `details` built from the issues.
- Body-parser JSON syntax errors → `400 VALIDATION_ERROR` with `details: [{ "field": "body", "message": "Malformed JSON." }]`. Body-parser `entity.too.large` (body over 100 kB) → `400 VALIDATION_ERROR` with `details: [{ "field": "body", "message": "Request body is too large." }]` (DEC-058).
- A final catch-all handler after the routers → `404 NOT_FOUND` for any unmatched `/api` path or method (DEC-058).
- Prisma unique-constraint violation (`P2002`) on `Event.code` → `409 EVENT_CODE_TAKEN`; on `User.email` → `409 EMAIL_TAKEN`. This covers the race where two requests pass a pre-check at the same time.
- Anything else → `500 INTERNAL_ERROR` with the generic message; the logger records the stack, method and path, but never the body of auth requests, tokens or the `Authorization` header (DEC-032).

---

## 3. Endpoint summary

| # | Method | Path | Access | Success | Requirements | Decisions |
|---|---|---|---|---|---|---|
| 1 | GET | `/api/health` | Public | 200 `{ "status": "ok" }` / 503 | — (supporting) | DEC-026 |
| 2 | POST | `/api/auth/register` | Public, rate-limited | 201 `{ token, user }` | REQ-03, REQ-05, REQ-17 | DEC-002, DEC-022, DEC-025, DEC-028, DEC-030, DEC-032 |
| 3 | POST | `/api/auth/login` | Public, rate-limited | 200 `{ token, user }` | REQ-04, REQ-05, REQ-17 | DEC-009, DEC-022, DEC-028, DEC-030 |
| 4 | GET | `/api/events` | Authenticated; `includePast=true` admin only | 200 page | REQ-07, REQ-18 | DEC-001, DEC-021, DEC-024 |
| 5 | GET | `/api/events/search` | Authenticated | 200 page | REQ-08, REQ-19 | DEC-001, DEC-022, DEC-024, DEC-027 |
| 6 | POST | `/api/events` | Admin | 201 event | REQ-06, REQ-15, REQ-22, BR-01 | DEC-004, DEC-012, DEC-015, DEC-016, DEC-017, DEC-020 |
| 7 | PUT | `/api/events/:id` | Admin | 200 event | REQ-09, REQ-22, BR-01 | DEC-013, DEC-015, DEC-020 |
| 8 | DELETE | `/api/events/:id` | Admin | 204 | REQ-10, REQ-22 | DEC-014 |
| 9 | POST | `/api/events/:id/book` | Authenticated (admins may book) | 201 booking | REQ-11, REQ-20, BR-02, BR-03, BR-04 | DEC-005, DEC-008, DEC-015, DEC-017, DEC-019 |
| 10 | POST | `/api/events/:id/add-seats` | Admin | 200 event | REQ-12, REQ-22 | DEC-012, DEC-020, DEC-022 |
| 11 | GET | `/api/bookings/me` | Authenticated | 200 `{ items: booking[] }` | REQ-13, REQ-21, BR-04 | DEC-014, DEC-021, DEC-027 |
| 12 | POST | `/api/bookings/:id/cancel` | Authenticated, booking owner only | 200 booking | REQ-14, REQ-21, BR-05 | DEC-018, DEC-032 |

There is deliberately no `GET /api/events/:id` and no `GET /api/auth/me` (DEC-003, DEC-026).

---

## 4. Shared resource shapes

### 4.1 Reference data used in all examples

| Name | Value |
|---|---|
| User Priya (role `USER`) | id `3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34`, name `Priya Sharma`, email `priya.sharma@example.com` |
| User Arjun (role `USER`) | id `5b7d9f13-2c4e-4a6b-8d0f-1e3a5c7b9d42`, name `Arjun Mehta`, email `arjun.mehta@example.com` |
| Admin (seeded) | id `a1c9e7d2-0b3f-4c6a-8e15-2f7d9b4c6e81`, name `Site Admin`, email `admin@example.com` |
| Event A (concert) | id `8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10`, code `MBL-MUM-2027`, price `149900` (₹1,499.00), capacity `500`, starts `2027-01-16T14:00:00.000Z` |
| Event B (conference) | id `e2a4c6d8-3b5f-4a7c-9e1d-6f8b0a2c4e57`, code `DEVSUMMIT-BLR-27`, price `249900` (₹2,499.00), capacity `300`, starts `2027-02-05T03:30:00.000Z` |
| Booking (Priya, Event A) | id `c7e1a3b5-9d2f-4e6a-8b0c-1f3d5e7a9b24`, 2 tickets, unit `149900`, total `299800` (₹2,998.00) |
| Token | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.<payload>.<signature>` (placeholder, not a real token) |

Examples are taken "now" = `2026-12-11T10:15:30.000Z`.

### 4.2 `user`

```json
{
  "id": "3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34",
  "name": "Priya Sharma",
  "email": "priya.sharma@example.com",
  "role": "USER"
}
```

### 4.3 `event`

```json
{
  "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
  "code": "MBL-MUM-2027",
  "name": "Monsoon Beats Live",
  "venue": "Bandra Kurla Arena, Mumbai",
  "category": "CONCERT",
  "description": "An evening of indie and fusion acts under the open sky.",
  "imageUrl": "https://images.example.com/events/monsoon-beats.jpg",
  "startsAt": "2027-01-16T14:00:00.000Z",
  "ticketPriceCents": 149900,
  "capacity": 500,
  "seatsAvailable": 500,
  "createdAt": "2026-12-11T09:00:00.000Z",
  "updatedAt": "2026-12-11T09:00:00.000Z"
}
```

`description` and `imageUrl` are `null` when not set.

### 4.4 `booking`

```json
{
  "id": "c7e1a3b5-9d2f-4e6a-8b0c-1f3d5e7a9b24",
  "tickets": 2,
  "unitPriceCents": 149900,
  "totalPriceCents": 299800,
  "status": "CONFIRMED",
  "createdAt": "2026-12-11T10:15:30.000Z",
  "cancelledAt": null,
  "event": {
    "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
    "code": "MBL-MUM-2027",
    "name": "Monsoon Beats Live",
    "venue": "Bandra Kurla Arena, Mumbai",
    "startsAt": "2027-01-16T14:00:00.000Z",
    "isDeleted": false
  }
}
```

`event.isDeleted` is `true` when the event was soft-deleted (`deletedAt IS NOT NULL`); the booking still shows the event's name (DEC-014). `userId` is not returned because bookings are only ever returned to their owner.

### 4.5 `page`

```json
{ "items": [ /* event */ ], "page": 1, "pageSize": 12, "total": 2 }
```

---

## 5. Endpoints

### 5.1 GET /api/health

**Purpose.** Liveness and database readiness check for local runs, Docker Compose and an optional deployment (DEL-05).
**Requirements / decisions.** Supporting endpoint; DEC-026.
**Authentication.** None. **Authorisation.** None. Not rate-limited.
**Path params.** None. **Query params.** None. **Request body.** None.

**Success — 200**

```json
{ "status": "ok" }
```

**Errors**

| Condition | Status | Code |
|---|---|---|
| Database query `SELECT 1` fails or times out | 503 | None: body is `{ "status": "unavailable" }` (DEC-058), not the error envelope |

```json
{ "status": "unavailable" }
```

**Business rules.** None.
**Database operations.** One trivial query through the Prisma client (`SELECT 1` via `$queryRaw` with no user input). No writes.

**Test scenarios**
- Happy path: database up → 200 `{ "status": "ok" }`.
- No `Authorization` header is required (call without token → 200).
- Database unavailable (the API test stubs the Prisma `$queryRaw` call with `vi.spyOn` to reject, DEC-063) → 503 `{ "status": "unavailable" }`, no DB error text.

---

### 5.2 POST /api/auth/register

**Purpose.** Create a new `USER` account and log it in immediately.
**Requirements / decisions.** REQ-03, REQ-05, REQ-17; DEC-002, DEC-022, DEC-025, DEC-028, DEC-030, DEC-032.
**Authentication.** None. **Authorisation.** None. Rate-limited (10/min/IP).
**Path params.** None. **Query params.** None.

**Request body**

```json
{
  "name": "Priya Sharma",
  "email": "Priya.Sharma@example.com",
  "password": "Monsoon#2027"
}
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | Trimmed; then 1–100 characters. |
| `email` | string | yes | Trimmed and lowercased; valid email format, at most 254 characters. Lowercased before uniqueness check and storage. |
| `password` | string | yes | 8–72 **UTF-8 bytes** (bcrypt limit), not trimmed. Hashed with bcryptjs cost 12 (cost 4 when `NODE_ENV=test`). Never logged or returned. |
| any other key (e.g. `role`) | — | — | Rejected: strict schema → 400. |

**Success — 201**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.<payload>.<signature>",
  "user": {
    "id": "3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34",
    "name": "Priya Sharma",
    "email": "priya.sharma@example.com",
    "role": "USER"
  }
}
```

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid field, password < 8 or > 72 bytes, email > 254 characters, unknown key such as `role`, malformed JSON | 400 | `VALIDATION_ERROR` |
| Email (lowercased) already registered | 409 | `EMAIL_TAKEN` |
| More than 10 auth requests/min from this IP | 429 | `RATE_LIMITED` |
| Unexpected failure | 500 | `INTERNAL_ERROR` |

**Business rules.** Role is always `USER`; admins exist only via the seed script (DEC-002, DEC-031). Registration returns a token so the client is logged in (DEC-025). Token payload is `{ sub: user.id }`, 24 h expiry.
**Database operations.** Hash password; insert `User` (`email` lowercased, `role` default `USER`). A unique violation on `email` (`P2002`) is mapped to `EMAIL_TAKEN`, so two simultaneous registrations with the same email yield one 201 and one 409. No transaction needed (single insert).

**Test scenarios**
- Happy path: 201, body has `token` and `user` with `role: "USER"`; no `passwordHash` key anywhere in the response; stored email is lowercase.
- Returned token works on `GET /api/events` (200).
- Stored `passwordHash` is not equal to the plain password and verifies with bcrypt.
- Boundaries: name length 0 → 400, 1 → 201, 100 → 201, 101 → 400; name of only spaces → 400 (trimmed); password 7 bytes → 400, 8 → 201, 72 → 201, 73 → 400; 25 three-byte characters (75 bytes) → 400; email of 254 characters → 201, 255 → 400.
- Invalid email format → 400 with `details[0].field = "email"`.
- Body containing `"role": "ADMIN"` → 400 `VALIDATION_ERROR`, no user created.
- Missing body / malformed JSON → 400.
- Duplicate email → 409 `EMAIL_TAKEN`; duplicate with different case (`PRIYA.SHARMA@EXAMPLE.COM`) → 409.
- Rate limit (limiter enabled for one test with `createApp({ rateLimit: true })`, DEC-063) → 11th request within a minute → 429 `RATE_LIMITED`.

---

### 5.3 POST /api/auth/login

**Purpose.** Exchange email and password for a JWT.
**Requirements / decisions.** REQ-04, REQ-05, REQ-17; DEC-009, DEC-022, DEC-028, DEC-030.
**Authentication.** None. **Authorisation.** None. Rate-limited (10/min/IP).
**Path params.** None. **Query params.** None.

**Request body**

```json
{ "email": "priya.sharma@example.com", "password": "Monsoon#2027" }
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `email` | string | yes | Trimmed and lowercased; must be a well-formed email address. |
| `password` | string | yes | Non-empty string of at most 200 characters, not trimmed. The 8–72-byte policy applies at registration only, so a policy change never locks out existing users (DEC-063). |
| any other key | — | — | Rejected → 400. |

**Success — 200**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.<payload>.<signature>",
  "user": {
    "id": "3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34",
    "name": "Priya Sharma",
    "email": "priya.sharma@example.com",
    "role": "USER"
  }
}
```

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing field, wrong type, invalid email format, empty password or password over 200 characters, unknown key, malformed JSON | 400 | `VALIDATION_ERROR` |
| Unknown email **or** wrong password (identical response, message `Invalid email or password.`) | 401 | `UNAUTHENTICATED` |
| More than 10 auth requests/min from this IP | 429 | `RATE_LIMITED` |
| Unexpected failure | 500 | `INTERNAL_ERROR` |

**Business rules.** Generic credential error so the endpoint cannot be used to discover registered emails (DEC-022). The admin logs in through the same endpoint; the response `user.role` is `ADMIN`.
**Database operations.** Find `User` by lowercased email; bcrypt-compare. When no user is found, the password is compared against a fixed dummy bcrypt hash so both failure paths take the same time (DEC-060). No writes.

**Test scenarios**
- Happy path: correct credentials → 200 with token and user; no `passwordHash` in response.
- Email given in mixed case → 200.
- Seeded admin logs in → `user.role = "ADMIN"`.
- Wrong password → 401, message exactly `Invalid email or password.`.
- Unknown email → 401 with the identical body to the wrong-password case (assert deep equality).
- Missing `password` → 400; empty `password` → 400; 201-character `password` → 400; a 7-character `password` is not rejected by validation (wrong credentials → 401); invalid email format → 400; extra key → 400.
- Rate limit (limiter enabled with `createApp({ rateLimit: true })`) → 11th request → 429.

---

### 5.4 GET /api/events

**Purpose.** List upcoming events for the dashboard; admins can include past events for management.
**Requirements / decisions.** REQ-07, REQ-18; DEC-001, DEC-021, DEC-024.
**Authentication.** Required. **Authorisation.** Any role; `includePast=true` requires `ADMIN`.
**Path params.** None. **Request body.** None.

**Query params**

| Param | Type | Default | Rules |
|---|---|---|---|
| `page` | integer | 1 | ≥ 1. |
| `pageSize` | integer | 12 | 1–50. |
| `includePast` | `"true"` \| `"false"` | `"false"` | `"true"` allowed for admins only; `"false"` is accepted from anyone (DEC-058). |
| any other param | — | — | Rejected → 400 (strict query schema, DEC-058). |

Example: `GET /api/events?page=1&pageSize=12`

**Success — 200**

```json
{
  "items": [
    {
      "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
      "code": "MBL-MUM-2027",
      "name": "Monsoon Beats Live",
      "venue": "Bandra Kurla Arena, Mumbai",
      "category": "CONCERT",
      "description": "An evening of indie and fusion acts under the open sky.",
      "imageUrl": "https://images.example.com/events/monsoon-beats.jpg",
      "startsAt": "2027-01-16T14:00:00.000Z",
      "ticketPriceCents": 149900,
      "capacity": 500,
      "seatsAvailable": 498,
      "createdAt": "2026-12-11T09:00:00.000Z",
      "updatedAt": "2026-12-11T10:15:30.000Z"
    },
    {
      "id": "e2a4c6d8-3b5f-4a7c-9e1d-6f8b0a2c4e57",
      "code": "DEVSUMMIT-BLR-27",
      "name": "DevSummit Bengaluru 2027",
      "venue": "Bangalore International Exhibition Centre",
      "category": "CONFERENCE",
      "description": null,
      "imageUrl": null,
      "startsAt": "2027-02-05T03:30:00.000Z",
      "ticketPriceCents": 249900,
      "capacity": 300,
      "seatsAvailable": 0,
      "createdAt": "2026-12-11T09:05:00.000Z",
      "updatedAt": "2026-12-11T09:40:00.000Z"
    }
  ],
  "page": 1,
  "pageSize": 12,
  "total": 2
}
```

Event B is sold out (`seatsAvailable: 0`) and is still listed, so the UI can show a disabled "Sold out" button (REQ-20, DEC-021).

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Non-admin sends `includePast=true` | 403 | `FORBIDDEN` |
| `page` < 1 or not an integer, `pageSize` outside 1–50 (not clamped), `includePast` not `true`/`false`, unknown query param | 400 | `VALIDATION_ERROR` |

**Business rules.** Default filter `deletedAt IS NULL AND startsAt > now()`; includes sold-out events. With `includePast=true` (admin), filter is `deletedAt IS NULL` only. Soft-deleted events never appear. Sort `startsAt` ascending.
**Database operations.** Read DB `now()` once (DEC-056), then two read queries through the Prisma client (`findMany` with `skip = (page-1) × pageSize`, `take = pageSize`; `count` with the same filter). Uses the `startsAt` index.

**Test scenarios**
- Happy path: returns only future, non-deleted events sorted by `startsAt` ascending; `total` correct.
- Past event and soft-deleted event are excluded; sold-out future event is included.
- Pagination: 13 events, default page size → page 1 has 12, page 2 has 1, page 3 has `[]` with `total: 13`.
- Boundaries: `pageSize=50` → 200; `pageSize=51` → 400; `pageSize=0` → 400; `page=0` → 400; `page=abc` → 400; unknown param `sort=name` → 400.
- Admin `includePast=true` → past (non-deleted) events included, deleted still excluded.
- User `includePast=true` → 403 `FORBIDDEN`; user `includePast=false` → 200.
- No token → 401; expired token → 401; token of a user deleted from the DB → 401.

---

### 5.5 GET /api/events/search

**Purpose.** Search and filter upcoming events.
**Requirements / decisions.** REQ-08, REQ-19; DEC-001, DEC-022, DEC-024, DEC-027.
**Authentication.** Required. **Authorisation.** Any role.
**Path params.** None. **Request body.** None.
**Routing.** Registered before `/api/events/:id` routes.

**Query params** (all optional, AND-combined)

| Param | Type | Rules |
|---|---|---|
| `name` | string | Trimmed; partial, case-insensitive match on `name` (`contains`, `mode: insensitive`). At most 120 characters; empty or whitespace only → treated as absent (DEC-063). `%` and `_` are matched literally, not as wildcards (DEC-058). |
| `venue` | string | Trimmed; partial, case-insensitive match on `venue`. At most 120 characters; empty or whitespace only → treated as absent (DEC-063). `%` and `_` matched literally. |
| `category` | enum | One of `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `COMEDY`, `OTHER` (exact upper case; anything else → 400). |
| `from` | ISO 8601 date-time | `startsAt >= from` (inclusive). |
| `to` | ISO 8601 date-time | `startsAt <= to` (inclusive). `from > to` → 400. |
| `minPriceCents` | integer | 0–10,000,000; `ticketPriceCents >= minPriceCents`. |
| `maxPriceCents` | integer | 0–10,000,000; `ticketPriceCents <= maxPriceCents`. `min > max` → 400. |
| `page` | integer | ≥ 1, default 1. |
| `pageSize` | integer | 1–50, default 12. |
| any other param | — | Rejected → 400 (strict query schema, DEC-058). `includePast` is not accepted on search. |

Any known parameter sent with an empty or whitespace-only value (`name=`, `category=`, `from=`) is treated as absent before validation (DEC-063).

Example: `GET /api/events/search?name=monsoon&category=CONCERT&from=2027-01-01T00:00:00.000Z&to=2027-01-31T23:59:59.999Z&minPriceCents=100000&maxPriceCents=200000`

**Success — 200**

```json
{
  "items": [
    {
      "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
      "code": "MBL-MUM-2027",
      "name": "Monsoon Beats Live",
      "venue": "Bandra Kurla Arena, Mumbai",
      "category": "CONCERT",
      "description": "An evening of indie and fusion acts under the open sky.",
      "imageUrl": "https://images.example.com/events/monsoon-beats.jpg",
      "startsAt": "2027-01-16T14:00:00.000Z",
      "ticketPriceCents": 149900,
      "capacity": 500,
      "seatsAvailable": 498,
      "createdAt": "2026-12-11T09:00:00.000Z",
      "updatedAt": "2026-12-11T10:15:30.000Z"
    }
  ],
  "page": 1,
  "pageSize": 12,
  "total": 1
}
```

No filters returns the same result set as `GET /api/events` (without `includePast`).

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Unknown `category`; non-ISO `from`/`to`; non-integer or out-of-range price; `from > to`; `minPriceCents > maxPriceCents`; invalid `page`/`pageSize`; unknown query param | 400 | `VALIDATION_ERROR` |

**Business rules.** Always restricted to `deletedAt IS NULL AND startsAt > now()` in addition to the filters; there is no `includePast` on search (DEC-021). Sort `startsAt` ascending.
**Database operations.** Read DB `now()` once, then `findMany` + `count` with a single `where` built from the provided filters (Prisma parameterised; no raw SQL). `%`, `_` and `\` in `name`/`venue` are escaped with a backslash before being passed to `contains`, so they match literally. Uses `startsAt` and `category` indexes.

**Test scenarios**
- Each filter alone narrows results correctly: `name` partial and case-insensitive (`MONSOON` matches), `venue` partial, `category`, `from`, `to`, `minPriceCents`, `maxPriceCents`.
- Combined filters are AND-ed (matching name but wrong category → excluded).
- Inclusive bounds: event at exactly `from` and at exactly `to` is included; price exactly equal to `minPriceCents` and to `maxPriceCents` is included.
- `from = to` (equal) → 200; `from > to` → 400; `minPriceCents = maxPriceCents` → 200; `minPriceCents > maxPriceCents` → 400.
- `from` in the past still returns only upcoming events; deleted events never returned.
- `category=concert` (lower case) → 400 (enum is upper case, DEC-058); `category=MOVIES` → 400.
- Literal wildcards: `name=50%` matches only names containing `50%`, not every event; `name=a_b` does not match `axb`.
- Unknown param (`includePast=true` or `sort=name`) → 400.
- Empty values: `name=&venue=%20%20&category=` → 200, same result as no filters (DEC-063).
- `minPriceCents=-1` → 400; `maxPriceCents=10000001` → 400; `minPriceCents=12.5` → 400.
- Routing: `GET /api/events/search` is not treated as `:id` (no 400 on UUID validation, no 404).
- Pagination as in 5.4. No token → 401.

---

### 5.6 POST /api/events

**Purpose.** Admin creates an event.
**Requirements / decisions.** REQ-06, REQ-15, REQ-22, BR-01; DEC-004, DEC-012, DEC-015, DEC-016, DEC-017, DEC-020.
**Authentication.** Required. **Authorisation.** `ADMIN`.
**Path params.** None. **Query params.** None.

**Request body**

```json
{
  "code": " mbl-mum-2027 ",
  "name": "Monsoon Beats Live",
  "venue": "Bandra Kurla Arena, Mumbai",
  "category": "CONCERT",
  "startsAt": "2027-01-16T19:30:00+05:30",
  "ticketPriceCents": 149900,
  "capacity": 500,
  "description": "An evening of indie and fusion acts under the open sky.",
  "imageUrl": "https://images.example.com/events/monsoon-beats.jpg"
}
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `code` | string | yes | Trimmed, then uppercased; then 3–20 characters matching `^[A-Z0-9-]+$`. Unique across all events, including soft-deleted ones (DEC-057). |
| `name` | string | yes | Trimmed; 1–120 characters. |
| `venue` | string | yes | Trimmed; 1–120 characters. |
| `category` | enum | yes | `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `COMEDY`, `OTHER`. |
| `startsAt` | ISO 8601 date-time | yes | Must be strictly after DB `now()` (DEC-056). Stored as UTC. |
| `ticketPriceCents` | integer | yes | 0–10,000,000 paise (₹0 to ₹1,00,000). Free events allowed. |
| `capacity` | integer | yes | 1–100,000. |
| `description` | string \| null | no | Trimmed; ≤ 2000 characters. Omitted or `null` → stored as `null`. |
| `imageUrl` | string \| null | no | Absolute `http` or `https` URL, ≤ 2048 characters. Omitted or `null` → stored as `null`. |
| `seatsAvailable`, `id`, any other key | — | — | Rejected → 400 (strict). `seatsAvailable` is always set to `capacity`. |

**Success — 201** (the stored event; `startsAt` normalised to UTC, `code` normalised)

```json
{
  "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
  "code": "MBL-MUM-2027",
  "name": "Monsoon Beats Live",
  "venue": "Bandra Kurla Arena, Mumbai",
  "category": "CONCERT",
  "description": "An evening of indie and fusion acts under the open sky.",
  "imageUrl": "https://images.example.com/events/monsoon-beats.jpg",
  "startsAt": "2027-01-16T14:00:00.000Z",
  "ticketPriceCents": 149900,
  "capacity": 500,
  "seatsAvailable": 500,
  "createdAt": "2026-12-11T09:00:00.000Z",
  "updatedAt": "2026-12-11T09:00:00.000Z"
}
```

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Caller is not `ADMIN` | 403 | `FORBIDDEN` |
| Any field rule above fails; `startsAt` not in the future; unknown key; malformed JSON | 400 | `VALIDATION_ERROR` |
| Normalised `code` already used by any event (including soft-deleted ones, DEC-057) | 409 | `EVENT_CODE_TAKEN` |

**Business rules.** BR-01 unique code; DEC-020 future `startsAt`; DEC-012 `seatsAvailable = capacity`.
**Database operations.** Read DB `now()` and compare `startsAt` with it; then a single `create` on `Event`. Unique index on `code` enforces BR-01; `P2002` → `EVENT_CODE_TAKEN` (covers concurrent creates with the same code). DB CHECK constraints back up the seat and price rules.

**Test scenarios**
- Happy path: 201; `seatsAvailable === capacity`; `code` returned uppercased and trimmed; `startsAt` given with `+05:30` returned as UTC `Z`.
- Optional fields omitted → 201 with `description: null`, `imageUrl: null`.
- Event appears in `GET /api/events` afterwards.
- Code boundaries: 2 chars → 400, 3 → 201, 20 → 201, 21 → 400; `MBL_MUM` (underscore) → 400; `mbl-mum-2027` stored as `MBL-MUM-2027`.
- Name/venue 0 → 400, 120 → 201, 121 → 400; description 2000 → 201, 2001 → 400.
- `imageUrl` `ftp://…` → 400; `not a url` → 400; 2049 characters → 400.
- Price: 0 → 201, 10,000,000 → 201, -1 → 400, 10,000,001 → 400, 1499.5 → 400, `"149900"` (string) → 400.
- Capacity: 0 → 400, 1 → 201, 100,000 → 201, 100,001 → 400.
- `startsAt` in the past or equal to now → 400; invalid date string → 400.
- Body with `seatsAvailable` → 400.
- Unknown `category` → 400.
- Duplicate code → 409 `EVENT_CODE_TAKEN`; duplicate differing only in case/whitespace (`mbl-mum-2027`) → 409; code of a soft-deleted event → 409.
- Body over 100 kB → 400.
- User token → 403; no token → 401; user token with invalid body → 403 (authorisation before validation).

---

### 5.7 PUT /api/events/:id

**Purpose.** Admin updates an event's details. Seat counts are not editable here.
**Requirements / decisions.** REQ-09, REQ-22, BR-01; DEC-013, DEC-015, DEC-020.
**Authentication.** Required. **Authorisation.** `ADMIN`.

**Path params**

| Param | Rules |
|---|---|
| `id` | UUID. Malformed → 400; unknown or soft-deleted → 404. |

**Query params.** None.

**Request body** (full replacement of the detail fields, DEC-058: an omitted or `null` `description`/`imageUrl` clears the stored value)

```json
{
  "code": "MBL-MUM-2027",
  "name": "Monsoon Beats Live: Encore",
  "venue": "Bandra Kurla Arena, Mumbai",
  "category": "CONCERT",
  "startsAt": "2027-01-16T14:00:00.000Z",
  "ticketPriceCents": 179900,
  "description": "Extended line-up with two encore sets.",
  "imageUrl": "https://images.example.com/events/monsoon-beats.jpg"
}
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `code` | string | yes | Same as create. Unique among other events, including soft-deleted ones (an unchanged code is not a conflict with itself). |
| `name`, `venue` | string | yes | Trimmed; 1–120 characters. |
| `category` | enum | yes | As create. |
| `startsAt` | ISO 8601 date-time | yes | If different from the stored value, must be strictly after DB `now()`. |
| `ticketPriceCents` | integer | yes | 0–10,000,000. |
| `description` | string \| null | no | Trimmed; ≤ 2000. Omitted or `null` → cleared (`null`). |
| `imageUrl` | string \| null | no | http/https, ≤ 2048. Omitted or `null` → cleared (`null`). |
| `capacity`, `seatsAvailable`, any other key | — | — | Rejected → 400 (strict, DEC-013). |

**Success — 200**

```json
{
  "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
  "code": "MBL-MUM-2027",
  "name": "Monsoon Beats Live: Encore",
  "venue": "Bandra Kurla Arena, Mumbai",
  "category": "CONCERT",
  "description": "Extended line-up with two encore sets.",
  "imageUrl": "https://images.example.com/events/monsoon-beats.jpg",
  "startsAt": "2027-01-16T14:00:00.000Z",
  "ticketPriceCents": 179900,
  "capacity": 500,
  "seatsAvailable": 498,
  "createdAt": "2026-12-11T09:00:00.000Z",
  "updatedAt": "2026-12-11T11:02:10.000Z"
}
```

Priya's existing booking keeps `unitPriceCents: 149900` and `totalPriceCents: 299800` after this price change (BR-04).

**Errors** (in evaluation order, DEC-059)

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Caller is not `ADMIN` | 403 | `FORBIDDEN` |
| Malformed `id`; any body rule fails; `capacity`/`seatsAvailable`/unknown key present | 400 | `VALIDATION_ERROR` |
| Event unknown or soft-deleted | 404 | `NOT_FOUND` |
| Event has started (`startsAt <= now()`) | 409 | `EVENT_STARTED` |
| `startsAt` changed to a value not in the future (evaluated after 404/409, see §1) | 400 | `VALIDATION_ERROR` |
| `code` belongs to another event (deleted or not) | 409 | `EVENT_CODE_TAKEN` |

**Business rules.** DEC-013 (no seat edits), DEC-020 (started events are read-only; changed `startsAt` must be future), BR-01 (unique code), BR-04 (price change never alters existing bookings, because bookings store their own `unitPriceCents` and `totalPriceCents`).
**Database operations.** In one transaction: read DB `now()` (DEC-056); load the event by id where `deletedAt IS NULL` (404 if absent), apply the started and `startsAt` checks against that value, then `updateMany` on `Event` where `id = :id AND deletedAt IS NULL AND startsAt > now()` setting the detail fields. If `count = 0` (the event started or was deleted between load and write), re-diagnose as 404 or 409 `EVENT_STARTED`. `P2002` on `code` → 409 `EVENT_CODE_TAKEN`. Read back and return the event. No booking rows are touched.

**Test scenarios**
- Happy path: all detail fields updated; `capacity` and `seatsAvailable` unchanged; `updatedAt` advanced.
- Price change after a booking: booking's `unitPriceCents` and `totalPriceCents` unchanged (via `GET /api/bookings/me`).
- Same code as itself (unchanged) → 200; lowercase version of own code → 200.
- Code of Event B → 409 `EVENT_CODE_TAKEN`.
- Body with `capacity` → 400; with `seatsAvailable` → 400; missing `name` → 400.
- Full replacement: body without `description` and with `imageUrl: null` → 200, both now `null`.
- Code of a soft-deleted event → 409 `EVENT_CODE_TAKEN`.
- Check order: started event with a past `startsAt` in the body → 409 `EVENT_STARTED` (not 400); upcoming event with a past `startsAt` and another event's code → 400 (not 409).
- `startsAt` moved to another future time → 200; moved to the past → 400.
- Started event (seeded in the past) → 409 `EVENT_STARTED`.
- Soft-deleted event → 404; random UUID → 404; `id=abc` → 400.
- User token → 403; no token → 401.

---

### 5.8 DELETE /api/events/:id

**Purpose.** Admin deletes an event (soft delete); for an upcoming event its confirmed bookings are cancelled.
**Requirements / decisions.** REQ-10, REQ-22; DEC-014, DEC-057.
**Authentication.** Required. **Authorisation.** `ADMIN`.

**Path params**

| Param | Rules |
|---|---|
| `id` | UUID. Malformed → 400; unknown or already soft-deleted → 404. |

**Query params.** None. **Request body.** None.

**Success — 204** No body.

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Caller is not `ADMIN` | 403 | `FORBIDDEN` |
| Malformed `id` | 400 | `VALIDATION_ERROR` |
| Event unknown or already soft-deleted | 404 | `NOT_FOUND` |

**Business rules.** DEC-014, DEC-057: soft delete preserves booking history. Deleting an **upcoming** event (`startsAt > now()`) sets all its `CONFIRMED` bookings to `CANCELLED` with `cancelledAt`; seats are not restored because the event is gone. Deleting a **started** event (allowed, DEC-020) leaves its bookings unchanged as history. After deletion the event is hidden from list, search, book, update and add-seats (all → 404 or excluded), while its bookings remain in their owners' `GET /api/bookings/me` with `event.isDeleted: true`. The deleted event's `code` stays reserved (DEC-057).

**Database operations (one transaction).**
1. Read DB `now()` (DEC-056).
2. `updateMany` on `Event` where `id = :id AND deletedAt IS NULL` → set `deletedAt = now`. This locks the event row first (DEC-056). If `count = 0` → roll back and return 404 (this also makes concurrent double deletes safe: only one wins).
3. Read the locked event's `startsAt`. Only if `startsAt > now`: `updateMany` on `Booking` where `eventId = :id AND status = CONFIRMED` → set `status = CANCELLED`, `cancelledAt = now`.
4. Commit. Any failure rolls back all steps.

**Test scenarios**
- Happy path: 204; event no longer in `GET /api/events` or search; DB row still exists with `deletedAt` set.
- Upcoming event with two confirmed bookings and one already-cancelled booking → both confirmed become `CANCELLED` with `cancelledAt`; the previously cancelled one keeps its original `cancelledAt`.
- Owner's `GET /api/bookings/me` shows the bookings with `status: "CANCELLED"` and `event.isDeleted: true`.
- After delete: book → 404, update → 404, add-seats → 404, delete again → 404; creating a new event with the same code → 409 `EVENT_CODE_TAKEN`.
- Cancelling a booking of the deleted upcoming event → 409 `ALREADY_CANCELLED`.
- Started (past) event can be deleted → 204; its `CONFIRMED` bookings stay `CONFIRMED` with `cancelledAt: null`; cancelling one → 409 `EVENT_STARTED`.
- Concurrency: two simultaneous deletes → one 204, one 404.
- `id=abc` → 400; unknown UUID → 404; user token → 403; no token → 401.

---

### 5.9 POST /api/events/:id/book

**Purpose.** Book tickets for an event; seats available decrease by the ticket count.
**Requirements / decisions.** REQ-11, REQ-20, BR-02, BR-03, BR-04; DEC-005, DEC-008, DEC-015, DEC-017, DEC-019.
**Authentication.** Required. **Authorisation.** Any role (admins may book, DEC-005).

**Path params**

| Param | Rules |
|---|---|
| `id` | Event UUID. Malformed → 400; unknown or soft-deleted → 404. |

**Query params.** None.

**Request body**

```json
{ "tickets": 2 }
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `tickets` | integer | yes | Whole number 1–100,000 (DEC-063: the schema maximum equals the capacity ceiling, DEC-055, and is not a business cap; the effective cap is `seatsAvailable`, DEC-019). `2.5`, `0`, `-1`, `"2"`, `100001` → 400. |
| any other key | — | — | Rejected → 400. |

**Success — 201**

```json
{
  "id": "c7e1a3b5-9d2f-4e6a-8b0c-1f3d5e7a9b24",
  "tickets": 2,
  "unitPriceCents": 149900,
  "totalPriceCents": 299800,
  "status": "CONFIRMED",
  "createdAt": "2026-12-11T10:15:30.000Z",
  "cancelledAt": null,
  "event": {
    "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
    "code": "MBL-MUM-2027",
    "name": "Monsoon Beats Live",
    "venue": "Bandra Kurla Arena, Mumbai",
    "startsAt": "2027-01-16T14:00:00.000Z",
    "isDeleted": false
  }
}
```

Event A's `seatsAvailable` goes from 500 to 498.

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Malformed `id`; `tickets` missing, not an integer, < 1 or > 100,000; unknown key; malformed JSON | 400 | `VALIDATION_ERROR` |
| Event unknown or soft-deleted | 404 | `NOT_FOUND` |
| Event has started (`startsAt <= now()`) | 409 | `EVENT_STARTED` |
| `tickets > seatsAvailable` (including sold out) | 409 | `INSUFFICIENT_SEATS` |

In every error case `seatsAvailable` is unchanged (BR-02).

**Business rules.** BR-02 (whole number ≥ 1, ≤ seats available), BR-03 (no booking after start), BR-04 (store user, event, tickets, frozen unit and total price, booking time, status). Multiple bookings by the same user for the same event are allowed (DEC-017).

**Database operations (one transaction)** — see [INVENTORY-AND-CONCURRENCY.md](./INVENTORY-AND-CONCURRENCY.md).

```mermaid
sequenceDiagram
    participant C as Client
    participant API as BookingService
    participant DB as PostgreSQL
    C->>API: POST /api/events/:id/book { tickets: 2 }
    API->>API: auth, validate id + body
    API->>DB: BEGIN
    API->>DB: SELECT now()
    API->>DB: updateMany Event SET seatsAvailable -= 2<br/>WHERE id AND deletedAt IS NULL AND startsAt > now AND seatsAvailable >= 2
    alt count = 0
        API->>DB: read Event by id (diagnose)
        API->>DB: ROLLBACK
        API-->>C: 404 NOT_FOUND / 409 EVENT_STARTED / 409 INSUFFICIENT_SEATS
    else count = 1
        API->>DB: read ticketPriceCents
        API->>DB: insert Booking (unit, total = unit x 2, CONFIRMED)
        API->>DB: COMMIT
        API-->>C: 201 booking
    end
```

1. Read DB `now()` with `SELECT now()` (DEC-056).
2. Conditional `updateMany` on `Event`: `WHERE id = :id AND deletedAt IS NULL AND startsAt > now AND seatsAvailable >= :tickets`, `seatsAvailable` decrement by `tickets`.
3. If `count = 0`, read the event to diagnose: missing or `deletedAt` set → 404; `startsAt <= now` → 409 `EVENT_STARTED`; otherwise → 409 `INSUFFICIENT_SEATS`. Roll back.
4. Insert `Booking` with `userId`, `eventId`, `tickets`, `unitPriceCents = event.ticketPriceCents`, `totalPriceCents = unitPriceCents × tickets` (`BIGINT`, DEC-055), `status = CONFIRMED`.
5. Commit. Any failure after step 2 rolls back the decrement.

**Test scenarios**
- Happy path: 201; `seatsAvailable` decreases by `tickets`; booking row has `unitPriceCents`, `totalPriceCents = unit × tickets`, `status CONFIRMED`, `createdAt` set, `userId` = caller.
- Book exactly all remaining seats → 201, `seatsAvailable` = 0; event still listed (sold out).
- Boundaries: `tickets = 1` → 201; `tickets = seatsAvailable` → 201; `tickets = seatsAvailable + 1` → 409 `INSUFFICIENT_SEATS`; `tickets = 100000` on an event with fewer seats → 409 `INSUFFICIENT_SEATS`; `tickets = 100001` → 400 (DEC-063); `tickets = 0`, `-1`, `2.5`, `"2"`, missing → 400. Each failure leaves `seatsAvailable` unchanged and creates no booking.
- Sold-out event → 409 `INSUFFICIENT_SEATS`.
- Started event → 409 `EVENT_STARTED`; soft-deleted event → 404; unknown UUID → 404; `id=abc` → 400.
- Free event (`ticketPriceCents = 0`) → 201 with `totalPriceCents: 0`.
- Admin books → 201 (DEC-005).
- Same user books the same event twice → two separate bookings.
- Price changed via PUT after booking → booking totals unchanged.
- Rollback: booking insert forced to fail (e.g. service test with a failing insert) → `seatsAvailable` unchanged.
- Large total: 1,000 tickets at 10,000,000 paise → 201 with `totalPriceCents: 10000000000` as a JSON number (above the 32-bit range, DEC-055).
- Concurrency: event with 5 seats, 20 parallel requests for 1 ticket → exactly 5 × 201, 15 × 409 `INSUFFICIENT_SEATS`, final `seatsAvailable` = 0, 5 booking rows; never negative (DEC-043).
- No token → 401.

---

### 5.10 POST /api/events/:id/add-seats

**Purpose.** Admin increases an event's capacity and seats available.
**Requirements / decisions.** REQ-12, REQ-22; DEC-012, DEC-020, DEC-022, DEC-055, DEC-063.
**Authentication.** Required. **Authorisation.** `ADMIN`.

**Path params**

| Param | Rules |
|---|---|
| `id` | Event UUID. Malformed → 400; unknown or soft-deleted → 404. |

**Query params.** None.

**Request body**

```json
{ "seats": 50 }
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `seats` | integer | yes | 1–100,000. |
| any other key | — | — | Rejected → 400. |

**Success — 200** (Event B was sold out with capacity 300)

```json
{
  "id": "e2a4c6d8-3b5f-4a7c-9e1d-6f8b0a2c4e57",
  "code": "DEVSUMMIT-BLR-27",
  "name": "DevSummit Bengaluru 2027",
  "venue": "Bangalore International Exhibition Centre",
  "category": "CONFERENCE",
  "description": null,
  "imageUrl": null,
  "startsAt": "2027-02-05T03:30:00.000Z",
  "ticketPriceCents": 249900,
  "capacity": 350,
  "seatsAvailable": 50,
  "createdAt": "2026-12-11T09:05:00.000Z",
  "updatedAt": "2026-12-11T11:20:00.000Z"
}
```

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Caller is not `ADMIN` | 403 | `FORBIDDEN` |
| Malformed `id`; `seats` missing, non-integer, < 1 or > 100,000; unknown key | 400 | `VALIDATION_ERROR` |
| Event unknown or soft-deleted | 404 | `NOT_FOUND` |
| Event has started | 409 | `EVENT_STARTED` |
| `capacity + seats` would exceed 100,000 (evaluated after 404/409, see §1; enforced atomically in the conditional update, DEC-063) | 400 | `VALIDATION_ERROR` (field `seats`) |

**Business rules.** DEC-012: `capacity` and `seatsAvailable` are incremented by the same amount in one statement, so `seatsAvailable <= capacity` always holds. DEC-020/DEC-022: rejected for started or deleted events. DEC-055: total `capacity` may never exceed 100,000.
**Database operations.** In a transaction: read DB `now()` (DEC-056); `updateMany` on `Event` where `id = :id AND deletedAt IS NULL AND startsAt > now AND capacity <= 100000 - seats` with `capacity` increment `seats` and `seatsAvailable` increment `seats`; `count = 0` → read to diagnose 404, 409 `EVENT_STARTED`, otherwise 400 `VALIDATION_ERROR` (ceiling); read back and return the event. The atomic increment is safe against concurrent bookings and cancellations (no read-modify-write).

**Test scenarios**
- Happy path: both `capacity` and `seatsAvailable` increase by `seats`.
- Sold-out event becomes bookable again (book 1 ticket → 201).
- Boundaries: `seats = 0` → 400, `1` → 200, `100001` → 400, `2.5` → 400, `-5` → 400, missing → 400.
- Capacity ceiling (DEC-055): Event B (capacity 300) + `99700` → 200, capacity 100,000; then + `1` → 400 `VALIDATION_ERROR`, event unchanged. An event with capacity 1 + `100000` → 400.
- Started event → 409 `EVENT_STARTED`; soft-deleted → 404; unknown → 404; `id=abc` → 400.
- Concurrency: add-seats in parallel with bookings → final `capacity - seatsAvailable` equals sum of confirmed tickets.
- Concurrency at the ceiling: capacity 99,990 and two parallel `{ seats: 10 }` → one 200, one 400; capacity never exceeds 100,000 (DEC-063).
- Check order: a started event with `seats` that would breach the ceiling → 409 `EVENT_STARTED` (not 400).
- User token → 403; no token → 401.

---

### 5.11 GET /api/bookings/me

**Purpose.** List all of the caller's bookings for the "My Bookings" page.
**Requirements / decisions.** REQ-13, REQ-21, BR-04; DEC-014, DEC-021, DEC-027.
**Authentication.** Required. **Authorisation.** Any role; only the caller's own bookings are returned.
**Path params.** None. **Query params.** None (not paginated, DEC-024). **Request body.** None.

**Success — 200** (Priya: one confirmed booking, one booking she cancelled earlier)

```json
{
  "items": [
    {
      "id": "c7e1a3b5-9d2f-4e6a-8b0c-1f3d5e7a9b24",
      "tickets": 2,
      "unitPriceCents": 149900,
      "totalPriceCents": 299800,
      "status": "CONFIRMED",
      "createdAt": "2026-12-11T10:15:30.000Z",
      "cancelledAt": null,
      "event": {
        "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
        "code": "MBL-MUM-2027",
        "name": "Monsoon Beats Live",
        "venue": "Bandra Kurla Arena, Mumbai",
        "startsAt": "2027-01-16T14:00:00.000Z",
        "isDeleted": false
      }
    },
    {
      "id": "9a0b1c2d-4e5f-4a6b-8c7d-3e2f1a0b9c68",
      "tickets": 1,
      "unitPriceCents": 249900,
      "totalPriceCents": 249900,
      "status": "CANCELLED",
      "createdAt": "2026-12-10T08:00:00.000Z",
      "cancelledAt": "2026-12-10T09:30:00.000Z",
      "event": {
        "id": "e2a4c6d8-3b5f-4a7c-9e1d-6f8b0a2c4e57",
        "code": "DEVSUMMIT-BLR-27",
        "name": "DevSummit Bengaluru 2027",
        "venue": "Bangalore International Exhibition Centre",
        "startsAt": "2027-02-05T03:30:00.000Z",
        "isDeleted": false
      }
    }
  ]
}
```

A user with no bookings receives `{ "items": [] }`.

**Errors**

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |

**Business rules.** All statuses, past and future events, and bookings of soft-deleted events are included (DEC-014, DEC-021). The client decides whether to show "Cancel" (status `CONFIRMED`, `event.isDeleted` false and `event.startsAt` in the future, REQ-21); the server remains the authority on cancel.
**Database operations.** `findMany` on `Booking` where `userId = caller.id`, include the event (selected summary fields, `deletedAt` mapped to `isDeleted`), order by `createdAt` descending, then `id` descending (DEC-063). Uses the `(userId, createdAt)` index (DEC-062). `totalPriceCents` (`BigInt`) is converted to a JSON number in the serialiser (DEC-055). No writes.

**Test scenarios**
- Happy path: returns only the caller's bookings, newest first, each with embedded event summary.
- Tie-break: two bookings with the same `createdAt` are ordered by `id` descending (DEC-063).
- Another user's bookings are never included (Arjun's booking is absent from Priya's list).
- Cancelled bookings and bookings for past events are included with correct `status`/`cancelledAt`.
- Booking of an event deleted before it started shows `event.isDeleted: true` and `status: "CANCELLED"`; booking of an event deleted after it started shows `event.isDeleted: true` and keeps `status: "CONFIRMED"` (DEC-057).
- New user → `{ "items": [] }`.
- Response contains no `passwordHash`, `userId` or `deletedAt`.
- Totals reflect the price at booking time after a later PUT price change.
- No token → 401; deleted user's token → 401.

---

### 5.12 POST /api/bookings/:id/cancel

**Purpose.** The booking's owner cancels it before the event starts; tickets return to seats available.
**Requirements / decisions.** REQ-14, REQ-21, BR-05; DEC-018, DEC-032.
**Authentication.** Required. **Authorisation.** Booking owner only; an admin who does not own the booking gets 403 (DEC-032).

**Path params**

| Param | Rules |
|---|---|
| `id` | Booking UUID. Malformed → 400; unknown → 404. |

**Query params.** None.
**Request body.** None. No body or `{}` is accepted; a body containing any field → 400 `VALIDATION_ERROR` naming the key (DEC-063).

**Success — 200**

```json
{
  "id": "c7e1a3b5-9d2f-4e6a-8b0c-1f3d5e7a9b24",
  "tickets": 2,
  "unitPriceCents": 149900,
  "totalPriceCents": 299800,
  "status": "CANCELLED",
  "createdAt": "2026-12-11T10:15:30.000Z",
  "cancelledAt": "2026-12-11T12:00:00.000Z",
  "event": {
    "id": "8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10",
    "code": "MBL-MUM-2027",
    "name": "Monsoon Beats Live",
    "venue": "Bandra Kurla Arena, Mumbai",
    "startsAt": "2027-01-16T14:00:00.000Z",
    "isDeleted": false
  }
}
```

Event A's `seatsAvailable` goes from 498 back to 500. `totalPriceCents` is kept on the cancelled booking as a historical record (no refunds; payments are out of scope).

**Errors** (in evaluation order, DEC-059)

| Condition | Status | Code |
|---|---|---|
| Missing/invalid/expired token or deleted user | 401 | `UNAUTHENTICATED` |
| Malformed `id`; body contains any field | 400 | `VALIDATION_ERROR` |
| Booking unknown | 404 | `NOT_FOUND` |
| Caller is not the booking's user (including admins) | 403 | `FORBIDDEN` |
| Booking status already `CANCELLED` (by the user or by event deletion) | 409 | `ALREADY_CANCELLED` |
| Event has started (`now() >= startsAt`) | 409 | `EVENT_STARTED` |

**Business rules.** BR-05: owner only, only before start (no buffer, DEC-018), marks `CANCELLED` with `cancelledAt`, returns tickets to `seatsAvailable`, cannot be cancelled twice.

**Database operations** — see [INVENTORY-AND-CONCURRENCY.md](./INVENTORY-AND-CONCURRENCY.md).

```mermaid
sequenceDiagram
    participant C as Client
    participant API as BookingService
    participant DB as PostgreSQL
    C->>API: POST /api/bookings/:id/cancel
    API->>DB: find Booking by id
    alt not found
        API-->>C: 404 NOT_FOUND
    else userId != caller
        API-->>C: 403 FORBIDDEN
    else owner
        API->>DB: BEGIN
        API->>DB: SELECT now()
        API->>DB: no-op update Event SET seatsAvailable = seatsAvailable (locks event row first)
        API->>DB: updateMany Booking SET status=CANCELLED, cancelledAt=now<br/>WHERE id AND status=CONFIRMED AND event.startsAt > now
        alt count = 0
            API->>DB: ROLLBACK
            API-->>C: 409 ALREADY_CANCELLED / 409 EVENT_STARTED
        else count = 1
            API->>DB: update Event SET seatsAvailable += tickets
            API->>DB: COMMIT
            API-->>C: 200 booking
        end
    end
```

1. Load the booking (with its event) outside the transaction: absent → 404; `userId` ≠ caller → 403.
2. Begin transaction. Read DB `now()` (DEC-056). Lock the event row first with a no-op update (`seatsAvailable = seatsAvailable`), so every transaction locks event before booking rows and cannot deadlock with a delete (DEC-056).
3. Conditional `updateMany` on `Booking` where `id = :id AND status = CONFIRMED AND event.startsAt > now` → set `status = CANCELLED`, `cancelledAt = now`.
4. If `count = 0`, re-read the booking to diagnose: status `CANCELLED` → 409 `ALREADY_CANCELLED`; otherwise → 409 `EVENT_STARTED`. Roll back.
5. Increment the event's `seatsAvailable` by the booking's `tickets` (atomic increment).
6. Commit and return the updated booking. Any failure rolls back all changes.

**Test scenarios**
- Happy path: 200; `status: "CANCELLED"`, `cancelledAt` set; event `seatsAvailable` increases by `tickets`.
- Cancel twice → second call 409 `ALREADY_CANCELLED`; seats restored only once.
- Another user (Arjun) cancels Priya's booking → 403; admin cancels Priya's booking → 403; booking unchanged.
- Admin cancels their own booking → 200.
- Event already started → 409 `EVENT_STARTED`; seats unchanged.
- Booking cancelled by deletion of an upcoming event → 409 `ALREADY_CANCELLED`; booking of an event deleted after it started (still `CONFIRMED`) → 409 `EVENT_STARTED`.
- Concurrency: cancel in parallel with deleting the same event → no 500 (no deadlock); seats and statuses consistent.
- Unknown UUID → 404; `id=abc` → 400; no token → 401.
- Body: none → 200; `{}` → 200; `{ "reason": "x" }` → 400 `VALIDATION_ERROR` and the booking is unchanged (DEC-063).
- Concurrency: two parallel cancels of the same booking → exactly one 200 and one 409 `ALREADY_CANCELLED`; `seatsAvailable` incremented once.
- Concurrency: cancel in parallel with a booking for the last seats → final `seatsAvailable` matches `capacity - sum(confirmed tickets)`.

---

## 6. Open points

Genuine gaps or tensions found while writing this specification. All items are now resolved by DEC-055..DEC-063.

| # | Topic | Gap | Proposed handling in this spec |
|---|---|---|---|
| OP-01 | Check order on cancel | Resolved by DEC-059. | — |
| OP-02 | Changed `startsAt` on update | Resolved by DEC-059. | — |
| OP-03 | Health 503 body | Resolved by DEC-058 (`{ "status": "unavailable" }`). | — |
| OP-04 | Code reuse after soft delete | Resolved by DEC-057 (codes stay reserved). | — |
| OP-05 | Optional fields on PUT | Resolved by DEC-058 (omitted or `null` clears). | — |
| OP-06 | `includePast=false` from a non-admin | Resolved by DEC-058 (accepted). | — |
| OP-07 | Query strictness | Resolved by DEC-058 (unknown params → 400). | — |
| OP-08 | `pageSize` > 50 | Resolved by DEC-058 (400). | — |
| OP-09 | Category case in search | Resolved by DEC-058 (invalid category → 400). | — |
| OP-10 | Empty search strings | Resolved by DEC-063 (empty or whitespace-only values treated as absent). | — |
| OP-11 | Password length unit | Resolved by DEC-058 (8–72 UTF-8 bytes). | — |
| OP-12 | Email and text trimming | Resolved by DEC-058 (strings trimmed; email lowercased, ≤ 254). | — |
| OP-13 | Login password rules | Resolved by DEC-063 (well-formed email, non-empty password ≤ 200 characters). | — |
| OP-14 | Capacity ceiling after add-seats | Resolved by DEC-055 (total ≤ 100,000; otherwise 400). | — |
| OP-15 | Unknown routes and methods | Resolved by DEC-058 (404 `NOT_FOUND` envelope). | — |
| OP-16 | Body on cancel | Resolved by DEC-063 (no body or `{}`; any field → 400). | — |
| OP-17 | Bookings ordering tie-break | Resolved by DEC-063 (`createdAt` desc, then `id` desc). | — |
| OP-18 | 401 message variants | Resolved by DEC-063 item 8 (the UI shows its own copy mapped from `code`, so message wording is not part of the contract). | — |
| OP-19 | `tickets` upper bound | Resolved by DEC-063 (integer 1–100,000; above → 400). | — |
| OP-20 | Add-seats ceiling check order | Resolved by DEC-063 (atomic `capacity <= 100000 - seats` in the conditional update; order 401 → 403 → 400 schema → 404 → 409 `EVENT_STARTED` → 400 ceiling). | — |
