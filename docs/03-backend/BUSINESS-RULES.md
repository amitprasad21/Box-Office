# Business Rules and Workflows

This document lists every business rule the backend enforces and describes each server-side workflow step by step.
Its sources are the assessment PDF (p.1–2), the [Requirements Register](../discovery/REQUIREMENTS-REGISTER.md) and the [Decision Log](../discovery/DECISION-LOG.md).

Related documents:

- [API-SPECIFICATION.md](./API-SPECIFICATION.md): request and response shapes for each endpoint.
- [INVENTORY-AND-CONCURRENCY.md](./INVENTORY-AND-CONCURRENCY.md): seat invariant, transactions, race conditions and the tests that prove them.
- [AUTHENTICATION-AND-SECURITY.md](./AUTHENTICATION-AND-SECURITY.md): JWT, hashing, rate limiting.
- [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md): tables, constraints, indexes.
- [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md): the full list of test cases.

## 1. Conventions

- **Rule IDs.** BR-01 to BR-05 are the PDF business rules from the Requirements Register. BR-06 onward are derived or supporting rules that come from approved decisions. This document is where they are defined.
- **Error envelope.** Every failure returns `{ "error": { "code", "message", "details"? } }`. For validation failures, `details` is `[{ field, message }]` (DEC-023).
- **Check order.** Checks run in this order: authentication (401), then authorisation (403), then validation (400), then existence (404), then state conflicts (409). DEC-059 fixes the exceptions where a rule needs the loaded row: cancel is 401 → 400 → 404 → 403 → 409; PUT is 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (new `startsAt` in the past) → 409 `EVENT_CODE_TAKEN`. The add-seats capacity ceiling (BR-12) follows the same pattern: 401 → 403 → 400 (schema) → 404 → 409 `EVENT_STARTED` → 400 (ceiling) (DEC-063).
- **Input normalisation.** All strings are trimmed before validation; email is lowercased (max 254 chars); passwords are not trimmed and are limited by UTF-8 bytes (DEC-058). Query strings of list and search are strict: unknown params → 400 (DEC-058). On search, a known param with an empty or whitespace-only value is treated as absent (DEC-063). Body-less POSTs (cancel) accept no body or `{}`; any field → 400 (DEC-063).
- **"Now".** Every decision about whether an event has started or whether a `startsAt` is in the future uses the database clock, `now()` (DEC-017). Services read it once per transaction with a parameterless `SELECT now()` (`$queryRaw`) and pass it into Prisma filters (DEC-056). [INVENTORY-AND-CONCURRENCY.md §8](./INVENTORY-AND-CONCURRENCY.md#8-time-source) gives the details.
- **"Upcoming".** An event is upcoming when `startsAt > now()`. It has "started" when `startsAt <= now()`. Cancellation is allowed only while `now() < startsAt` (DEC-018).
- **"Visible".** An event is visible when `deletedAt IS NULL`. Soft-deleted events behave as unknown (404) on every event endpoint (DEC-014).
- **Enforcement points:**
  - **Zod**: strict request schema in the route/controller layer. It rejects unknown fields with 400.
  - **Service**: business logic in the service layer, which uses the Prisma client.
  - **DB constraint**: a PostgreSQL CHECK or UNIQUE constraint.
  - **Conditional update**: a single `UPDATE ... WHERE <business condition>`, issued as a Prisma `updateMany` whose affected-row count decides the outcome.
  - **Middleware**: auth or role middleware.

## 2. Rule catalogue

### 2.1 Assessment rules (PDF p.2)

| ID | Statement | Source | Enforcement point | Error code | Test idea |
|---|---|---|---|---|---|
| BR-01 | No two events may share an event code. Creating or updating an event with an existing code is rejected with a clear error. Codes are compared after normalisation: trimmed and uppercased. Codes of soft-deleted events stay reserved. | PDF p.2; DEC-017, DEC-023, DEC-057 | The Zod transform normalises the code. The DB unique index on `code` is the final arbiter. Prisma `P2002` on `code` maps to 409. | 409 `EVENT_CODE_TAKEN` | Create `ROCK-01`, then create ` rock-01 ` → 409. Update event B's code to A's code → 409, and B is unchanged. Two parallel creates with the same code → one 201, one 409. Delete an event, then create one with its code → 409. |
| BR-02 | The ticket count must be a whole number ≥ 1 and must not exceed the seats available. Invalid requests are rejected with a clear error, and seats available do not change. | PDF p.2; DEC-019, DEC-063 | Zod: `tickets` is an integer from 1 to 100,000 (the schema maximum equals the capacity ceiling and is not a business cap), otherwise 400. Conditional update: `seatsAvailable >= tickets`, otherwise 409. | 400 `VALIDATION_ERROR`; 409 `INSUFFICIENT_SEATS` | `tickets` of `0`, `-1`, `1.5`, `"2"`, `100001` or missing → 400. `tickets` = `seatsAvailable + 1` → 409. In every case, re-read the event and assert `seatsAvailable` is unchanged. |
| BR-03 | An event whose date and time have passed cannot be booked. | PDF p.2; DEC-017 | Conditional update: `startsAt > now()` is part of the booking `WHERE` clause. | 409 `EVENT_STARTED` | Insert an event via Prisma with `startsAt = now − 1 min` and book it → 409. Seats are unchanged and no booking row exists. |
| BR-04 | Every successful booking stores the user, the event, the tickets, the total price (ticket price at booking time × tickets), the booking date/time and a status (`CONFIRMED`/`CANCELLED`). | PDF p.2; DEC-015, DEC-055 | Service. `unitPriceCents` is read inside the booking transaction, after the event row is locked. `totalPriceCents = unitPriceCents × tickets`, stored as `BIGINT` and returned as a JSON number. `createdAt` defaults to `now()`. `status = CONFIRMED`. | n/a | Book 3 tickets at 50,000 paise → the response and DB row hold `unitPriceCents 50000`, `totalPriceCents 150000`, `status CONFIRMED`, the user id, the event id and `createdAt`. |
| BR-05 | Only the user who made a booking can cancel it, and only before the event starts. Cancelling marks the booking cancelled and returns its tickets to seats available. A booking cannot be cancelled twice. | PDF p.2; DEC-018, DEC-032 | Service ownership check (admins included, so an admin cannot cancel another user's booking). Conditional update on `status = CONFIRMED` and the event not started. Seat increment in the same transaction. | 403 `FORBIDDEN`; 409 `EVENT_STARTED`; 409 `ALREADY_CANCELLED`; 404 `NOT_FOUND` | Another user cancels → 403. An admin cancels a user's booking → 403. Cancel twice → 409 on the second call, and seats are restored once. Cancel after the start (startsAt moved into the past via Prisma) → 409. |

### 2.2 Derived and supporting rules

| ID | Statement | Source | Enforcement point | Error code | Test idea |
|---|---|---|---|---|---|
| BR-06 | `startsAt` must be in the future when an event is created. | DEC-020 | Zod checks for a valid ISO 8601 datetime. The service compares the value with DB `now()`. | 400 `VALIDATION_ERROR` (field `startsAt`) | Create with `startsAt = now − 1 min` → 400 and no row is inserted. Create with `now + 1 h` → 201. |
| BR-07 | Started events are read-only. Update and add-seats are rejected. Delete is allowed and leaves the event's bookings unchanged (BR-13). | DEC-020, DEC-057 | Service / conditional update with `startsAt > now()`. | 409 `EVENT_STARTED` | Insert a past event via Prisma. PUT → 409, add-seats → 409, DELETE → 204. |
| BR-08 | If an update changes `startsAt`, the new value must be in the future. | DEC-020, DEC-059 | Service, after the existence and started checks and before the code-uniqueness check (see §4.4). | 400 `VALIDATION_ERROR` (field `startsAt`) | PUT an upcoming event with `startsAt = now − 1 h` → 400 and the event is unchanged. |
| BR-09 | PUT cannot change `capacity` or `seatsAvailable`. Seats change only through booking, cancellation and add-seats. | DEC-013 | Zod strict update schema: unknown keys are rejected. | 400 `VALIDATION_ERROR` | PUT with `capacity: 999` → 400. PUT with `seatsAvailable: 1` → 400. In both cases the event is unchanged. |
| BR-10 | Inventory invariant: `0 <= seatsAvailable <= capacity` for every event. For non-deleted events also `seatsAvailable = capacity − Σ tickets of CONFIRMED bookings`; it is not asserted for deleted events, whose seats are frozen at deletion (DEC-057, DEC-063). | DEC-012, DEC-063 | DB CHECK constraint. Conditional updates keep the invariant on the normal path. | n/a (a violation would be a bug and surface as 500) | A direct Prisma update setting `seatsAvailable = capacity + 1`, or setting it to `-1`, is rejected by the DB. |
| BR-11 | On create, `seatsAvailable = capacity`. `capacity` is an integer from 1 to 100,000, and total capacity may never exceed 100,000 afterwards either (BR-12). | DEC-012, DEC-055 | Zod (range); service sets `seatsAvailable`. | 400 `VALIDATION_ERROR` | Create with capacity 50 → response `seatsAvailable 50`. Capacity 0 or 100,001 → 400. A body with `seatsAvailable` → 400 (strict schema). |
| BR-12 | Add seats: `seats` is an integer from 1 to 100,000. It increments `capacity` and `seatsAvailable` by the same amount in one statement. The resulting `capacity` may not exceed 100,000 (400), enforced atomically in the conditional update. Deleted events are rejected with 404 and started events with 409. | DEC-012, DEC-020, DEC-022, DEC-055, DEC-063 | Zod (range). Conditional update on `deletedAt IS NULL AND startsAt > now() AND capacity <= 100000 - seats`; diagnosis 404 → 409 → 400. | 400 `VALIDATION_ERROR`; 404 `NOT_FOUND`; 409 `EVENT_STARTED` | Sold-out event (capacity 10, seats 0) + 5 → capacity 15, seats 5. `seats` of 0 or 100,001 → 400. Capacity 99,990 + 10 → 200; + 11 → 400 and the event is unchanged. Deleted event → 404. Started event → 409. |
| BR-13 | Delete is a soft delete. It sets `deletedAt`. If the event is upcoming, the same transaction sets every `CONFIRMED` booking of the event to `CANCELLED` with `cancelledAt`; seats are not restored. If the event has started, its bookings are left unchanged as history. Deleting an already-deleted event returns 404. Deleted events are invisible to list, search, book, update, add-seats and delete. Their codes stay reserved (BR-01). | DEC-014, DEC-057 | Service transaction with a conditional update on `deletedAt IS NULL`, event row locked first. | 404 `NOT_FOUND` | Delete an upcoming event with 2 confirmed bookings and 1 cancelled booking → 204. Both confirmed bookings become `CANCELLED` and the original cancelled booking keeps its `cancelledAt`. A second delete → 404. Delete a started event with 1 confirmed booking → 204, booking still `CONFIRMED`. |
| BR-14 | The list shows upcoming, non-deleted events, including sold-out ones, sorted by `startsAt` ascending. `includePast=true` is admin-only and adds past non-deleted events; `includePast=false` is accepted from anyone. | DEC-021, DEC-024, DEC-058 | Service query filter. Admin check in the controller/service. | 403 `FORBIDDEN` (non-admin with `includePast=true`) | A user sees a sold-out upcoming event, does not see a past one, and does not see a deleted one. A user with `includePast=true` → 403; with `includePast=false` → 200. An admin with `true` sees the past event. |
| BR-15 | Search filters are AND-combined. `name` and `venue` match partially and case-insensitively; `%` and `_` are matched literally. `category` is an exact enum value. The `from`/`to` and `minPriceCents`/`maxPriceCents` ranges are inclusive. `min > max`, `from > to`, an invalid category or date, or an unknown param → 400. A param with an empty or whitespace-only value is treated as absent. Only upcoming, non-deleted events are returned. | DEC-022, DEC-027, DEC-058, DEC-063 | Zod strict query schema (types, enum, cross-field refinements). Service query with `%`/`_` escaped. | 400 `VALIDATION_ERROR` | `name=rock` matches "ROCK Night". `name=50%` does not match every event. `minPriceCents=500&maxPriceCents=100` → 400. `category=concert` → 400. Price equal to the max is included. A past event is never returned. `name=&category=` → 200, same as no filters. |
| BR-16 | Registration always creates role `USER`. A `role` field (or any unknown field) in the body is rejected. Admins exist only through the seed script, which uses `ADMIN_EMAIL`/`ADMIN_PASSWORD`. | DEC-002, DEC-031, DEC-032 | Zod strict register schema. The service hard-codes the role. | 400 `VALIDATION_ERROR` | Register with `role: "ADMIN"` → 400 and no user is created. A normal register → `user.role === "USER"`. |
| BR-17 | Email is unique and stored lowercase (trimmed, at most 254 chars). | DEC-017, DEC-022, DEC-058 | The Zod transform lowercases and trims the email. DB unique index. `P2002` on `email` maps to 409. | 409 `EMAIL_TAKEN` | Register `a@x.com`, then `A@X.com` → 409. Two parallel registers with the same email → one 201, one 409. |
| BR-18 | Register input: `name` 1–100 chars after trimming, a valid `email` (≤ 254 chars), `password` 8–72 UTF-8 bytes (bcrypt limit; not trimmed). | DEC-022, DEC-058 | Zod. | 400 `VALIDATION_ERROR` | A 7-byte password → 400. A 73-byte password → 400. 25 three-byte characters (75 bytes) → 400. A name of only spaces → 400. Each error appears in `details` with its field. |
| BR-19 | Login failure is generic. A wrong email and a wrong password produce the identical response: 401 with the message "Invalid email or password." An unknown email is compared against a dummy bcrypt hash so both take the same time. Login validates only a well-formed email and a non-empty password of at most 200 characters; the BR-18 policy applies at registration only. | DEC-022, DEC-060, DEC-063 | Service. | 401 `UNAUTHENTICATED` | Compare the status and body of an unknown-email login and a wrong-password login → deep-equal. |
| BR-20 | Event code format: trimmed and uppercased, then 3–20 chars of `A–Z`, `0–9` and `-`. | DEC-017 | Zod (transform, then regex). | 400 `VALIDATION_ERROR` | `ab` → 400. `ROCK_01` → 400. ` rock-01 ` → stored as `ROCK-01`. |
| BR-21 | Event field rules (strings trimmed): `name` 1–120, `venue` 1–120, `category` in the `Category` enum, `description` optional and ≤ 2000, `imageUrl` optional (http/https and ≤ 2048), `ticketPriceCents` an integer from 0 to 10,000,000. On PUT (full replacement) an omitted or `null` `description`/`imageUrl` is cleared. | DEC-004, DEC-015, DEC-016, DEC-058 | Zod. The DB CHECK `ticketPriceCents >= 0` is a backstop. | 400 `VALIDATION_ERROR` | `imageUrl: "ftp://x"` → 400. `ticketPriceCents: 10.5` → 400. `category: "OPERA"` → 400. Price 0 (a free event) → 201. |
| BR-22 | A booking's price is frozen. Later price changes never affect existing bookings. | DEC-015 | Data model: `unitPriceCents` and `totalPriceCents` are copied onto the booking. | n/a | Book at 50,000, PUT the price to 75,000, then `GET /api/bookings/me` → the booking still shows 50,000 / 100,000. |
| BR-23 | Admins may book tickets like any user. | DEC-005 | The book route has no role check. | n/a | An admin token books → 201. |
| BR-24 | No per-booking business cap beyond seats available (the 100,000 schema maximum on `tickets` is the capacity ceiling, DEC-063). A user may hold several bookings for the same event. | DEC-017, DEC-019, DEC-063 | No extra rule and no unique constraint on (userId, eventId). | n/a | One user books 2, then 3 for the same event → both 201, two rows. Booking all remaining seats in one request → 201. |
| BR-25 | My bookings returns all of the caller's bookings (both statuses) newest first (`createdAt` desc, then `id` desc), unpaginated, with the event summary `{ id, code, name, venue, startsAt, isDeleted }`. Bookings of deleted events are included. | DEC-021, DEC-027, DEC-062 (index `(userId, createdAt)`), DEC-063 | Service query on `userId` ordered by `createdAt desc, id desc`. | n/a | User A never sees user B's bookings. The order is newest first. A deleted event shows `isDeleted: true`. |
| BR-26 | List and search pagination: `page` ≥ 1 (default 1), `pageSize` 1–50 (default 12; larger values are rejected, not clamped). The response is `{ items, page, pageSize, total }`. | DEC-024, DEC-058 | Zod (coerce and range). | 400 `VALIDATION_ERROR` | `pageSize=51` → 400. `page=0` → 400. 13 events with the defaults → 12 items, `total 13`. |
| BR-27 | Every protected request re-loads the user by `sub`. A deleted user gets 401, and the user's current role is used. | DEC-029 | Auth middleware. | 401 `UNAUTHENTICATED`; 403 `FORBIDDEN` | Delete the user row (via Prisma) and reuse the token → 401. Demote an admin in the DB and reuse the token on an admin route → 403. |
| BR-28 | Path IDs must be UUIDs. | DEC-027 | Zod params schema. | 400 `VALIDATION_ERROR` | `POST /api/events/abc/book` → 400. A random valid UUID → 404. |

## 3. Rule-to-endpoint matrix

| Endpoint | Rules |
|---|---|
| `POST /api/auth/register` | BR-16, BR-17, BR-18 |
| `POST /api/auth/login` | BR-19 |
| `POST /api/events` | BR-01, BR-06, BR-11, BR-20, BR-21 |
| `PUT /api/events/:id` | BR-01, BR-07, BR-08, BR-09, BR-13 (404 if deleted), BR-20, BR-21, BR-22, BR-28 |
| `GET /api/events` | BR-14, BR-26 |
| `GET /api/events/search` | BR-15, BR-26 |
| `DELETE /api/events/:id` | BR-13, BR-28 |
| `POST /api/events/:id/book` | BR-02, BR-03, BR-04, BR-10, BR-23, BR-24, BR-28 |
| `GET /api/bookings/me` | BR-25 |
| `POST /api/bookings/:id/cancel` | BR-05, BR-10, BR-28 |
| `POST /api/events/:id/add-seats` | BR-07, BR-10, BR-12, BR-28 |
| All protected routes | BR-27 |

## 4. Workflows

Every workflow below starts after the common pipeline: `helmet`, then CORS, then JSON body parser (limit 100 kB; larger bodies → 400 `VALIDATION_ERROR`, DEC-058), then (for `/api/auth/*` only) the rate limiter (429 `RATE_LIMITED`, disabled in the test env), then the auth middleware for protected routes. The auth middleware returns 401 `UNAUTHENTICATED` when the token is missing, invalid or expired, or when the user no longer exists.
Errors thrown from services reach a single error middleware that produces the envelope. Unknown errors become 500 `INTERNAL_ERROR` with a generic message. The stack trace is logged and never returned. Unmatched `/api` routes return 404 `NOT_FOUND` in the same envelope (DEC-058).

### 4.1 Registration

| Aspect | Detail |
|---|---|
| Trigger | `POST /api/auth/register` |
| Actor | Anonymous visitor |
| Input | `{ name, email, password }` |
| Preconditions | None. Rate limit not exceeded. |
| Validation | Zod strict (BR-16, BR-18). Name trimmed; email trimmed and lowercased (BR-17); password length counted in UTF-8 bytes. |
| Processing | 1. Validate. 2. Hash the password with bcryptjs (cost 12; cost 4 when `NODE_ENV=test`, DEC-060). 3. `user.create` with `role: USER`. 4. Sign a JWT `{ sub: user.id }` that expires in 24h. 5. Return the token and the public user. |
| DB changes | One `users` row is inserted. |
| Success | `201 { token, user: { id, name, email, role: "USER" } }` |
| Failures | 400 `VALIDATION_ERROR` (bad fields, unknown field such as `role`); 409 `EMAIL_TAKEN` (Prisma `P2002` on email); 429 `RATE_LIMITED`; 500 `INTERNAL_ERROR` |
| Edge cases | Duplicate detection relies on the unique index, not on a pre-check, so a race between two registers yields one 201 and one 409. A password of exactly 72 bytes is accepted (the bcrypt input limit); 72 multi-byte characters are rejected. `passwordHash` is never returned or logged. |

### 4.2 Login

| Aspect | Detail |
|---|---|
| Trigger | `POST /api/auth/login` |
| Actor | Registered user or admin |
| Input | `{ email, password }` |
| Preconditions | Rate limit not exceeded. |
| Validation | Zod strict. Email trimmed, lowercased and well-formed. Password non-empty and at most 200 characters; no length policy (DEC-063). |
| Processing | 1. Validate. 2. `user.findUnique({ email })`. 3. Run `bcrypt.compare` against the user's hash, or against a fixed dummy hash when the user is missing (equal timing, DEC-060). If the user is missing or the compare returns false, throw a generic 401. 4. Sign a JWT. 5. Return the token and the user. |
| DB changes | None |
| Success | `200 { token, user }` |
| Failures | 400 `VALIDATION_ERROR` (malformed body); 401 `UNAUTHENTICATED` "Invalid email or password." (BR-19); 429 `RATE_LIMITED` |
| Edge cases | The unknown-email and wrong-password responses are byte-identical. The login of the seeded admin returns `role: "ADMIN"`. The email is matched case-insensitively because it is stored lowercase. |

### 4.3 Event creation

| Aspect | Detail |
|---|---|
| Trigger | `POST /api/events` |
| Actor | Admin |
| Input | `{ code, name, venue, category, startsAt, ticketPriceCents, capacity, description?, imageUrl? }` |
| Preconditions | Authenticated. Role is `ADMIN` (otherwise 403). |
| Validation | Zod strict (BR-11, BR-20, BR-21). The service checks `startsAt > now()` (BR-06). |
| Processing | 1. Validate. 2. Read DB `now()` with `SELECT now()` and compare `startsAt` with it (DEC-056). 3. `event.create` with `seatsAvailable = capacity`. 4. Return the event. |
| DB changes | One `events` row is inserted. |
| Success | `201 event` |
| Failures | 401; 403 `FORBIDDEN`; 400 `VALIDATION_ERROR`; 409 `EVENT_CODE_TAKEN` (BR-01) |
| Edge cases | A body containing `seatsAvailable` → 400 (strict). A code that differs only in case or whitespace from an existing code → 409. Price 0 is allowed. A code belonging to a soft-deleted event is still taken, because the unique index covers all rows (DEC-057). `description`/`imageUrl` omitted or `null` → stored as `null`. |

### 4.4 Event update

| Aspect | Detail |
|---|---|
| Trigger | `PUT /api/events/:id` |
| Actor | Admin |
| Input | `{ code, name, venue, category, startsAt, ticketPriceCents, description?, imageUrl? }`. This is a full replacement of the detail fields: an omitted or `null` `description`/`imageUrl` is cleared (DEC-058). |
| Preconditions | Authenticated admin. Event exists, is not deleted and has not started. |
| Validation | Zod strict (BR-09, BR-20, BR-21). UUID param (BR-28). |
| Processing | One transaction: 1. Validate. 2. Read DB `now()`. 3. Load the event where `id` and `deletedAt IS NULL`, or 404. 4. If `startsAt <= now`, return 409 `EVENT_STARTED` (BR-07). 5. If the submitted `startsAt` differs from the stored value and is `<= now`, return 400 (BR-08). 6. Conditional `updateMany` (`id`, `deletedAt IS NULL`, `startsAt > now`) with the detail fields only; `P2002` on `code` → 409 `EVENT_CODE_TAKEN`. 7. Return the event. |
| DB changes | One `events` row is updated (`updatedAt` too). Bookings are untouched (BR-22). |
| Success | `200 event` |
| Failures | 401; 403; 400 `VALIDATION_ERROR`; 404 `NOT_FOUND`; 409 `EVENT_STARTED`; 409 `EVENT_CODE_TAKEN` |
| Edge cases | Step 5 is a validation error that can only be evaluated after existence and state are known, so it runs after the 404 and 409 `EVENT_STARTED` checks and before 409 `EVENT_CODE_TAKEN` (DEC-059). For an upcoming event, any past `startsAt` necessarily differs from the stored one, so the rule reduces to "the new startsAt must be in the future". Keeping the event's own code is not a conflict; a soft-deleted event's code is (DEC-057). Omitting `description` or `imageUrl`, or sending `null`, clears it. A price change does not alter existing bookings. |

### 4.5 Event listing

| Aspect | Detail |
|---|---|
| Trigger | `GET /api/events?page&pageSize&includePast` |
| Actor | Any authenticated user. `includePast` is admin only. |
| Input | Query: `page`, `pageSize`, `includePast` (`true`/`false`). |
| Preconditions | Authenticated. |
| Validation | Zod strict query (BR-26; unknown params → 400). `includePast=true` with a non-admin role → 403 (BR-14); `includePast=false` is accepted. |
| Processing | 1. Validate. 2. Read DB `now()` once. Build `where = { deletedAt: null, startsAt: { gt: now } }`. Drop the `startsAt` filter when an admin sets `includePast`. 3. Run `findMany` (orderBy `startsAt asc`, skip/take) and `count` with the same `where`. 4. Return the page. |
| DB changes | None |
| Success | `200 { items: event[], page, pageSize, total }` |
| Failures | 401; 403 `FORBIDDEN`; 400 `VALIDATION_ERROR` |
| Edge cases | Sold-out events (`seatsAvailable 0`) are included so the UI can show a disabled "Sold out" button. A page beyond the end returns `items: []` with the correct `total`. An event that starts between the list call and a booking attempt is rejected at booking time (BR-03). |

### 4.6 Event search

| Aspect | Detail |
|---|---|
| Trigger | `GET /api/events/search?name&venue&category&from&to&minPriceCents&maxPriceCents&page&pageSize` |
| Actor | Any authenticated user |
| Input | All query parameters are optional. |
| Preconditions | Authenticated. The route is registered before `/api/events/:id` routes. |
| Validation | Zod strict query: `category` enum, ISO 8601 `from`/`to`, integer prices ≥ 0, `from <= to`, `minPriceCents <= maxPriceCents`, unknown params → 400 (BR-15, BR-26). `name`/`venue` trimmed. Empty or whitespace-only values are dropped before validation (DEC-063). |
| Processing | 1. Validate. 2. Read DB `now()` once. Build an AND-combined `where`: `deletedAt: null`, `startsAt > now`, `name contains (insensitive)`, `venue contains (insensitive)` (with `%`, `_` and `\` escaped so they match literally), `category equals`, `startsAt gte from / lte to`, `ticketPriceCents gte min / lte max`. 3. Run `findMany` (startsAt asc) and `count`. 4. Return the page. |
| DB changes | None |
| Success | `200 page` |
| Failures | 401; 400 `VALIDATION_ERROR` |
| Edge cases | No filters behaves like the list (upcoming only, no `includePast`). A `from` in the past still returns only upcoming events. Prisma passes `contains` values as bound parameters, so there is no SQL injection. `%` and `_` are matched literally (DEC-058): `name=50%` does not match every event. |

### 4.7 Ticket booking

| Aspect | Detail |
|---|---|
| Trigger | `POST /api/events/:id/book` |
| Actor | Authenticated user or admin (BR-23) |
| Input | `{ tickets }` |
| Preconditions | Event exists, is not deleted, has not started and has `seatsAvailable >= tickets`. |
| Validation | Zod: UUID param, `tickets` an integer from 1 to 100,000 (BR-02, BR-28, DEC-063). |
| Processing | One interactive transaction: 1. Read DB `now()` (`SELECT now()`, DEC-056). 2. Run a conditional `updateMany` on Event `where id AND deletedAt IS NULL AND startsAt > now AND seatsAvailable >= tickets`, decrementing `seatsAvailable`. 3. If `count = 0`, diagnose: missing or deleted → 404, started → 409 `EVENT_STARTED`, otherwise 409 `INSUFFICIENT_SEATS`. Throwing rolls back the transaction. 4. Read the now-locked event's `ticketPriceCents`. 5. `booking.create` with `unitPriceCents`, `totalPriceCents = unit × tickets` (`BIGINT`, DEC-055) and `status CONFIRMED`. 6. Commit. Details are in [INVENTORY-AND-CONCURRENCY.md §4](./INVENTORY-AND-CONCURRENCY.md#4-booking-transaction). |
| DB changes | `events.seatsAvailable -= tickets`. One `bookings` row is inserted. |
| Success | `201 booking` (with the embedded event summary) |
| Failures | 401; 400 `VALIDATION_ERROR`; 404 `NOT_FOUND`; 409 `EVENT_STARTED`; 409 `INSUFFICIENT_SEATS`; 500 (any later failure rolls back the decrement) |
| Edge cases | Booking exactly all remaining seats succeeds and leaves 0. Concurrent requests for the last seats: exactly as many succeed as there are seats. `tickets` above `seatsAvailable` (or above `capacity`) but at most 100,000 → 409, not 400; above 100,000 → 400 (DEC-063). If an event is both started and short of seats, the diagnosis order reports `EVENT_STARTED`. |

```mermaid
flowchart TD
    A[POST /api/events/:id/book] --> B{Valid token and user exists?}
    B -- no --> E401[401 UNAUTHENTICATED]
    B -- yes --> C{UUID param and tickets integer 1..100000?}
    C -- no --> E400[400 VALIDATION_ERROR]
    C -- yes --> T[BEGIN transaction; read DB now]
    T --> U["updateMany Event SET seatsAvailable -= tickets<br/>WHERE id AND deletedAt IS NULL<br/>AND startsAt > now AND seatsAvailable >= tickets"]
    U --> K{count = 1?}
    K -- no --> D{Diagnose: event row}
    D -- missing or deletedAt set --> E404[ROLLBACK, 404 NOT_FOUND]
    D -- startsAt <= now --> E409S[ROLLBACK, 409 EVENT_STARTED]
    D -- otherwise --> E409I[ROLLBACK, 409 INSUFFICIENT_SEATS]
    K -- yes --> P[Read ticketPriceCents of locked row]
    P --> I["booking.create: tickets, unitPriceCents,<br/>totalPriceCents = unit x tickets, CONFIRMED"]
    I --> OK{Insert succeeded?}
    OK -- no --> E500[ROLLBACK, seats restored, 500 INTERNAL_ERROR]
    OK -- yes --> CM[COMMIT] --> R201[201 booking]
```

### 4.8 Booking history (my bookings)

| Aspect | Detail |
|---|---|
| Trigger | `GET /api/bookings/me` |
| Actor | Authenticated user or admin (their own bookings only) |
| Input | None |
| Preconditions | Authenticated. |
| Validation | None beyond auth. |
| Processing | `booking.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: event summary })` (DEC-063 tie-break), then map `deletedAt` to `isDeleted`. |
| DB changes | None |
| Success | `200 { items: booking[] }` |
| Failures | 401 |
| Edge cases | Includes `CANCELLED` bookings and bookings of deleted events (cancelled if the event was deleted before it started, unchanged if deleted after, DEC-057). Returns an empty `items` for a new user. Prices come from the booking row, not the event (BR-22). The UI shows "Cancel" only when the booking is `CONFIRMED`, `startsAt` is in the future and `isDeleted` is false. The server remains the authority. |

### 4.9 Ticket cancellation (with seat restoration)

| Aspect | Detail |
|---|---|
| Trigger | `POST /api/bookings/:id/cancel` |
| Actor | The booking's owner. Admins are not exempt. |
| Input | Path `id`. No body, or `{}`; a body with any field → 400 (DEC-063). |
| Preconditions | Booking exists, belongs to the caller, is `CONFIRMED`, and its event has not started. |
| Validation | Zod UUID param; strict empty body schema. |
| Processing | 1. `booking.findUnique(id)`. If missing → 404. If `userId != caller` → 403. 2. Transaction: read DB `now()`; lock the event row first with a no-op update (`seatsAvailable = seatsAvailable`), to keep lock order consistent with delete (DEC-056, [INVENTORY-AND-CONCURRENCY.md §5.1](./INVENTORY-AND-CONCURRENCY.md#51-lock-ordering)); conditional `updateMany` on Booking `where id AND status = CONFIRMED AND event.startsAt > now`, setting `CANCELLED` and `cancelledAt = now`. 3. If `count = 0`, re-read the booking: `CANCELLED` → 409 `ALREADY_CANCELLED`, otherwise 409 `EVENT_STARTED`. 4. `event.update` with `seatsAvailable += booking.tickets`. 5. Commit. 6. Return the updated booking. |
| DB changes | The `bookings` row gets `status = CANCELLED` and `cancelledAt`. `events.seatsAvailable += tickets`. |
| Success | `200 booking` |
| Failures | 401; 400 `VALIDATION_ERROR`; 404 `NOT_FOUND`; 403 `FORBIDDEN`; 409 `ALREADY_CANCELLED`; 409 `EVENT_STARTED` |
| Edge cases | Check order is 401 → 400 → 404 → 403 → 409 (DEC-059). Ownership is checked before state, so a non-owner gets 403 even for a cancelled booking. A booking of an event deleted before it started is already `CANCELLED` (BR-13), so the response is 409 `ALREADY_CANCELLED`; a booking of an event deleted after it started is still `CONFIRMED`, so the response is 409 `EVENT_STARTED`. If a booking is both cancelled and started, `ALREADY_CANCELLED` is reported. Concurrent cancels restore the seats exactly once. Seat restoration can never exceed `capacity`, because these tickets were decremented earlier and `capacity` never decreases (DB CHECK as backstop). |

```mermaid
flowchart TD
    A[POST /api/bookings/:id/cancel] --> B{Authenticated?}
    B -- no --> E401[401 UNAUTHENTICATED]
    B -- yes --> V{id is a UUID and body empty?}
    V -- no --> E400[400 VALIDATION_ERROR]
    V -- yes --> L[Load booking]
    L --> X{exists?}
    X -- no --> E404[404 NOT_FOUND]
    X -- yes --> O{booking.userId = caller?}
    O -- no --> E403[403 FORBIDDEN]
    O -- yes --> T[BEGIN transaction; read DB now]
    T --> LK["no-op update Event SET seatsAvailable = seatsAvailable<br/>(lock event row first)"]
    LK --> U["updateMany Booking SET CANCELLED, cancelledAt<br/>WHERE id AND status = CONFIRMED<br/>AND event.startsAt > now"]
    U --> K{count = 1?}
    K -- no --> D{Re-read status}
    D -- CANCELLED --> E409C[ROLLBACK, 409 ALREADY_CANCELLED]
    D -- CONFIRMED --> E409S[ROLLBACK, 409 EVENT_STARTED]
    K -- yes --> S["event.update seatsAvailable += tickets"]
    S --> CM[COMMIT] --> R200[200 booking]
```

### 4.10 Admin seat addition

| Aspect | Detail |
|---|---|
| Trigger | `POST /api/events/:id/add-seats` |
| Actor | Admin |
| Input | `{ seats }` |
| Preconditions | Event exists, is not deleted and has not started. |
| Validation | Zod: UUID param, `seats` an integer from 1 to 100,000 (BR-12). |
| Processing | One transaction: read DB `now()`. Conditional `updateMany` on Event `where id AND deletedAt IS NULL AND startsAt > now AND capacity <= 100000 - seats`, with `capacity += seats` and `seatsAvailable += seats`. If `count = 0`, diagnose 404, then 409 `EVENT_STARTED`, otherwise 400 `VALIDATION_ERROR` (capacity ceiling, DEC-055). Read and return the event. |
| DB changes | `events.capacity` and `events.seatsAvailable` each increase by `seats`. |
| Success | `200 event` |
| Failures | 401; 403; 400 `VALIDATION_ERROR`; 404 `NOT_FOUND`; 409 `EVENT_STARTED`; 400 `VALIDATION_ERROR` (resulting capacity above 100,000) |
| Edge cases | Works on a sold-out event, which becomes bookable again. Concurrent add-seats and bookings never break the invariant, because both are single-row atomic updates. Repeated add-seats can never take `capacity` above 100,000, because the ceiling is part of the same conditional statement (DEC-055). |

### 4.11 Event deletion

| Aspect | Detail |
|---|---|
| Trigger | `DELETE /api/events/:id` |
| Actor | Admin |
| Input | Path `id` |
| Preconditions | Event exists and is not already deleted. Started events can be deleted (BR-07, DEC-057). |
| Validation | Zod UUID param. |
| Processing | One transaction: 1. Read DB `now()`. 2. Conditional `updateMany` on Event `where id AND deletedAt IS NULL`, setting `deletedAt = now` (locks the event row first). If `count = 0` → 404. 3. Read the event's `startsAt`. Only if `startsAt > now`: `booking.updateMany where eventId AND status = CONFIRMED`, setting `CANCELLED` and `cancelledAt = now` (DEC-057). 4. Commit. |
| DB changes | `events.deletedAt` is set. For an upcoming event, all confirmed bookings are cancelled; for a started event, bookings are unchanged. `seatsAvailable` is not changed. |
| Success | `204` (empty body) |
| Failures | 401; 403; 400 `VALIDATION_ERROR`; 404 `NOT_FOUND` |
| Edge cases | Booking rows are kept (DEC-014). Bookings that were already cancelled keep their original `cancelledAt`. A started event's bookings stay `CONFIRMED` as attendance history. The event's code stays reserved (DEC-057). A booking that commits concurrently with the delete is still cancelled, because the event update waits for the booking's row lock (see [INVENTORY-AND-CONCURRENCY.md §6](./INVENTORY-AND-CONCURRENCY.md#6-deletion-transaction)). |

```mermaid
flowchart TD
    A[DELETE /api/events/:id] --> B{Authenticated admin?}
    B -- no token --> E401[401 UNAUTHENTICATED]
    B -- not admin --> E403[403 FORBIDDEN]
    B -- yes --> V{id is a UUID?}
    V -- no --> E400[400 VALIDATION_ERROR]
    V -- yes --> T[BEGIN transaction; read DB now]
    T --> U["updateMany Event SET deletedAt = now<br/>WHERE id AND deletedAt IS NULL"]
    U --> K{count = 1?}
    K -- no --> E404[ROLLBACK, 404 NOT_FOUND]
    K -- yes --> ST{startsAt > now?}
    ST -- no, started --> CM[COMMIT]
    ST -- yes --> C["updateMany Booking SET CANCELLED, cancelledAt = now<br/>WHERE eventId AND status = CONFIRMED"]
    C --> CM
    CM --> R204[204 No Content]
```

## 5. Open points

1. **BR-06+ registration.** Resolved by DEC-062: BR-06 onward are defined in this document.
2. **Validation order for BR-08.** Resolved by DEC-059.
3. **Event code reuse after soft delete.** Resolved by DEC-057 (codes stay reserved; 409 `EVENT_CODE_TAKEN`).
4. **Optional fields on PUT.** Resolved by DEC-058 (omitted or `null` clears).
5. **Upper bound for `tickets`.** Resolved by DEC-063 (integer 1–100,000; above → 400).
6. **Capacity ceiling after add-seats.** Resolved by DEC-055 (total ≤ 100,000; otherwise 400) and DEC-063 (enforced atomically; order 401 → 403 → 400 schema → 404 → 409 `EVENT_STARTED` → 400 ceiling).
7. **`includePast=false` from a non-admin.** Resolved by DEC-058 (accepted).
8. **Search wildcards.** Resolved by DEC-058 (`%` and `_` matched literally).
9. **Empty search values, login validation, cancel body, bookings tie-break.** Resolved by DEC-063.
