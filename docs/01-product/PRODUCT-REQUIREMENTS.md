# Product Requirements: Event Ticket Booking System

| | |
|---|---|
| **Status** | Draft for review (documentation stage; no application code yet) |
| **Source of truth** | `Event Ticket Booking System Incubyte Assessment.pdf` (4 pages, project root) |
| **Canonical IDs** | REQ / BR / DEL from [REQUIREMENTS-REGISTER.md](../discovery/REQUIREMENTS-REGISTER.md); DEC from [DECISION-LOG.md](../discovery/DECISION-LOG.md) |
| **Related** | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md), [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md), [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md), [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |

This document merges the product overview, scope, personas, user journeys, functional requirements and non-functional requirements into one PRD. Where this document and the PDF disagree, the PDF wins and the conflict must be raised as an open point.

---

## 1. Product overview

### 1.1 What it is

A full-stack web application in which signed-in customers browse upcoming events (concerts, conferences, sports, theatre, comedy and other), search and filter them, book a whole number of tickets, review their bookings and cancel bookings before the event starts. Administrators create, update and delete events and add seats.

It consists of:

- A RESTful JSON API under `/api` (Node 24, Express, TypeScript, Prisma, PostgreSQL 16) (REQ-01, REQ-02, DEC-007, DEC-008).
- A React single-page application (Vite, TypeScript, Tailwind CSS, React Router, TanStack Query) (REQ-16, DEC-010).

### 1.2 Why it exists

The product is the deliverable of the Incubyte "TDD Kata: Event Ticket Booking System" assessment. Its purpose is to demonstrate, to assessors, competence in API design, database management and concurrency, frontend implementation, test-driven development, clean code, Git workflow and transparent AI usage (REQ-24 to REQ-29, DEL-01 to DEL-07). There are no real customers, payments or revenue; "success" is defined by the assessment, not by business KPIs.

### 1.3 Goals and success measures

| Goal | Success measure (verifiable) | Source |
|---|---|---|
| G1. Every mandatory endpoint behaves as specified | Each of the 11 PDF endpoints (plus `GET /api/health`) has passing API tests for its success path and every documented error code | REQ-03 to REQ-14, DEC-026 |
| G2. Business rules are enforced, including under concurrency | Each of BR-01 to BR-05 has at least one passing API test; concurrent booking of the last seats and concurrent double cancellation have passing tests showing no oversell and no double seat restore | BR-01 to BR-05, DEC-008 |
| G3. Complete, usable SPA | Every frontend requirement REQ-17 to REQ-22 is reachable in the UI and covered by component tests; 2 to 3 critical flows covered by Playwright | REQ-16 to REQ-22, DEC-011 |
| G4. Visual quality and responsiveness | UI passes the Phase G design review and the responsive and accessibility checks in [section 6](#6-non-functional-requirements) | REQ-23 |
| G5. Visible TDD | Commit history shows Red-Green-Refactor sequences, especially for backend logic; a test report generated from a real run is included | REQ-24, DEL-03 |
| G6. Submission is complete | README (explanation, local setup, screenshots, "My AI Usage"), `prompts/` folder, AI co-author trailers, fresh repository | REQ-26 to REQ-28, DEL-01, DEL-02, DEL-04, DEL-06 |

---

## 2. Scope

### 2.1 In scope: assessment requirements

| Area | Items | IDs |
|---|---|---|
| Authentication | Register, log in, token-based (JWT) protection of endpoints | REQ-03, REQ-04, REQ-05 |
| Events | Admin create, update, delete; list upcoming; search by name, venue, category, date range, price range; event fields | REQ-06 to REQ-10, REQ-15 |
| Inventory and bookings | Book tickets, admin add seats, my bookings, cancel own booking | REQ-11 to REQ-14 |
| Business rules | Unique event code, ticket count rules, no booking of past events, booking record contents, cancellation rules | BR-01 to BR-05 |
| Frontend | React + Tailwind SPA, auth forms, upcoming events view, search and filter, Book button with disabled states, My Bookings with Cancel, admin event management UI, appealing responsive design | REQ-16 to REQ-23 |
| Process and delivery | TDD, clean code, Git, AI co-authorship, README, test report, `prompts/` | REQ-24 to REQ-29, DEL-01 to DEL-07 |

### 2.2 Necessary supporting functionality

Not named by the PDF, but required to make the stated requirements work.

| Item | Why it is needed | Decision |
|---|---|---|
| Seeded admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`; seed fails if missing | Admin-only endpoints need an admin, and registration must never grant admin | DEC-002, DEC-031 |
| Seeded demo events | Reviewers need data to browse, search and book | DEC-002 (seed script) |
| Logout (client side: clear stored token and user) | Users must be able to end a session; any 401 also logs out | DEC-009, DEC-026 |
| Route guards for authenticated and admin-only screens | Events require login (DEC-001); admin UI must be hidden from customers | DEC-001, DEC-029 |
| Consistent error envelope `{ "error": { "code", "message", "details"? } }` | The UI must branch on error type and show clear errors (BR-01, BR-02) | DEC-023 |
| Disabled-state reason on the Book button ("Sold out" / "Started") | REQ-20 requires a disabled button; a reason makes it understandable | DEC-021 |
| `GET /api/health` | Readiness check for local setup and deployment (checks DB; 503 `{ "status": "unavailable" }` when the DB is unreachable) | DEC-026, DEC-058 |
| Pagination (`page`, `pageSize`) on list and search | Bounded responses | DEC-024 |
| Admin-only `includePast=true` on `GET /api/events` | Admins must be able to see and delete past events | DEC-021 |
| Rate limiting on `/api/auth/*` | Brute-force protection for login and register | DEC-030 |

### 2.3 Approved enhancements

| Enhancement | Detail | Decision |
|---|---|---|
| Booking dialog | Booking happens in a dialog opened from the event card's Book button, with a ticket quantity stepper (min 1, max `seatsAvailable`) and a live total. No event details page and no `GET /api/events/:id`. | DEC-003, DEC-019 |
| Optional event `description` and `imageUrl` | `description` up to 2000 characters; `imageUrl` an http/https URL up to 2048 characters (no uploads). A styled category placeholder is shown when there is no image or it fails to load. | DEC-004 |

Admins may also book tickets like any customer (DEC-005); this is a permission clarification rather than a feature.

### 2.4 Optional, undecided

| Item | Status |
|---|---|
| Deployed live application (DEL-05, brownie points) | Approved: Render (API + Postgres) + Vercel (frontend), in phase P9 after the mandatory deliverables (DEC-066) |

### 2.5 Explicitly out of scope

| Item | Reason |
|---|---|
| Payments | The PDF asks for booking records with a total price, not payment collection; real payment handling adds PCI and provider scope. |
| Refunds | No payments are taken, so cancellation only restores seats (BR-05). |
| QR codes or e-tickets | Not requested; the booking record is the ticket for assessment purposes. |
| Emails and notifications | Not requested; would need mail infrastructure and templates. |
| Waitlists | Not requested; sold-out events simply disable the Book button (REQ-20). |
| Analytics and reporting | Not requested; no admin dashboard metrics are required. |
| Seat maps or assigned seating | The PDF models seats as a count (`seats available`), not individual seats. |
| File uploads | Images are referenced by URL only (DEC-004); avoids file storage infrastructure. |
| Password reset | Requires email delivery, which is out of scope. |
| Social login (OAuth) | PDF requires register and login with token auth; third-party identity adds no assessed value. |
| Microservices | About 12 endpoints; a single layered Express service is simpler to build, test and explain (DEC-007). |

---

## 3. Personas

| | Visitor | Customer | Administrator |
|---|---|---|---|
| **Role in system** | Unauthenticated | `USER` (created by `POST /api/auth/register`) | `ADMIN` (created only by the seed script, DEC-002) |
| **Who** | Someone who opened the app link, for example an assessor on first launch | A person who wants to attend a concert or conference and book a few tickets quickly | The event organiser maintaining the catalogue |
| **Goals** | Understand what the app is; create an account or sign in with minimal effort | Find a relevant upcoming event fast; book the right number of tickets; trust the total; see and cancel bookings | Publish accurate events; correct details; add seats when demand is high; remove cancelled events, including past ones |
| **Can** | Register (auto-login on success, DEC-025); log in | Everything a Visitor can after login: list and search upcoming events; book; view own bookings; cancel own bookings before the event starts | Everything a Customer can (including booking, DEC-005); create, update and delete events; add seats; list past events with `includePast=true` |
| **Cannot** | See any events (DEC-001) | Use admin endpoints (403); cancel another user's booking (403); see past or deleted events; book more than `seatsAvailable` | Cancel another user's booking (403, DEC-032); update or add seats to a started event (409, DEC-020); change `capacity` or `seatsAvailable` through PUT (DEC-013) |
| **Frustrations to avoid** | Hitting a blank login wall with no context; unclear validation errors; losing typed input on error | Booking a sold-out event only to see an error; unclear why Book is disabled; totals that change after booking; not knowing whether a booking can still be cancelled | Duplicate event codes discovered late; accidental deletes; past events disappearing from management; unclear errors when an event has already started |

---

## 4. User journeys

Journeys are described in terms of capabilities. The screens are fixed by DEC-036: `/login` (login + register switch), `/events` (filter bar, card grid, "Load more", booking dialog with success state), `/bookings` (My Bookings) and `/admin/events` (table, create/edit dialog, add-seats dialog, delete confirmation); `/` redirects to `/events` (DEC-041). Layout and visual design are specified in [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) and [DESIGN-SYSTEM.md](../04-frontend/DESIGN-SYSTEM.md) (DEC-033 to DEC-037). Two decisions constrain all journeys: events require login (DEC-001), and booking happens in a dialog opened from an event card (DEC-003).

### 4.1 Customer journey

```mermaid
flowchart TD
    A([Visitor opens the app]) --> B{Valid token in localStorage?}
    B -- No --> C[Auth page: register or log in]
    B -- Yes --> E
    C --> C1[Submit registration: name, email, password]
    C1 -- 400 / 409 EMAIL_TAKEN / 429 --> C2[Show field or form error, keep input] --> C1
    C1 -- 201 token + user --> E[Upcoming events list]
    E --> F[Search and filter: name, venue, category, date range, price range]
    F --> E
    E --> G{Event bookable? seatsAvailable > 0 and not started}
    G -- No --> G1[Book disabled with reason: Sold out / Started]
    G -- Yes --> H[Book opens dialog: quantity stepper 1..seatsAvailable, live total]
    H --> I[Confirm booking]
    I -- 201 booking --> J[Success feedback; events and bookings refreshed]
    I -- 409 INSUFFICIENT_SEATS / EVENT_STARTED / 404 --> I2[Explain error; refresh event data] --> E
    J --> K[My Bookings: all bookings, newest first]
    K --> L{CONFIRMED, event not started and not deleted?}
    L -- No --> L1[No Cancel action; status shown]
    L -- Yes --> M[Cancel, with confirmation]
    M -- 200 booking CANCELLED --> N[Status updated; seats returned to the event]
    M -- 409 ALREADY_CANCELLED / EVENT_STARTED --> M2[Explain error; refresh bookings]
    K --> O[Log out: token and user cleared]
```

Notes:

- A returning customer logs in (`POST /api/auth/login`); wrong email or password both produce the same 401 message "Invalid email or password." (DEC-022), and an unknown email is compared against a dummy bcrypt hash so timing does not reveal which (DEC-060).
- Any 401 from any endpoint (expired token, deleted user) logs the user out and returns them to `/login` (DEC-009, DEC-026). The login form's own 401 is shown as a form error and does not trigger the global logout (DEC-060).
- The listed total in the dialog is a preview; the stored `totalPriceCents` is computed by the server from the price at booking time (BR-04).

### 4.2 Administrator journey

```mermaid
flowchart TD
    A([Admin opens the app]) --> B[Log in with seeded credentials]
    B -- 200 token + user role ADMIN --> C[Admin event management: upcoming and past events via includePast=true]
    C --> D[Create event: code, name, venue, category, startsAt, price, capacity, optional description and imageUrl]
    D -- 201 --> C
    D -- 400 VALIDATION_ERROR / 409 EVENT_CODE_TAKEN --> D1[Show field errors] --> D
    C --> E[Edit event details]
    E -- 200 --> C
    E -- 409 EVENT_STARTED / EVENT_CODE_TAKEN, 400 --> E1[Show error] --> E
    C --> F[Add seats: whole number 1..100000]
    F -- 200 capacity and seatsAvailable increased --> C
    F -- 409 EVENT_STARTED / 404 / 400 capacity would exceed 100000 --> F1[Show error]
    C --> G[Delete event, with confirmation; for an upcoming event it states confirmed bookings will be cancelled]
    G -- 204 --> H[Event hidden everywhere; upcoming event: its confirmed bookings now CANCELLED; started event: bookings unchanged]
    G -- 404 already deleted --> G1[Show error; refresh list]
    C --> I[Optionally browse and book as a customer]
```

Notes:

- Started events are read-only for update and add-seats but can be deleted (DEC-020); deleting a started event leaves its bookings unchanged as history (DEC-057).
- Deleted events disappear from list, search and booking, but bookings still show the event name with `isDeleted: true` (DEC-014, DEC-027). A deleted event's code stays reserved and cannot be reused (DEC-057).

---

## 5. Functional requirements

Conventions: each FR maps to the requirement and business rule IDs it satisfies and the decisions that shape it. The acceptance hint is a one-line summary; full Given/When/Then criteria will live in [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md). Endpoint contracts are defined in [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) and rules in [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md).

### 5.1 Authentication (Auth)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-01 | A visitor can register with name (1–100), email (valid, max 254 chars, stored lowercase, unique) and password (8–72 bytes UTF-8, the bcrypt limit). Strings are trimmed. Registration always creates role `USER`; unknown fields such as `role` are rejected. | REQ-03 | DEC-002, DEC-022, DEC-032, DEC-058 | `POST /api/auth/register` with `role: "ADMIN"` → 400 `VALIDATION_ERROR`; valid body → 201 with `user.role = "USER"`. |
| FR-02 | Successful registration returns `{ token, user }` and the client is logged in immediately. | REQ-03 | DEC-025 | 201 response contains a token usable on `GET /api/events`. |
| FR-03 | Registering an email that already exists (case-insensitive) is rejected. | REQ-03 | DEC-017, DEC-022 | Second register with `Alice@X.com` after `alice@x.com` → 409 `EMAIL_TAKEN`. |
| FR-04 | A registered user can log in with email and password and receives `{ token, user }`. Login validates only a well-formed email and a non-empty password of at most 200 characters; password policy applies at registration only. | REQ-04 | DEC-009, DEC-063 | Valid credentials → 200; `passwordHash` never present in any response. |
| FR-05 | Wrong email and wrong password produce the identical 401 response; an unknown email is compared against a dummy bcrypt hash so response timing is equal. | REQ-04 | DEC-022, DEC-060 | Both cases → 401 `UNAUTHENTICATED`, message "Invalid email or password." |
| FR-06 | All event and booking endpoints require `Authorization: Bearer <JWT>`; missing, invalid or expired tokens and tokens of deleted users are rejected. The user's current role is loaded from the database on every request. | REQ-05 | DEC-001, DEC-009, DEC-029, DEC-032 | No token → 401; token for deleted user → 401; customer on admin route → 403. |
| FR-07 | Auth endpoints are rate-limited per IP. | REQ-03, REQ-04 | DEC-030 | 11th request in one minute from one IP → 429 `RATE_LIMITED` (limiter disabled in test env; verified by configuration test). |

### 5.2 Events (Events)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-10 | Each event has `id` (UUID), `code`, `name`, `venue`, `category`, `startsAt`, `ticketPriceCents`, `capacity`, `seatsAvailable`, optional `description` and `imageUrl`, `createdAt`, `updatedAt`. | REQ-15 | DEC-004, DEC-012, DEC-015, DEC-016, DEC-017 | Event responses contain exactly the canonical event shape. |
| FR-11 | Admin can create an event; `seatsAvailable` is set to `capacity`; `startsAt` must be in the future; code is trimmed and uppercased. | REQ-06, REQ-15 | DEC-012, DEC-017, DEC-020 | Valid body → 201 with `seatsAvailable = capacity`; past `startsAt` → 400. |
| FR-12 | Event code must be unique across events, on create and on update (comparison after normalisation). Codes of soft-deleted events stay reserved. | BR-01 | DEC-017, DEC-023, DEC-057 | Create or update with `rock-01` when `ROCK-01` exists → 409 `EVENT_CODE_TAKEN`. |
| FR-13 | Any authenticated user can list upcoming events: `startsAt > now`, not deleted, sold-out included, sorted by `startsAt` ascending, paginated (default 12, max 50). | REQ-07 | DEC-001, DEC-021, DEC-024 | Past and deleted events absent; sold-out event present; response `{ items, page, pageSize, total }`. |
| FR-14 | Admin can list past (non-deleted) events as well with `includePast=true`; only `includePast=true` from a non-admin is rejected (`includePast=false` is accepted). Unknown query parameters, `pageSize` > 50 and invalid values → 400. | REQ-07, REQ-22 | DEC-021, DEC-058 | Customer with `includePast=true` → 403 `FORBIDDEN`. |
| FR-15 | Admin can update event details (code, name, venue, category, startsAt, ticketPriceCents, description, imageUrl). PUT is a full replacement: an omitted or `null` `description`/`imageUrl` is cleared. `capacity` and `seatsAvailable` are not accepted. | REQ-09 | DEC-013, DEC-020, DEC-058, DEC-059 | Body containing `capacity` → 400; valid body → 200. |
| FR-16 | Updating a started event is rejected; a changed `startsAt` must be in the future. Price changes never alter existing bookings. | REQ-09, BR-04 | DEC-015, DEC-020 | Update of started event → 409 `EVENT_STARTED`; booking `totalPriceCents` unchanged after price edit. |
| FR-17 | Admin can delete an event (soft delete). Deleting an upcoming event, in the same transaction, sets all its `CONFIRMED` bookings to `CANCELLED` with `cancelledAt`; deleting a started event leaves its bookings unchanged as history. Already-deleted → 404. | REQ-10 | DEC-014, DEC-020, DEC-057 | 204; event absent from list and search; bookings of a deleted upcoming event show `CANCELLED` and `event.isDeleted = true`; bookings of a deleted started event keep their status. |

### 5.3 Search (Search)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-20 | Authenticated users can search upcoming, non-deleted events by `name` and `venue` (partial, case-insensitive), `category`, `from`/`to` (ISO 8601, inclusive) and `minPriceCents`/`maxPriceCents` (inclusive). Filters are AND-combined; `%` and `_` in `name`/`venue` are matched literally; a filter sent with an empty or whitespace-only value is treated as absent; results paginated and sorted by `startsAt` ascending. | REQ-08 | DEC-022, DEC-024, DEC-027, DEC-058, DEC-063 | `?venue=arena&category=CONCERT` returns only events matching both. |
| FR-21 | Inconsistent ranges, invalid filter values (unknown `category`, malformed dates) and unknown query parameters are rejected (strict query schema). | REQ-08 | DEC-022, DEC-023, DEC-058 | `minPriceCents > maxPriceCents` or `from > to` → 400 `VALIDATION_ERROR` with `details`. |

### 5.4 Booking (Booking)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-30 | Any authenticated user (admins included) can book `{ tickets }` for an event; `seatsAvailable` decreases by `tickets` atomically. | REQ-11 | DEC-005, DEC-008 | 201; event `seatsAvailable` reduced by exactly `tickets`. |
| FR-31 | `tickets` must be an integer from 1 to 100,000 (the capacity ceiling, not a business cap); otherwise 400 and seats unchanged. | BR-02 | DEC-019, DEC-023, DEC-063 | `tickets: 0`, `1.5`, `"2"` or `100001` → 400; `seatsAvailable` unchanged. |
| FR-32 | `tickets` must not exceed `seatsAvailable`; otherwise 409 and seats unchanged. No per-booking cap beyond this. Concurrent requests can never oversell. | BR-02 | DEC-008, DEC-019 | Two concurrent requests for the last seat → one 201, one 409 `INSUFFICIENT_SEATS`; final `seatsAvailable = 0`. |
| FR-33 | Booking an event whose `startsAt` has passed (database clock, read once per transaction with `SELECT now()`) is rejected; booking a deleted or unknown event → 404. | BR-03 | DEC-017, DEC-014, DEC-056 | Started event → 409 `EVENT_STARTED`; deleted → 404 `NOT_FOUND`. |
| FR-34 | A booking stores user, event, tickets, `unitPriceCents` (price at booking time), `totalPriceCents = unitPriceCents × tickets` (frozen; stored as `BIGINT`, returned as a JSON number), `createdAt`, status `CONFIRMED`. Multiple bookings per user per event are allowed. | BR-04 | DEC-015, DEC-017, DEC-055 | Response totals match; later price change leaves totals unchanged. |

### 5.5 My Bookings (My Bookings)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-40 | An authenticated user can list all of their own bookings (confirmed and cancelled), newest first, not paginated, each with an embedded event summary `{ id, code, name, venue, startsAt, isDeleted }`. | REQ-13 | DEC-021, DEC-024, DEC-027, DEC-063 | Response `{ items }` contains only the caller's bookings, ordered by `createdAt` descending, then `id` descending. |

### 5.6 Cancellation (Cancellation)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-50 | Only the booking's owner can cancel it; anyone else (admins included) is rejected. Unknown booking → 404. Check order: 401 → 400 → 404 → 403 → 409. | REQ-14, BR-05 | DEC-032, DEC-059 | Other user or admin → 403 `FORBIDDEN`. |
| FR-51 | Cancellation is allowed only while `now() < startsAt`. | BR-05 | DEC-018 | Booking of a started event → 409 `EVENT_STARTED`. |
| FR-52 | Cancelling sets status `CANCELLED`, sets `cancelledAt`, and returns the booking's tickets to `seatsAvailable` in the same transaction. The request takes no body (`{}` accepted; any field → 400). | BR-05 | DEC-008, DEC-063 | 200; event `seatsAvailable` increased by `tickets`. |
| FR-53 | A booking cannot be cancelled twice, including under concurrent requests; seats are restored at most once. | BR-05 | DEC-008 | Second cancel → 409 `ALREADY_CANCELLED`; concurrent cancels → one 200, one 409, seats restored once. |

### 5.7 Admin (Admin)

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-60 | Create, update and delete event endpoints and add-seats are admin-only. | REQ-06, REQ-09, REQ-10, REQ-12 | DEC-002, DEC-029 | Customer token on any of these → 403 `FORBIDDEN`. |
| FR-61 | Admin can add seats `{ seats }` (integer 1–100,000); `capacity` and `seatsAvailable` both increase by `seats` atomically. Total `capacity` may never exceed 100,000 (→ 400 `VALIDATION_ERROR`), enforced in the same atomic update. Deleted → 404; started → 409 (checked before the ceiling). | REQ-12 | DEC-012, DEC-020, DEC-022, DEC-055, DEC-063 | 200 with both fields increased by `seats`; started event → 409 `EVENT_STARTED`; capacity 99,999 + 2 seats → 400. |
| FR-62 | The admin account exists only via the seed script using `ADMIN_EMAIL` / `ADMIN_PASSWORD`; the seed fails if either is missing. The seed also creates demo events. | REQ-06 (enabler) | DEC-002, DEC-031 | Seed without `ADMIN_EMAIL` exits with an error; no admin credentials in the repository. |

### 5.8 Frontend UX (Frontend UX)

Visual design, layout and component choices are decided by DEC-033 to DEC-041 and DEC-061 and documented in [DESIGN-SYSTEM.md](../04-frontend/DESIGN-SYSTEM.md), [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) and [FRONTEND-ARCHITECTURE.md](../04-frontend/FRONTEND-ARCHITECTURE.md). These FRs state required behaviour only.

| ID | Requirement | Maps to | Decisions | Acceptance hint |
|---|---|---|---|---|
| FR-70 | The SPA is built with React, TypeScript, Vite and Tailwind CSS, using React Router and TanStack Query. | REQ-16 | DEC-010 | Code review. |
| FR-71 | Registration and login forms with client-side checks mirroring server rules and display of server field errors from `details`. Unauthenticated users see only the auth page. | REQ-17 | DEC-001, DEC-011, DEC-025 | Submitting an invalid email shows a field error; successful register lands on events. |
| FR-72 | Authenticated route guard (`RequireAuth`) and admin route guard (`RequireAdmin`); any 401 except the login form's own clears the stored token and user (`auth.token`, `auth.user`) and returns to `/login`; logout available. | REQ-05, REQ-17 | DEC-009, DEC-026, DEC-041, DEC-060, DEC-061 | Expired token causes redirect to auth page. |
| FR-73 | The `/events` screen (`/` redirects to it) shows upcoming events as cards with "Load more" pagination; each card shows name, venue, category, date and time in local time, price formatted in INR, seats left, and image or category placeholder. | REQ-18 | DEC-003, DEC-004, DEC-015, DEC-017, DEC-024, DEC-036 | Seeded events render; missing `imageUrl` shows placeholder. |
| FR-74 | A filter bar for name, venue, category, date range and price range. With no filter set the page calls `GET /api/events`; with any filter set it calls `GET /api/events/search`. Date filters convert local start-of-day / end-of-day to ISO UTC. Empty results show an empty state. | REQ-19 | DEC-027, DEC-061 | Filtering by category shows only that category. |
| FR-75 | Each event card has a "Book" button that opens a booking dialog with a quantity stepper (1 to `seatsAvailable`) and live total. The button is disabled with a visible reason when `seatsAvailable = 0` ("Sold out") or the event has started ("Started"); when both apply the label is "Started". | REQ-20, BR-02, BR-03 | DEC-003, DEC-019, DEC-021, DEC-061 | Sold-out card shows disabled "Sold out"; stepper cannot exceed seats left. |
| FR-76 | After booking or cancelling, event and booking data are refreshed; API errors (`INSUFFICIENT_SEATS`, `EVENT_STARTED`, `NOT_FOUND`, `ALREADY_CANCELLED`) are shown as clear messages written by the UI and mapped from the error `code` (the server `message` is only a fallback). | REQ-20, REQ-21 | DEC-010, DEC-023, DEC-063 | Booking response 409 shows a message and refreshed seat count. |
| FR-77 | A "My Bookings" page lists the user's bookings with status, tickets, total, booking date and event summary; "Cancel" appears only on bookings that are `CONFIRMED`, whose event has not started and is not deleted. Deleted events are labelled. | REQ-21, BR-05 | DEC-014, DEC-018, DEC-021 | Cancelled and past bookings show no Cancel button. |
| FR-78 | Admin UI (`/admin/events`) to create, edit and delete events (delete requires confirmation; for an upcoming event it states confirmed bookings will be cancelled) and to add seats; it lists upcoming and past events; started events show edit and add-seats as unavailable. | REQ-22 | DEC-013, DEC-014, DEC-020, DEC-021, DEC-036, DEC-057 | Admin can complete create, edit, add seats and delete through the UI. |
| FR-79 | The UI is visually appealing ("Box Office Editorial", light theme only), responsive and accessible per NFR-04 and NFR-05, with skeleton loading, empty, error and success states for every screen. | REQ-23 | DEC-033, DEC-034, DEC-036, DEC-037 | Phase G design review; responsive and accessibility checks. |

---

## 6. Non-functional requirements

| ID | Category | Requirement | Measurable target / verification | Source |
|---|---|---|---|---|
| NFR-01 | Data integrity and concurrency | Seat changes happen only through atomic conditional updates inside transactions (booking, cancellation, add seats, delete). DB CHECK constraints enforce `0 <= seatsAvailable <= capacity`, `ticketPriceCents >= 0`, `tickets >= 1`; total `capacity` never exceeds 100,000 (guarded in the add-seats conditional update, over → 400). Money is integer paise throughout (`totalPriceCents` is `BIGINT`, serialised as a JSON number). "Now" is the database clock, read once per transaction; every transaction locks the event row before any booking row. | Zero oversells and zero double restores in concurrency tests running N parallel requests against the real Postgres test DB; constraint violation tests. See [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md). | BR-02, BR-05, DEC-008, DEC-012, DEC-015, DEC-055, DEC-056 |
| NFR-02 | Security | bcryptjs cost 12 (4 in tests); unknown-email login compared against a dummy hash; `TRUST_PROXY` (default off) for rate limiting behind a proxy; JSON body limit 100 kB (over limit → 400 `VALIDATION_ERROR`); HS256 JWT (`JWT_SECRET` ≥ 32 chars, startup fails otherwise), payload `{ sub }`, 24h expiry; helmet; CORS allowlist `FRONTEND_ORIGIN`; Zod strict schemas; Prisma parameterised queries; auth rate limit 10 req/min/IP; generic 500 messages; logs exclude passwords, tokens and `Authorization`. Details in [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md). | API tests for 401/403 paths and unknown-field rejection; startup test for short `JWT_SECRET`; `passwordHash` absent from all responses. | REQ-05, DEC-009, DEC-028 to DEC-032, DEC-058, DEC-060 |
| NFR-03 | Performance | List and search remain fast at seed scale; queries use indexes on `Event(startsAt)`, `Event(category)`, unique `Event(code)`, `Booking(userId, createdAt)`, `Booking(eventId)`; no text-search index at this scale; page size capped at 50. | Target (approved): `GET /api/events` and `GET /api/events/search` p95 under 300 ms locally with the seed dataset. Measured manually or by a simple script; no number is reported until measured. | REQ-07, REQ-08, DEC-017, DEC-024, DEC-062 |
| NFR-04 | Accessibility | WCAG 2.2 level AA target: semantic HTML, labelled form controls, visible focus, full keyboard operation including the booking dialog (focus trap, Escape closes, focus explicitly returned to the Book button or other trigger after close, DEC-063), colour contrast AA, disabled-button reasons exposed as text, animations respect `prefers-reduced-motion`. | Automated `@axe-core/playwright` checks in E2E tests plus manual keyboard pass of the customer and admin journeys. | REQ-23, DEC-037, DEC-061, DEC-062 |
| NFR-05 | Responsiveness | Layout works from 360 px to 1440 px wide without horizontal scrolling or clipped content. | Manual and Playwright viewport checks at 360, 768, 1024 and 1440 px. | REQ-23, DEC-062 |
| NFR-06 | Maintainability | Backend layered routes → controllers → services → Prisma client, with no separate repository layer (services call Prisma directly); TypeScript `strict`; ESLint + Prettier; meaningful names and comments explaining "why"; single error middleware producing the canonical error envelope. | Code review against SOLID; lint and type-check pass. | REQ-25, DEC-007, DEC-023, DEC-046, DEC-048 |
| NFR-07 | Testability | Tests written first (Red-Green-Refactor visible in commits); Vitest + Supertest against a real Postgres test DB; React Testing Library; Playwright for 2 to 3 critical flows. Coverage must be meaningful: every FR and every error code has at least one test. Guide (not a hard gate): ≥ 90 % line coverage on backend services and middleware. | `docs/TEST-REPORT.md` generated from a real `vitest --coverage` run (DEL-03); mapping in [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md). Strategy in [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md). | REQ-24, DEC-011, DEC-042 to DEC-045 |
| NFR-08 | Observability | `pino-http` writes one structured (JSON) log line per request with method, path, status and duration; redacts the `authorization` header, `password` and `token`; silent in tests. 500 errors log the stack server-side only. `GET /api/health` returns 200 `{ "status": "ok" }` when the DB is reachable, otherwise 503 `{ "status": "unavailable" }`. | Log output reviewed manually; health endpoint API test. | DEC-026, DEC-032, DEC-047, DEC-058 |
| NFR-09 | Portability | PostgreSQL 16 runs via Docker Compose (Postgres only) with a separate test database, configured through `backend/.env.test` with its own `DATABASE_URL`; API on port 4000, Vite on 5173; all configuration via environment variables with a committed `.env.example`; runs on Windows, macOS and Linux with Node 24. | A reviewer can follow the README to start DB, migrate, seed, and run both apps. | REQ-02, DEL-02, DEC-008, DEC-031, DEC-052, DEC-060 |
| NFR-10 | Browser support | Latest 2 versions of evergreen browsers: Chrome, Edge, Firefox, Safari. | Playwright runs on Chromium at minimum; manual smoke test on the others. | REQ-16, DEC-062 |

---

## 7. Requirements traceability summary

Acceptance criteria and test case IDs are added later in [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) and [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

| REQ / BR | Functional requirements | API endpoint or UI area | Primary doc | Acceptance criteria | Test cases |
|---|---|---|---|---|---|
| REQ-03 | FR-01, FR-02, FR-03, FR-07 | `POST /api/auth/register` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-04 | FR-04, FR-05, FR-07 | `POST /api/auth/login` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-05 | FR-06, FR-72 | All protected endpoints; route guards | [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-06 | FR-11, FR-60, FR-62 | `POST /api/events` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-07 | FR-13, FR-14 | `GET /api/events` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-08 | FR-20, FR-21 | `GET /api/events/search` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-09 | FR-15, FR-16, FR-60 | `PUT /api/events/:id` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-10 | FR-17, FR-60 | `DELETE /api/events/:id` | [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-11 | FR-30 | `POST /api/events/:id/book` | [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-12 | FR-60, FR-61 | `POST /api/events/:id/add-seats` | [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-13 | FR-40 | `GET /api/bookings/me` | [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-14 | FR-50, FR-51, FR-52, FR-53 | `POST /api/bookings/:id/cancel` | [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-15 | FR-10, FR-11 | Event model and event responses | [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-16 | FR-70 | Frontend application | [SYSTEM-ARCHITECTURE.md](../02-architecture/SYSTEM-ARCHITECTURE.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-17 | FR-71, FR-72 | UI: auth page | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-18 | FR-73 | UI: upcoming events view | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-19 | FR-74 | UI: search and filter | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-20 | FR-75, FR-76 | UI: event card Book button and booking dialog | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-21 | FR-76, FR-77 | UI: My Bookings | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-22 | FR-14, FR-78 | UI: admin event management | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| REQ-23 | FR-79; NFR-04, NFR-05 | Whole UI | [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| BR-01 | FR-12 | `POST /api/events`, `PUT /api/events/:id` | [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| BR-02 | FR-31, FR-32, FR-75 | `POST /api/events/:id/book`; booking dialog | [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| BR-03 | FR-33, FR-75 | `POST /api/events/:id/book`; Book button | [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| BR-04 | FR-16, FR-34 | `POST /api/events/:id/book`; Booking model | [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |
| BR-05 | FR-50, FR-51, FR-52, FR-53, FR-77 | `POST /api/bookings/:id/cancel`; My Bookings Cancel | [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md) | [ACCEPTANCE-CRITERIA.md](./ACCEPTANCE-CRITERIA.md) | [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md) |

REQ-01, REQ-02 and REQ-24 to REQ-29 are covered by NFR-02, NFR-06, NFR-07 and NFR-09 and by the delivery process in [IMPLEMENTATION-PLAN.md](../06-delivery/IMPLEMENTATION-PLAN.md). DEL-01 to DEL-07 are tracked there as well.

---

## 8. Assumptions and open points

### 8.1 Assumptions

| # | Assumption | Basis |
|---|---|---|
| A1 | The application runs as a single instance; the in-memory rate-limit store is acceptable. | DEC-030 |
| A2 | Single currency INR; prices entered and stored in paise. | DEC-015 |
| A3 | Times are stored in UTC and displayed in the browser's local time zone; "started" is judged by the database clock (`SELECT now()` once per transaction). | DEC-017, DEC-056 |
| A4 | Reviewers run the app locally with Docker; deployment is optional. | DEL-05, DEC-008 |
| A5 | Stored `user` data in the browser may be stale until next login; the server's role check is authoritative. | DEC-026, DEC-029 |
| A6 | The seed dataset is small (tens of events), which is what the NFR-03 performance target refers to. | Seed script, DEC-002 |

### 8.2 Open points

All open points raised when this PRD was first drafted are resolved.

| # | Former open point | Resolution |
|---|---|---|
| O1 | Screen structure, navigation, booking-dialog layout and auth page design | Resolved by DEC-036 (with DEC-033, DEC-041); see [SCREEN-SPECIFICATIONS.md](../04-frontend/SCREEN-SPECIFICATIONS.md) |
| O2 | Whether the events view calls list or search | Resolved by DEC-061: `GET /api/events` without filters, `GET /api/events/search` with any filter |
| O3 | Structured request logging and logger library | Resolved by DEC-047: `pino-http` with redaction, silent in tests |
| O4 | Separate repository layer | Resolved by DEC-046: no repository layer; services call Prisma directly |
| O5 | NFR-03, NFR-04, NFR-05, NFR-10 targets needed owner confirmation | Resolved by DEC-062: targets approved |
| O6 | Search validation for unknown `category` or malformed dates | Resolved by DEC-058: strict query schemas → 400 `VALIDATION_ERROR` |
| O7 | Deployment target and whether DEL-05 is attempted | Resolved by DEC-066 (deploy on Render + Vercel in P9) |

The product name is "Box Office" (DEC-068).
