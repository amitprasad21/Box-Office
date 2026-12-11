# Acceptance Criteria

| | |
|---|---|
| **Status** | Draft for review (documentation stage; no application code yet) |
| **Source of truth** | `Event Ticket Booking System Incubyte Assessment.pdf` (4 pages, project root) |
| **Canonical IDs** | REQ / BR-01..BR-05 / DEL from [REQUIREMENTS-REGISTER.md](../discovery/REQUIREMENTS-REGISTER.md); FR / NFR from [PRODUCT-REQUIREMENTS.md](./PRODUCT-REQUIREMENTS.md); BR-06+ from [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md); SEC from [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md); DEC from [DECISION-LOG.md](../discovery/DECISION-LOG.md) |
| **Related** | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md), [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md), [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md), [RESPONSIVE-AND-ACCESSIBILITY.md](../04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md), [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md) |

Every criterion is written as **Given / When / Then** and is testable. Test cases that prove each criterion, and the full requirements traceability matrix, are in [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

## 1. Conventions

- **ID scheme.** `AC-<AREA>-nn`, where AREA is one of `AUTH`, `EVT`, `SRCH`, `BOOK`, `MYB`, `CAN`, `ADM`, `UI`, `NFR`. API behaviour and the matching screen behaviour of one feature share an area (for example the My Bookings page is under `MYB`, the cancel dialog under `CAN`, the admin screen under `ADM`). `UI` holds the auth screens, route guards, the events page and the booking dialog.
- **Error assertions.** "→ 409 `CODE`" means HTTP status 409 and body `{ "error": { "code": "CODE", "message": … } }`. `VALIDATION_ERROR` responses also carry `details: [{ field, message }]` naming the failing field (DEC-023).
- **"Unchanged".** Whenever a request fails, the criterion "seats unchanged" means `seatsAvailable` and `capacity` re-read from the database equal their values before the request, and no `bookings` row was inserted or changed.
- **Time.** "Upcoming" means `startsAt > now()` and "started" means `startsAt <= now()`, using the database clock read once per transaction (DEC-017, DEC-056). Started events in tests are inserted directly with Prisma, because the API refuses to create them (BR-06).
- **Check order.** Authentication (401) → authorisation (403) → validation (400) → existence (404) → state conflict (409). Exceptions: cancel uses 401 → 400 → 404 → 403 → 409 and PUT uses 401 → 403 → 400 schema → 404 → 409 `EVENT_STARTED` → 400 past `startsAt` → 409 `EVENT_CODE_TAKEN` (DEC-059); add-seats uses 401 → 403 → 400 schema → 404 → 409 `EVENT_STARTED` → 400 capacity ceiling (DEC-063).
- **Money.** Integer paise; INR display via `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` (DEC-015). `totalPriceCents` is a Postgres BIGINT serialised as a JSON number (DEC-055).
- **Test personas.** `admin` (seeded test admin), `alice` and `bob` (role `USER`).

## 2. Authentication (AUTH)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-AUTH-01 | **Given** no account exists for `priya.sharma@example.com` **When** a visitor sends `POST /api/auth/register` with a valid `{ name, email, password }` **Then** the response is 201 `{ token, user }` with `user = { id, name, email, role: "USER" }`, the token is accepted by `GET /api/events`, and one `users` row exists with role `USER`. | FR-01, FR-02 | REQ-03, REQ-05, BR-16 | DEC-002, DEC-025 |
| AC-AUTH-02 | **Given** a register request **When** `name` is empty, whitespace only, or 101 characters **Then** 400 `VALIDATION_ERROR` with a `details` entry for `name` and no row is created; **And** names of exactly 1 and 100 characters (after trimming) are accepted with 201. | FR-01 | REQ-03, BR-18 | DEC-022, DEC-058 |
| AC-AUTH-03 | **Given** a register request **When** `email` is not a valid address or is longer than 254 characters **Then** 400 `VALIDATION_ERROR` (field `email`); **And** an email of `"  Priya.Sharma@Example.COM "` is stored and returned as `priya.sharma@example.com`. | FR-01 | REQ-03, BR-17, BR-18 | DEC-022, DEC-058 |
| AC-AUTH-04 | **Given** a register request **When** the password is 7 characters, 73 ASCII characters, or more than 72 UTF-8 bytes **Then** 400 `VALIDATION_ERROR` (field `password`); **And** passwords of exactly 8 and 72 ASCII characters are accepted. | FR-01 | REQ-03, BR-18, SEC-01 | DEC-022, DEC-058 |
| AC-AUTH-05 | **Given** a register request **When** the body contains `role: "ADMIN"` or any other unknown field **Then** 400 `VALIDATION_ERROR` naming the unknown key, and no user row is created. | FR-01 | REQ-03, BR-16, SEC-04 | DEC-002, DEC-032 |
| AC-AUTH-06 | **Given** `alice@x.com` is registered **When** anyone registers `Alice@X.com` **Then** 409 `EMAIL_TAKEN` and still exactly one row has that email; **And** two simultaneous registrations of one new email produce one 201 and one 409. | FR-03 | REQ-03, BR-17 | DEC-017, DEC-022 |
| AC-AUTH-07 | **Given** a registered user **When** they `POST /api/auth/login` with the correct email (any letter case) and password **Then** 200 `{ token, user }`; the token is HS256 with payload keys `sub`, `iat`, `exp` only and `exp − iat = 86400`. | FR-04 | REQ-04, REQ-05, SEC-07 | DEC-009 |
| AC-AUTH-08 | **Given** a registered user **When** login is attempted with a wrong password, and separately with an unregistered email **Then** both responses are 401 `UNAUTHENTICATED` with the identical body and message `"Invalid email or password."`; the unknown-email path still performs a bcrypt comparison against a dummy hash. | FR-05 | REQ-04, BR-19, SEC-02 | DEC-022, DEC-060 |
| AC-AUTH-09 | **Given** a login request **When** `email` or `password` is missing, or an unknown field is sent **Then** 400 `VALIDATION_ERROR`. | FR-04 | REQ-04, SEC-04 | DEC-022 |
| AC-AUTH-10 | **Given** any protected endpoint **When** it is called with no `Authorization` header, a non-Bearer scheme, a malformed token, a token signed with another secret, an `alg: none` token or an expired token **Then** 401 `UNAUTHENTICATED` and no data changes. | FR-06 | REQ-05, SEC-07 | DEC-009, DEC-032 |
| AC-AUTH-11 | **Given** a valid token **When** its user row has been deleted **Then** every protected endpoint returns 401; **And when** the user's role is changed in the database **Then** the next request is authorised with the new role (demoted admin → 403 on admin routes; promoted user → allowed). | FR-06 | REQ-05, BR-27, SEC-06, SEC-07 | DEC-029 |
| AC-AUTH-12 | **Given** the rate limiter is enabled **When** one IP sends an 11th request to `/api/auth/*` within one minute **Then** 429 `RATE_LIMITED` in the standard envelope; **And** with `NODE_ENV=test` the limiter is disabled. | FR-07 | REQ-03, REQ-04, SEC-03 | DEC-030 |
| AC-AUTH-13 | **Given** a registered user **When** any auth response or any user-bearing response is returned **Then** it contains no `passwordHash` key; **And** the stored `passwordHash` is a bcrypt hash (`$2…`) different from the plain password. | FR-04 | REQ-03, SEC-01 | DEC-027, DEC-028 |
| AC-AUTH-14 | **Given** `JWT_SECRET` is missing or shorter than 32 characters **When** the backend starts **Then** the config loader throws an error naming the variable (not its value) and the server does not listen. | FR-06 | REQ-05, SEC-11 | DEC-032 |
| AC-AUTH-15 | **Given** `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing **When** the seed script runs **Then** it exits non-zero and creates no admin; **And given** both are set **Then** it creates one `ADMIN` user and demo events, and that admin can log in (`role: "ADMIN"`) and call an admin endpoint. | FR-62 | REQ-06, SEC-12 | DEC-002, DEC-031 |
| AC-AUTH-16 | **Given** a login request **When** `email` is not a well-formed address, `password` is empty, or `password` is 201 characters **Then** 400 `VALIDATION_ERROR`; **When** `password` is 7 characters (shorter than the registration policy) **Then** it passes validation and an incorrect password gets the generic 401, because policy rules apply at registration only. | FR-04 | REQ-04, BR-19 | DEC-063 |

## 3. Events (EVT)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-EVT-01 | **Given** an admin **When** they `POST /api/events` with a valid body (`startsAt` one hour ahead, `capacity` 50) **Then** 201 with the canonical event shape, `seatsAvailable = 50`, `description` and `imageUrl` `null` when omitted, and one `events` row. | FR-10, FR-11 | REQ-06, REQ-15, BR-11 | DEC-012, DEC-020 |
| AC-EVT-02 | **Given** a create request **When** `code` is `" rock-01 "` **Then** it is stored and returned as `ROCK-01`; **And** codes `AB` (2 chars), 21 chars, `ROCK_01` or `ROCK 01` → 400 (field `code`); 3 and 20 chars → 201. | FR-11 | REQ-06, BR-20 | DEC-017 |
| AC-EVT-03 | **Given** a create request **When** `name` or `venue` is empty, whitespace only or 121 characters, `category` is not one of the six enum values (including lower-case `concert`), `description` is 2001 characters, or `imageUrl` is `ftp:`, `javascript:`, `data:` or 2049 characters **Then** 400 `VALIDATION_ERROR` naming the field; **And** 120-char name/venue, 2000-char description and a 2048-char https URL are accepted. | FR-10, FR-11 | REQ-06, REQ-15, BR-21, SEC-17 | DEC-004, DEC-016, DEC-058 |
| AC-EVT-04 | **Given** a create request **When** `ticketPriceCents` is `0` or `10000000` **Then** 201; **When** it is `-1`, `10000001`, `10.5` or the string `"100"` **Then** 400 (field `ticketPriceCents`). | FR-11 | REQ-06, BR-21 | DEC-015 |
| AC-EVT-05 | **Given** a create request **When** `capacity` is `1` or `100000` **Then** 201 with `seatsAvailable = capacity`; **When** it is `0`, `100001` or `1.5`, or the body contains `seatsAvailable` **Then** 400 and no row is created. | FR-11 | REQ-06, BR-11, SEC-04 | DEC-012 |
| AC-EVT-06 | **Given** a create request **When** `startsAt` is one minute in the past, lacks a time-zone offset, or is not a date **Then** 400 (field `startsAt`) and no row is created. | FR-11 | REQ-06, BR-06 | DEC-017, DEC-020, DEC-056 |
| AC-EVT-07 | **Given** an event with code `ROCK-01` exists (live or soft-deleted) **When** an admin creates an event with code `ROCK-01` or ` rock-01 ` **Then** 409 `EVENT_CODE_TAKEN` and no row is created; **And** two simultaneous creates with one new code produce one 201 and one 409. | FR-12 | BR-01 | DEC-017, DEC-023, DEC-057 |
| AC-EVT-08 | **Given** an upcoming event, an upcoming sold-out event, a past event and a soft-deleted upcoming event **When** any authenticated user calls `GET /api/events` **Then** the response contains the upcoming and the sold-out events, sorted by `startsAt` ascending, and neither the past nor the deleted event. | FR-13 | REQ-07, BR-14 | DEC-001, DEC-021 |
| AC-EVT-09 | **Given** 13 upcoming events **When** `GET /api/events` is called with defaults **Then** `{ items: 12 events, page: 1, pageSize: 12, total: 13 }`; page 2 has 1 item; page 3 has `items: []` and `total: 13`; **And** `pageSize=51`, `pageSize=0`, `page=0` or an unknown query parameter → 400. | FR-13 | REQ-07, BR-26 | DEC-024, DEC-058 |
| AC-EVT-10 | **Given** a past non-deleted event and a past deleted event **When** an admin calls `GET /api/events?includePast=true` **Then** the past non-deleted event is included and the deleted one is not; **When** a `USER` sends `includePast=true` **Then** 403 `FORBIDDEN`; **When** a `USER` sends `includePast=false` **Then** 200. | FR-14 | REQ-07, REQ-22, BR-14, SEC-06 | DEC-021, DEC-058 |
| AC-EVT-11 | **Given** an upcoming event **When** an admin sends `PUT /api/events/:id` with a complete valid body **Then** 200 with the new values, `updatedAt` advanced, and `capacity` and `seatsAvailable` unchanged; **And** keeping the event's own code (any case) is not a conflict. | FR-15 | REQ-09 | DEC-013, DEC-058 |
| AC-EVT-12 | **Given** an upcoming event with a description and an image **When** an admin sends a PUT that omits `description` and `imageUrl` (or sends `null`) **Then** both are cleared to `null` (full replacement); **When** a required field such as `venue` is omitted **Then** 400. | FR-15 | REQ-09 | DEC-058 |
| AC-EVT-13 | **Given** an upcoming event **When** an admin sends a PUT containing `capacity` or `seatsAvailable` **Then** 400 `VALIDATION_ERROR` naming the key and the event is unchanged. | FR-15 | REQ-09, BR-09, SEC-04 | DEC-013 |
| AC-EVT-14 | **Given** a started event **When** an admin sends a valid PUT **Then** 409 `EVENT_STARTED` and the event is unchanged. | FR-16 | REQ-09, BR-07 | DEC-020 |
| AC-EVT-15 | **Given** an upcoming event **When** an admin PUTs a `startsAt` in the past **Then** 400 (field `startsAt`) and the event is unchanged; **And** the PUT check order follows DEC-059 (a schema error beats 404/409; 409 `EVENT_STARTED` beats a past `startsAt`; a past `startsAt` beats `EVENT_CODE_TAKEN`). | FR-16 | REQ-09, BR-08 | DEC-020, DEC-059 |
| AC-EVT-16 | **Given** events A (`ROCK-01`) and B **When** an admin changes B's code to `rock-01` **Then** 409 `EVENT_CODE_TAKEN` and B is unchanged. | FR-12 | REQ-09, BR-01 | DEC-017, DEC-023 |
| AC-EVT-17 | **Given** an unknown UUID, a soft-deleted event, or a malformed id `abc` **When** an admin sends PUT **Then** 404, 404 and 400 `VALIDATION_ERROR` (field `id`) respectively. | FR-15 | REQ-09, BR-13, BR-28, SEC-19 | DEC-014, DEC-027 |
| AC-EVT-18 | **Given** an upcoming event with two `CONFIRMED` bookings (3 tickets in total) and one booking cancelled earlier at time T1 **When** an admin sends `DELETE /api/events/:id` **Then** 204 with an empty body; `deletedAt` is set; both confirmed bookings become `CANCELLED` with `cancelledAt` set; the earlier cancellation keeps `cancelledAt = T1`; `seatsAvailable` is not changed. | FR-17 | REQ-10, BR-13 | DEC-014, DEC-057 |
| AC-EVT-19 | **Given** a started event with a `CONFIRMED` booking **When** an admin deletes it **Then** 204, `deletedAt` is set, and the booking stays `CONFIRMED` with `cancelledAt = null`. | FR-17 | REQ-10, BR-07, BR-13 | DEC-020, DEC-057 |
| AC-EVT-20 | **Given** a soft-deleted event **When** any user lists or searches events **Then** it is absent; **When** anyone books it, or an admin PUTs, adds seats to or deletes it again **Then** 404 `NOT_FOUND`. | FR-17 | REQ-10, BR-13 | DEC-014 |
| AC-EVT-21 | **Given** an unknown UUID or a malformed id **When** an admin sends DELETE **Then** 404 or 400 respectively. | FR-17 | REQ-10, BR-28, SEC-19 | DEC-027 |
| AC-EVT-22 | **Given** any event response **When** it is serialised **Then** it has exactly the keys `id, code, name, venue, category, description, imageUrl, startsAt, ticketPriceCents, capacity, seatsAvailable, createdAt, updatedAt` (no `deletedAt`), with `startsAt` as an ISO 8601 UTC string. | FR-10 | REQ-15 | DEC-004, DEC-027 |

## 4. Search (SRCH)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-SRCH-01 | **Given** upcoming events "ROCK Night", "Hard Rock Live" and "Jazz Evening" **When** a user calls `GET /api/events/search?name=rock` **Then** exactly the two rock events are returned. | FR-20 | REQ-08, BR-15 | DEC-022, DEC-027 |
| AC-SRCH-02 | **Given** events at different venues and categories **When** `venue` (partial, case-insensitive) and `category` (exact enum) are both supplied **Then** only events matching both are returned (AND). | FR-20 | REQ-08, BR-15 | DEC-027 |
| AC-SRCH-03 | **Given** events starting exactly at `from`, exactly at `to`, and 1 ms outside each bound **When** searching with `from` and `to` **Then** the two boundary events are included and the two outside events are excluded. | FR-20 | REQ-08, BR-15 | DEC-022 |
| AC-SRCH-04 | **Given** events priced 49,999, 50,000, 100,000 and 100,001 paise **When** searching `minPriceCents=50000&maxPriceCents=100000` **Then** exactly the 50,000 and 100,000 events are returned. | FR-20 | REQ-08, BR-15 | DEC-022 |
| AC-SRCH-05 | **Given** a past event and a deleted upcoming event that both match the filters **When** searching, even with `from` in the past **Then** neither is returned. | FR-20 | REQ-08, BR-15 | DEC-021 |
| AC-SRCH-06 | **Given** a search request **When** `minPriceCents > maxPriceCents`, `from > to`, `category=OPERA` or `category=concert`, `from=yesterday`, `minPriceCents=-1` or `1.5`, `pageSize=51`, or an unknown parameter is sent **Then** 400 `VALIDATION_ERROR` with `details` naming the field. | FR-21 | REQ-08, BR-15, BR-26 | DEC-022, DEC-058 |
| AC-SRCH-07 | **Given** events "50% Off Comedy" and "500 Club Night" **When** searching `name=50%` **Then** only "50% Off Comedy" is returned (`%` and `_` match literally); **And** `name=' OR 1=1 --` returns 200 with only literal matches. | FR-20 | REQ-08, SEC-05 | DEC-032, DEC-058 |
| AC-SRCH-08 | **Given** no filters **When** searching **Then** the result equals `GET /api/events` for the same page; **And** a search with no match returns `{ items: [], total: 0 }`; **And** `/api/events/search` is never treated as an `:id` route. | FR-20 | REQ-08, BR-26 | DEC-024, DEC-027 |
| AC-SRCH-09 | **Given** the events page **When** no filter is set **Then** it calls `GET /api/events`; **When** any filter is set and Search is submitted **Then** it calls `GET /api/events/search` with only the non-empty filters plus `page` and `pageSize=12`. | FR-74 | REQ-19 | DEC-027, DEC-061 |
| AC-SRCH-10 | **Given** the filter bar (time zone Asia/Kolkata) **When** From and To are both `2027-03-14` and prices ₹500.00 to ₹1,000.50 **Then** the request sends `from=2027-03-13T18:30:00.000Z`, `to=2027-03-14T18:29:59.999Z`, `minPriceCents=50000`, `maxPriceCents=100050`; **When** To is before From or Max is below Min **Then** a field error is shown and no request is sent. | FR-74 | REQ-19, BR-15 | DEC-061 |
| AC-SRCH-11 | **Given** filters that match nothing **When** results load **Then** the empty state "No events match these filters." with a "Clear filters" button is shown; clicking it resets the fields and returns to `GET /api/events`. | FR-74, FR-79 | REQ-19, REQ-23 | DEC-036 |
| AC-SRCH-12 | **Given** upcoming events **When** `GET /api/events/search?name=&venue=%20%20&category=` is called **Then** 200 with the same items and `total` as a search with no filters (empty or whitespace-only values are treated as absent, not rejected). | FR-20 | REQ-08, BR-15 | DEC-063 |

## 5. Booking (BOOK)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-BOOK-01 | **Given** an upcoming event with 10 seats at 50,000 paise **When** `alice` sends `POST /api/events/:id/book { "tickets": 2 }` **Then** 201 booking with `tickets 2`, `unitPriceCents 50000`, `totalPriceCents 100000`, `status CONFIRMED`, `createdAt` set, `cancelledAt null`, and `event { id, code, name, venue, startsAt, isDeleted: false }`; the DB has `seatsAvailable 8` and one booking row with alice's `userId` and the event's `eventId`. | FR-30, FR-34 | REQ-11, BR-04 | DEC-008, DEC-015 |
| AC-BOOK-02 | **Given** an upcoming event with 5 seats **When** `tickets` is `0`, `-1`, `1.5`, `"2"`, `null`, `true`, `100001`, or missing **Then** 400 `VALIDATION_ERROR` (field `tickets`), seats unchanged, no booking row. | FR-31 | REQ-11, BR-02 | DEC-019, DEC-023, DEC-063 |
| AC-BOOK-03 | **Given** a book request **When** the body contains an extra field such as `userId` **Then** 400 and seats unchanged. | FR-31 | BR-02, SEC-04 | DEC-032 |
| AC-BOOK-04 | **Given** an upcoming event with 5 seats **When** `tickets` is `1` **Then** 201 and seats 4; **When** `tickets` equals `seatsAvailable` **Then** 201 and seats 0. | FR-30, FR-32 | REQ-11, BR-02, BR-24 | DEC-019 |
| AC-BOOK-05 | **Given** an upcoming event with 5 seats **When** `tickets` is `6` (available + 1) or `100000` (the schema maximum, DEC-063) **Then** 409 `INSUFFICIENT_SEATS` and seats unchanged; **And given** a sold-out event **When** `tickets` is `1` **Then** 409 `INSUFFICIENT_SEATS`. | FR-32 | BR-02 | DEC-019 |
| AC-BOOK-06 | **Given** a started event with seats **When** a user books **Then** 409 `EVENT_STARTED`, seats unchanged, no booking row; a started event that also lacks seats reports `EVENT_STARTED`. | FR-33 | BR-03 | DEC-017, DEC-056 |
| AC-BOOK-07 | **Given** an unknown UUID, a soft-deleted event, or the id `abc` **When** a user books **Then** 404, 404, and 400 (field `id`) respectively. | FR-33 | REQ-11, BR-13, BR-28, SEC-19 | DEC-014, DEC-027 |
| AC-BOOK-08 | **Given** alice booked 2 tickets at 50,000 **When** the admin changes the price to 75,000 **Then** alice's booking still shows `unitPriceCents 50000` and `totalPriceCents 100000` in `GET /api/bookings/me`, and a new 1-ticket booking is priced 75,000. | FR-16, FR-34 | BR-04, BR-22 | DEC-015 |
| AC-BOOK-09 | **Given** an upcoming event with 5 seats **When** 20 distinct users each book 1 ticket in parallel **Then** exactly 5 receive 201 and 15 receive 409 `INSUFFICIENT_SEATS` (no other status), `seatsAvailable = 0`, and exactly 5 `CONFIRMED` bookings totalling 5 tickets exist. | FR-32 | REQ-11, BR-02, BR-10 | DEC-008, DEC-043 |
| AC-BOOK-10 | **Given** an upcoming event with 5 seats **When** the booking insert fails after the seat decrement inside the transaction **Then** the transaction rolls back, `seatsAvailable` is still 5 and no booking row exists. | FR-30 | REQ-11, BR-02 | DEC-008 |
| AC-BOOK-11 | **Given** an upcoming event **When** the admin books, and when alice books the same event twice **Then** all requests succeed with 201 and alice has two separate booking rows. | FR-30, FR-34 | BR-23, BR-24 | DEC-005, DEC-017 |
| AC-BOOK-12 | **Given** an event priced 10,000,000 paise with 100,000 seats **When** a user books all 100,000 tickets **Then** `totalPriceCents` is `1000000000000` and is a JSON number (not a string) in both the 201 response and `GET /api/bookings/me`. | FR-34 | BR-04 | DEC-055 |
| AC-BOOK-13 | **Given** an upcoming event with 100,000 seats **When** `tickets` is `100001` or `2147483648` **Then** 400 `VALIDATION_ERROR` (field `tickets`), never 500, seats unchanged; **When** `tickets` is `100000` **Then** 201. | FR-31 | REQ-11, BR-02 | DEC-063 |

## 6. My Bookings (MYB)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-MYB-01 | **Given** alice has 2 bookings and bob has 1 **When** alice calls `GET /api/bookings/me` **Then** 200 `{ items }` contains exactly alice's 2 bookings in the booking shape, with no `userId`, and none of bob's. | FR-40 | REQ-13, BR-25, SEC-08 | DEC-021, DEC-027 |
| AC-MYB-02 | **Given** alice has a cancelled booking and a newer confirmed booking **When** she lists her bookings **Then** both statuses are returned, ordered by `createdAt` descending; the list is not paginated (all items returned). | FR-40 | REQ-13, BR-25 | DEC-021, DEC-024 |
| AC-MYB-03 | **Given** a newly registered user **When** they list bookings **Then** 200 `{ items: [] }`. | FR-40 | REQ-13 | DEC-021 |
| AC-MYB-04 | **Given** alice booked an event that was later soft-deleted **When** she lists bookings **Then** the booking is present with `event.isDeleted: true` and the event's name, code and venue. | FR-40 | REQ-13, BR-25 | DEC-014, DEC-057 |
| AC-MYB-05 | **Given** the My Bookings page **When** bookings load **Then** each card shows event name, status badge, local date/time with zone, venue, `tickets × unit price`, total (INR), booked-on date and event code, in API order, with a count "N bookings". | FR-77 | REQ-21, BR-04 | DEC-036 |
| AC-MYB-06 | **Given** bookings in each status **When** the page renders **Then** badges and secondary text follow the status table: "Confirmed"; "Confirmed" + "Event has started"; "Cancelled" + cancelled date; deleted event → additional "Event removed" badge (text, not colour alone). | FR-77 | REQ-21 | DEC-014, DEC-036 |
| AC-MYB-07 | **Given** the My Bookings page **When** data is loading, empty or failed **Then** it shows 3 skeletons with "Loading your bookings…", the empty state "You haven't booked anything yet." with "Browse events", or "We couldn't load your bookings." with "Try again". | FR-79 | REQ-21, REQ-23 | DEC-036 |
| AC-MYB-08 | **Given** alice has two bookings with the same `createdAt` **When** she lists her bookings **Then** they are ordered by `id` descending, so the order is the same on every call. | FR-40 | REQ-13, BR-25 | DEC-063 |

## 7. Cancellation (CAN)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-CAN-01 | **Given** alice holds a `CONFIRMED` 2-ticket booking for an upcoming event with 3 seats left **When** she sends `POST /api/bookings/:id/cancel` **Then** 200 booking with `status CANCELLED` and `cancelledAt` set; the event has 5 seats. | FR-52 | REQ-14, BR-05 | DEC-008, DEC-018 |
| AC-CAN-02 | **Given** alice's confirmed booking **When** bob, or the admin, tries to cancel it **Then** 403 `FORBIDDEN`, the booking stays `CONFIRMED` and seats are unchanged. | FR-50 | REQ-14, BR-05, SEC-08 | DEC-032 |
| AC-CAN-03 | **Given** alice cancelled a booking at time T1 **When** she cancels it again **Then** 409 `ALREADY_CANCELLED`, `cancelledAt` is still T1 and seats were restored only once. | FR-53 | BR-05 | DEC-008 |
| AC-CAN-04 | **Given** alice's confirmed booking whose event has started **When** she cancels **Then** 409 `EVENT_STARTED`, the booking stays `CONFIRMED`, seats unchanged. | FR-51 | BR-05 | DEC-018, DEC-056 |
| AC-CAN-05 | **Given** a cancel request **When** the id is unknown or malformed **Then** 404 `NOT_FOUND` or 400 respectively; **And** the order is 401 → 400 → 404 → 403 → 409, so a non-owner always gets 403 even for a cancelled or started booking, and an anonymous caller gets 401 even with a malformed id. | FR-50 | REQ-14, BR-28, SEC-15, SEC-19 | DEC-059 |
| AC-CAN-06 | **Given** a confirmed booking **When** its owner sends 10 cancel requests in parallel **Then** exactly one returns 200 and nine return 409 `ALREADY_CANCELLED`, none return 500, and seats are restored exactly once. | FR-53 | BR-05, BR-10 | DEC-008, DEC-056 |
| AC-CAN-07 | **Given** alice's booking was cancelled by the deletion of an upcoming event **When** she cancels it **Then** 409 `ALREADY_CANCELLED`; **And given** her booking of a started event that was deleted (still `CONFIRMED`, DEC-057) **When** she cancels **Then** 409 `EVENT_STARTED` and nothing changes. | FR-51, FR-53 | BR-05, BR-13 | DEC-014, DEC-057 |
| AC-CAN-08 | **Given** a confirmed booking on an upcoming event **When** its owner's cancel and the admin's delete run concurrently **Then** the delete returns 204, the cancel returns 200 or 409 `ALREADY_CANCELLED`, neither returns 500, the booking ends `CANCELLED`, and seats increase by the booking's tickets only if the cancel returned 200. | FR-17, FR-53 | BR-05, BR-13 | DEC-056, DEC-057 |
| AC-CAN-09 | **Given** a booking card **When** `canCancel(booking, now)` is evaluated **Then** "Cancel booking" is rendered only for `CONFIRMED` bookings whose `event.startsAt > now` and `event.isDeleted` is false; otherwise no button is rendered and the reason text is shown. | FR-77 | REQ-21, BR-05 | DEC-018, DEC-042 |
| AC-CAN-10 | **Given** an eligible booking **When** the user clicks "Cancel booking" **Then** a confirmation dialog opens with initial focus on "Keep booking"; "Keep booking" closes it without a request; "Cancel booking" sends the request, shows "Cancelling…" while pending, then closes, shows the toast "Booking cancelled. 2 tickets released." and refetches `['bookings','me']` and `['events']`. | FR-76, FR-77 | REQ-21, BR-05 | DEC-039, DEC-040 |
| AC-CAN-11 | **Given** the cancel dialog **When** the server replies `ALREADY_CANCELLED`, `EVENT_STARTED`, `FORBIDDEN` or `NOT_FOUND` **Then** the mapped message from SCREEN-SPECIFICATIONS §6.3 appears in the dialog alert, the confirm button becomes "Close", and bookings are refetched. | FR-76 | REQ-21, BR-05 | DEC-023 |
| AC-CAN-12 | **Given** alice's confirmed booking **When** she sends cancel with no body, or with `{}` **Then** 200; **When** the body contains any field (for example `{ "reason": "x" }`) **Then** 400 `VALIDATION_ERROR` naming the key, the booking stays `CONFIRMED` and seats are unchanged. | FR-52 | REQ-14, BR-05, SEC-04 | DEC-063 |

## 8. Admin (ADM)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-ADM-01 | **Given** a `USER` token **When** it calls `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id` or `POST /api/events/:id/add-seats` **Then** 403 `FORBIDDEN` and no data changes; **And** without a token → 401; **And** a `USER` sending an invalid body gets 403, not 400. | FR-60 | REQ-06, REQ-09, REQ-10, REQ-12, SEC-06, SEC-15 | DEC-029 |
| AC-ADM-02 | **Given** an upcoming event with capacity 10 and 7 seats **When** the admin sends `POST /api/events/:id/add-seats { "seats": 5 }` **Then** 200 event with `capacity 15` and `seatsAvailable 12`. | FR-61 | REQ-12, BR-12 | DEC-012 |
| AC-ADM-03 | **Given** a sold-out upcoming event **When** the admin adds 5 seats **Then** `seatsAvailable` becomes 5 and a subsequent 1-ticket booking returns 201. | FR-61 | REQ-12, BR-12 | DEC-012 |
| AC-ADM-04 | **Given** an add-seats request **When** `seats` is `0`, `-1`, `1.5`, `"5"`, missing, `100001`, or an extra field is present **Then** 400 and the event is unchanged; `seats` of `1` is accepted. | FR-61 | REQ-12, BR-12 | DEC-022 |
| AC-ADM-05 | **Given** an event with capacity 1 **When** the admin adds 99,999 seats **Then** 200 with capacity 100,000; **When** the admin then adds 1 more **Then** 400 `VALIDATION_ERROR` and capacity stays 100,000 (total capacity may never exceed 100,000). | FR-61 | REQ-12, BR-12 | DEC-055 |
| AC-ADM-06 | **Given** an unknown, soft-deleted or started event **When** the admin adds seats **Then** 404, 404 or 409 `EVENT_STARTED` respectively, and nothing changes. | FR-61 | REQ-12, BR-07, BR-12 | DEC-020 |
| AC-ADM-07 | **Given** an event with capacity 5 **When** 10 add-seats `{ seats: 1 }` and 10 single-ticket bookings run in parallel **Then** every add-seats returns 200, between 5 and 10 bookings succeed (k), the rest get 409 `INSUFFICIENT_SEATS`, final capacity is 15 and `seatsAvailable = 15 − k`. | FR-61 | REQ-11, REQ-12, BR-10 | DEC-008 |
| AC-ADM-08 | **Given** a `USER` is logged in **When** they open `/admin/events` **Then** they are redirected to `/events`, and the "Manage events" link is not shown in the navigation. | FR-72, FR-78 | REQ-22, SEC-06 | DEC-041 |
| AC-ADM-09 | **Given** the admin opens `/admin/events` **When** the table loads (`includePast=true`, `pageSize=50`) **Then** upcoming and past events are listed with status "Upcoming", "Sold out" or "Started"; started rows offer only Delete with the text "Started events can't be edited."; every action button's accessible name includes the event name. | FR-14, FR-78 | REQ-22, BR-07 | DEC-020, DEC-021 |
| AC-ADM-10 | **Given** the create dialog **When** the admin submits valid values **Then** `POST /api/events` is sent with `code` trimmed, `startsAt` as ISO UTC, `ticketPriceCents` as integer paise (₹1,499.00 → 149900), and empty optional fields omitted; on 201 the dialog closes, toast "Event created." appears and the table refetches; on 409 `EVENT_CODE_TAKEN` the message appears under the Code field and the typed values are kept. | FR-78 | REQ-22, BR-01 | DEC-040 |
| AC-ADM-11 | **Given** the edit dialog for an upcoming event **When** it opens **Then** fields are pre-filled, capacity is read-only text ("Use Add seats to increase it."), and the PUT body never contains `capacity` or `seatsAvailable`; on 409 `EVENT_STARTED` the form alert reads "This event has started and can no longer be changed." and the table refetches. | FR-78 | REQ-22, BR-07, BR-09 | DEC-013, DEC-020 |
| AC-ADM-12 | **Given** the add-seats dialog **When** the admin types 50 for an event at 34 of 200 **Then** the preview reads "New totals: 84 of 250"; value 0 shows "Enter a whole number of seats, 1 or more." and 100001 shows "Capacity can't exceed 100,000. You can add up to 99,800 seats.", with no request in either case; on 200 the toast "Added 50 seats to {name}." appears. | FR-78 | REQ-22, BR-12 | DEC-040 |
| AC-ADM-13 | **Given** the delete confirmation **When** it opens **Then** it states that confirmed bookings will be cancelled and seats not restored, with initial focus on "Keep event"; on 204 the toast "Event deleted. Its confirmed bookings were cancelled." appears and both `['events']` and `['bookings','me']` are invalidated; on 404 it shows "This event was already deleted." | FR-78 | REQ-22, REQ-10 | DEC-014, DEC-061 |
| AC-ADM-14 | **Given** the admin page **When** loading, empty or failed **Then** it shows a 6-row table skeleton, "No events yet." with "New event", or "We couldn't load events." with "Try again". | FR-79 | REQ-22, REQ-23 | DEC-036 |
| AC-ADM-15 | **Given** a started event **When** the admin adds seats that would also take capacity above 100,000 **Then** 409 `EVENT_STARTED` (state before the ceiling); **Given** an upcoming event with capacity 99,990 **When** two `{ seats: 10 }` requests run in parallel **Then** one returns 200 and one 400 `VALIDATION_ERROR`, and capacity is never above 100,000, because the ceiling is part of the conditional update. | FR-61 | REQ-12, BR-12 | DEC-055, DEC-063 |

## 9. Customer UI (UI)

| ID | Criterion | FR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-UI-01 | **Given** no stored token **When** a visitor opens `/events`, `/bookings` or `/admin/events` **Then** they are redirected to `/login` and returned to the original route after logging in; `/` redirects to `/events`; an authenticated user opening `/login` is redirected to `/events`. | FR-71, FR-72 | REQ-05, REQ-17 | DEC-001, DEC-041 |
| AC-UI-02 | **Given** the login form **When** submitted empty or with an invalid email **Then** field errors ("Enter your email.", "Enter a valid email address.", "Enter your password.") appear and no request is sent. | FR-71 | REQ-17 | DEC-040 |
| AC-UI-03 | **Given** valid credentials **When** the user logs in **Then** `auth.token` and `auth.user` are written to localStorage and the user lands on `/events`; **When** the server returns 401 **Then** the form alert reads "Invalid email or password.", the user stays on `/login` and no global logout runs; **When** 429 **Then** "Too many attempts. Wait a minute, then try again." | FR-71 | REQ-17, BR-19 | DEC-060, DEC-061 |
| AC-UI-04 | **Given** register mode (`/login?mode=register`) **When** a valid name, email and 8-to-72-character password are submitted **Then** the user is logged in and lands on `/events` with the toast "Welcome, {name}. Your account is ready."; a 7-character password shows "Use 8 to 72 characters." without a request; `EMAIL_TAKEN` appears under Email with a "Log in instead" link that keeps the email; server `details` are shown under the matching fields. | FR-71 | REQ-17, REQ-03 | DEC-025, DEC-040 |
| AC-UI-05 | **Given** a logged-in user **When** any non-auth API request returns 401 **Then** the stored token and user are removed, the query cache is cleared, and `/login` shows "Your session has ended. Log in again to continue." | FR-72 | REQ-05, REQ-17 | DEC-009, DEC-041, DEC-060 |
| AC-UI-06 | **Given** a logged-in user **When** they click "Log out" **Then** `auth.token` and `auth.user` are removed and they land on `/login`. | FR-72 | REQ-17 | DEC-009 |
| AC-UI-07 | **Given** an upcoming event **When** its card renders **Then** it shows name, venue, category, code, `startsAt` in local time with a zone abbreviation, price formatted in INR ("Free" for 0), "{seatsAvailable} of {capacity} seats left" ("Sold out" at 0), and the image or the category placeholder when `imageUrl` is null or fails to load. | FR-73 | REQ-18, REQ-15 | DEC-004, DEC-015, DEC-017 |
| AC-UI-08 | **Given** an event card **When** `startsAt <= now` **Then** the button is disabled with label "Started"; **When** upcoming and `seatsAvailable = 0` **Then** disabled "Sold out"; **When** both apply **Then** "Started"; **Otherwise** an enabled "Book" that opens the booking dialog. | FR-75 | REQ-20, BR-02, BR-03 | DEC-019, DEC-021, DEC-061 |
| AC-UI-09 | **Given** the booking dialog for an event with 3 seats at ₹1,499.00 **When** it opens **Then** tickets default to 1 and the total reads ₹1,499.00; "Decrease tickets" is disabled at 1 and "Increase tickets" at 3; each change updates the total in an `aria-live` region; typing 0, 1.5 or 4 shows "Enter a whole number of tickets, 1 or more." or "Only 3 seats are left." and no request is sent. | FR-75 | REQ-20, BR-02 | DEC-003, DEC-019 |
| AC-UI-10 | **Given** a valid ticket count **When** the user confirms **Then** `{ "tickets": n }` is sent as a number, the button reads "Booking…" (disabled, Escape ignored) while pending, and on 201 the success state "You're booked" shows tickets, event, total and booked-on time taken from the response; `['events']` and `['bookings','me']` are invalidated. | FR-75, FR-76 | REQ-20, REQ-11, BR-04 | DEC-040, DEC-045 |
| AC-UI-11 | **Given** the booking dialog **When** the server returns `INSUFFICIENT_SEATS` **Then** the mapped message appears, events are refetched, the ticket maximum is clamped to the new `seatsAvailable`, and at 0 the Confirm button is replaced by "This event just sold out."; **When** `EVENT_STARTED` or `NOT_FOUND` **Then** the mapped message appears and Confirm is hidden; **When** a network error or 500 **Then** the generic message appears and Confirm stays available. | FR-76 | REQ-20, BR-02, BR-03 | DEC-023 |
| AC-UI-12 | **Given** the events page **When** the first page is loading, empty without filters, or failed **Then** it shows 6 card skeletons with "Loading events…", "No upcoming events yet." (admins also see "Create an event"), or "We couldn't load events." with "Try again"; **And** "Load more" appends the next page and is replaced by "That's every upcoming event." at the end. | FR-73, FR-79 | REQ-18, REQ-23 | DEC-024, DEC-036 |
| AC-UI-13 | **Given** amounts and times from the API **When** formatted **Then** `149900` → "₹1,499.00", `10000000` → "₹1,00,000.00", `0` → "Free"; rupee input "0.29" converts to `29` paise; `2027-03-14T14:00:00.000Z` in Asia/Kolkata renders as "Sun, 14 Mar 2027, 7:30 pm IST". | FR-73 | REQ-18, BR-04 | DEC-015, DEC-017 |
| AC-UI-14 | **Given** an event whose `name` or `description` contains `<script>alert(1)</script>` **When** it renders on a card or in the dialog **Then** the text appears literally and no script runs. | FR-73 | REQ-18, SEC-17 | DEC-004 |
| AC-UI-15 | **Given** the frontend codebase **When** reviewed **Then** it is a React + Vite + TypeScript SPA styled with Tailwind CSS, using React Router and TanStack Query. | FR-70 | REQ-16 | DEC-010 |
| AC-UI-16 | **Given** any API error shown in the UI **When** the error `code` has a mapped message in SCREEN-SPECIFICATIONS **Then** the UI shows its own mapped copy, not the server `message`; **When** the code is not mapped **Then** the server `message` is shown as a fallback. | FR-76 | REQ-17, REQ-20, REQ-21, REQ-22 | DEC-023, DEC-063 |

## 10. Non-functional (NFR)

| ID | Criterion | FR / NFR | REQ / BR / SEC | DEC |
|---|---|---|---|---|
| AC-NFR-01 | **Given** each screen (`/login`, `/events` with the booking dialog open, `/bookings` with the cancel dialog open, `/admin/events` with the event dialog open) **When** `@axe-core/playwright` runs with WCAG 2.0/2.1/2.2 A and AA rules **Then** there are no violations of impact "serious" or "critical". | NFR-04, FR-79 | REQ-23 | DEC-061, DEC-062 |
| AC-NFR-02 | **Given** any dialog **When** it opens via keyboard **Then** focus moves into it, Tab is contained, Escape closes it (except while a request is pending) and focus returns to the trigger (for the booking dialog, the card's Book button); every journey (log in, book, cancel, create, add seats, delete) is completable with the keyboard alone. | NFR-04 | REQ-23 | DEC-039 |
| AC-NFR-03 | **Given** any unavailable action or status **When** displayed **Then** its reason is visible text ("Sold out", "Started", "Event removed", "Cancelled"), never colour alone, and disabled buttons keep their text label as the accessible name. | NFR-04, FR-75 | REQ-20, REQ-23 | DEC-036 |
| AC-NFR-04 | **Given** `prefers-reduced-motion: reduce` **When** dialogs, toasts, skeletons, error shake and the success check appear **Then** motion is removed or reduced to opacity only. | NFR-04 | REQ-23 | DEC-037 |
| AC-NFR-05 | **Given** viewport widths 360, 768, 1024 and 1440 px **When** each screen and dialog is shown **Then** there is no horizontal page scroll and no clipped content; at < 768 px the nav collapses behind "Menu" and the admin table becomes stacked rows. | NFR-05 | REQ-23 | DEC-062 |
| AC-NFR-06 | **Given** the seed dataset on a local machine **When** `GET /api/events` and `GET /api/events/search` are measured with the performance checks PERF-01..06 in [QUALITY-CHECKLIST.md](../05-quality/QUALITY-CHECKLIST.md) **Then** p95 latency is under 300 ms; the number is reported only after measuring. | NFR-03 | REQ-07, REQ-08 | DEC-062, DEC-063 |
| AC-NFR-07 | **Given** any API response **When** inspected **Then** helmet headers are present (`x-content-type-options: nosniff`) and `x-powered-by` is absent; CORS returns `Access-Control-Allow-Origin` only for `FRONTEND_ORIGIN`. | NFR-02 | SEC-09, SEC-10 | DEC-032 |
| AC-NFR-08 | **Given** an unexpected service error, an unknown `/api/*` route, malformed JSON, or a JSON body over 100 kB **When** the request is processed **Then** the responses are 500 `INTERNAL_ERROR` with a generic message and no stack, 404 `NOT_FOUND`, 400 `VALIDATION_ERROR` (field `body`), and 400 `VALIDATION_ERROR` respectively, all in the standard envelope. | NFR-02, NFR-06 | SEC-13 | DEC-023, DEC-058 |
| AC-NFR-09 | **Given** a failed login and an authenticated request that errors with 500 **When** the logger output is captured **Then** no logged string contains the password, the token, `Bearer` or the `Authorization` header. | NFR-02, NFR-08 | SEC-14 | DEC-032, DEC-047 |
| AC-NFR-10 | **Given** the database is reachable **When** `GET /api/health` is called without a token **Then** 200 `{ "status": "ok" }`; **Given** the database is unreachable **Then** 503 `{ "status": "unavailable" }` with no DB error text. | NFR-08 | REQ-02 | DEC-026, DEC-058 |
| AC-NFR-11 | **Given** the database schema **When** a write sets `seatsAvailable` above `capacity` or below 0, `ticketPriceCents` below 0, or `tickets` below 1 **Then** the database rejects it; **And** after every concurrency test `0 <= seatsAvailable <= capacity` and, for non-deleted events only, `seatsAvailable = capacity − sum(CONFIRMED tickets)`. | NFR-01 | BR-10, REQ-02 | DEC-012, DEC-063 |
| AC-NFR-12 | **Given** the latest two versions of Chrome, Edge, Firefox and Safari **When** the three E2E journeys are run (Chromium automated, others manually) **Then** they complete without functional or layout defects. | NFR-10 | REQ-16, REQ-23 | DEC-062 |
| AC-NFR-13 | **Given** any dialog (booking, cancel, event create/edit, add seats, delete) opened from a control **When** it closes by Escape, a close or keep button, or after a successful or failed request **Then** the code calls `focus()` on the triggering control after `dialog.close()` (it does not rely on the browser), so `document.activeElement` is that control; if the trigger no longer exists or is now disabled (for example the deleted row, or a Book button that became "Sold out"), focus goes to the fallback in RESPONSIVE-AND-ACCESSIBILITY §4.6. | NFR-04 | REQ-23 | DEC-039, DEC-063 |

## 11. Coverage of requirement IDs

| ID | Acceptance criteria |
|---|---|
| REQ-03 | AC-AUTH-01..06, AC-AUTH-12, AC-AUTH-13, AC-UI-04 |
| REQ-04 | AC-AUTH-07..09, AC-AUTH-12, AC-AUTH-16 |
| REQ-05 | AC-AUTH-10, AC-AUTH-11, AC-AUTH-14, AC-UI-01, AC-UI-05 |
| REQ-06 | AC-EVT-01..07, AC-ADM-01, AC-AUTH-15 |
| REQ-07 | AC-EVT-08..10, AC-NFR-06 |
| REQ-08 | AC-SRCH-01..08, AC-SRCH-12, AC-NFR-06 |
| REQ-09 | AC-EVT-11..17, AC-ADM-01 |
| REQ-10 | AC-EVT-18..21, AC-ADM-01, AC-ADM-13 |
| REQ-11 | AC-BOOK-01, 02, 04, 07, 09, 10, 13, AC-ADM-07, AC-UI-10 |
| REQ-12 | AC-ADM-02..07, AC-ADM-15 |
| REQ-13 | AC-MYB-01..04, AC-MYB-08 |
| REQ-14 | AC-CAN-01, 02, 05, 12 |
| REQ-15 | AC-EVT-01, 03, 22, AC-UI-07 |
| REQ-16 | AC-UI-15, AC-NFR-12 |
| REQ-17 | AC-UI-01..06, AC-UI-16 |
| REQ-18 | AC-UI-07, AC-UI-12..14 |
| REQ-19 | AC-SRCH-09..11 |
| REQ-20 | AC-UI-08..11, AC-UI-16, AC-NFR-03 |
| REQ-21 | AC-MYB-05..07, AC-CAN-09..11 |
| REQ-22 | AC-EVT-10, AC-ADM-08..14 |
| REQ-23 | AC-NFR-01..05, AC-NFR-12, AC-NFR-13, AC-UI-12, AC-MYB-07, AC-ADM-14 |
| BR-01 | AC-EVT-07, AC-EVT-16, AC-ADM-10 |
| BR-02 | AC-BOOK-02..05, AC-BOOK-09, AC-BOOK-10, AC-BOOK-13, AC-UI-08, AC-UI-09, AC-UI-11 |
| BR-03 | AC-BOOK-06, AC-UI-08, AC-UI-11 |
| BR-04 | AC-BOOK-01, AC-BOOK-08, AC-BOOK-12, AC-UI-10 |
| BR-05 | AC-CAN-01..12 |

Derived rules BR-06 to BR-28 and the SEC catalogue are cited per criterion above; the complete REQ/BR/DEL → FR → AC → TC → phase mapping is the requirements traceability matrix in [TEST-CASE-MATRIX.md §12](../05-quality/TEST-CASE-MATRIX.md#12-requirements-traceability-matrix).

## 12. Open points

1. **`tickets` upper bound.** Resolved by DEC-063 (integer 1–100,000; above → 400). Covered by AC-BOOK-02 and AC-BOOK-13.
2. **Order of the cumulative-capacity check on add-seats.** Resolved by DEC-063 (atomic in the conditional update; 401 → 403 → 400 schema → 404 → 409 `EVENT_STARTED` → 400 ceiling). Covered by AC-ADM-15.
3. **Empty search strings.** Resolved by DEC-063 (empty or whitespace-only values treated as absent). Covered by AC-SRCH-12.
4. **Minimum password length unit.** DEC-058 states 8–72 bytes UTF-8; criteria test the minimum with ASCII only, where characters equal bytes, and the maximum with multi-byte characters (TC-API-AUTH-06). No decision needed.
