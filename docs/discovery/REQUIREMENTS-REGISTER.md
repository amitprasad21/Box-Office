# Requirements Register

Every requirement extracted from `Event Ticket Booking System Incubyte Assessment.pdf` (the only source document, 4 pages).
These IDs are canonical: every other document refers to them.

- **Type:** `REQ` = functional or process requirement, `BR` = business rule (PDF p.2), `DEL` = deliverable or submission rule.
- **M/O:** Mandatory or Optional.
- **Status:** `Confirmed` = stated by the PDF; implementation approach approved in [DECISION-LOG.md](./DECISION-LOG.md).

## Backend

| ID | Requirement | Page | M/O | Proposed implementation | Verification | Decisions | Status |
|---|---|---|---|---|---|---|---|
| REQ-01 | Backend in Node.js/TypeScript (Express or NestJS), Python or Ruby | 1 | M | Express + TypeScript | Code review | DEC-007 | Confirmed |
| REQ-02 | Connect to a real (not in-memory) database | 1 | M | PostgreSQL 16 via Prisma | Integration tests against Postgres | DEC-008 | Confirmed |
| REQ-03 | Users can register (`POST /api/auth/register`) | 1 | M | Creates `USER`, returns `{ token, user }` | API tests | DEC-002, DEC-025 | Confirmed |
| REQ-04 | Users can log in (`POST /api/auth/login`) | 1 | M | Returns `{ token, user }` | API tests | DEC-009 | Confirmed |
| REQ-05 | Token-based auth (e.g. JWT) secures protected endpoints | 1 | M | Bearer JWT, DB user lookup per request | API tests (401/403) | DEC-009, DEC-029, DEC-032 | Confirmed |
| REQ-06 | `POST /api/events` adds an event (admin only) | 1 | M | Zod-validated create | API tests | DEC-012, DEC-020 | Confirmed |
| REQ-07 | `GET /api/events` lists all upcoming events (protected) | 1 | M | Upcoming, non-deleted, paginated; admin `includePast` | API tests | DEC-001, DEC-021, DEC-024 | Confirmed |
| REQ-08 | `GET /api/events/search` by name, venue, category, date range, price range (protected) | 1 | M | AND-combined filters, paginated | API tests | DEC-022, DEC-027 | Confirmed |
| REQ-09 | `PUT /api/events/:id` updates details (admin only) | 1 | M | Details only, no seat fields | API tests | DEC-013, DEC-020 | Confirmed |
| REQ-10 | `DELETE /api/events/:id` deletes an event (admin only) | 1 | M | Soft delete + cancel confirmed bookings | API tests | DEC-014 | Confirmed |
| REQ-11 | `POST /api/events/:id/book` with `{ "tickets": n }`; seats available decrease by n | 1 | M | Atomic conditional decrement in a transaction | API + concurrency tests | DEC-008 | Confirmed |
| REQ-12 | `POST /api/events/:id/add-seats` with `{ "seats": n }` (admin only) | 1 | M | Increments `capacity` and `seatsAvailable` | API tests | DEC-012, DEC-022 | Confirmed |
| REQ-13 | `GET /api/bookings/me` lists the logged-in user's bookings | 1 | M | All bookings, newest first, event summary embedded | API tests | DEC-021, DEC-027 | Confirmed |
| REQ-14 | `POST /api/bookings/:id/cancel` (only the user who made it) | 1 | M | Conditional status update + seat restore | API + concurrency tests | DEC-018, DEC-032 | Confirmed |
| REQ-15 | Event has unique ID, event code, name, venue, category, date and time, ticket price, seats available | 1 | M | `id, code, name, venue, category, startsAt, ticketPriceCents, seatsAvailable` (+ `capacity`, optional `description`, `imageUrl`) | Schema review, API tests | DEC-004, DEC-012, DEC-015, DEC-016 | Confirmed |

## Business rules (PDF p.2)

| ID | Rule | Page | M/O | Proposed implementation | Verification | Decisions | Status |
|---|---|---|---|---|---|---|---|
| BR-01 | Unique event code: create or update with an existing code is rejected with a clear error | 2 | M | Unique index on normalised (uppercased) code → 409 `EVENT_CODE_TAKEN` | API tests (create and update) | DEC-017, DEC-023 | Confirmed |
| BR-02 | Tickets must be a whole number ≥ 1 and ≤ seats available; invalid requests rejected with a clear error, seats unchanged | 2 | M | Zod integer ≥ 1 → 400; conditional decrement → 409 `INSUFFICIENT_SEATS`; seats asserted unchanged | API tests | DEC-019 | Confirmed |
| BR-03 | An event whose date and time have passed cannot be booked | 2 | M | `startsAt > now()` in the conditional update → 409 `EVENT_STARTED` | API tests | DEC-017 | Confirmed |
| BR-04 | Booking stores user, event, tickets, total price (price at booking time × tickets), booking date/time, status (confirmed or cancelled) | 2 | M | `Booking` with `unitPriceCents`, `totalPriceCents` frozen, `createdAt`, `status` | API tests incl. price change after booking | DEC-015 | Confirmed |
| BR-05 | Only the booking's user can cancel, only before the event starts; marks cancelled, returns tickets to seats available; cannot cancel twice | 2 | M | 403 non-owner; 409 `EVENT_STARTED`; 409 `ALREADY_CANCELLED`; seats restored in same transaction | API + concurrency tests | DEC-018, DEC-032 | Confirmed |

Derived and supporting rules (BR-06 onward), such as future `startsAt` on create, read-only started events, capacity ceiling, register-always-USER and generic login error, are defined in [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md). They come from approved decisions, not from the PDF.

## Frontend (PDF p.2)

| ID | Requirement | Page | M/O | Proposed implementation | Verification | Decisions | Status |
|---|---|---|---|---|---|---|---|
| REQ-16 | Modern SPA using HTML5, CSS3, Tailwind and React | 2 | M | React + Vite + TypeScript + Tailwind | Code review | DEC-010 | Confirmed |
| REQ-17 | Registration and login forms | 2 | M | Auth screens | Component + E2E tests | DEC-001, DEC-025 | Confirmed |
| REQ-18 | Dashboard or homepage showing all upcoming events | 2 | M | Events page | Component + E2E tests | DEC-021 | Confirmed |
| REQ-19 | Search and filter events | 2 | M | Filter bar → `GET /api/events/search` | Component + E2E tests | DEC-027 | Confirmed |
| REQ-20 | "Book" button on each event to choose ticket count; disabled if sold out or already started | 2 | M | Card button + booking dialog | Component tests | DEC-003, DEC-019 | Confirmed |
| REQ-21 | "My Bookings" page with "Cancel" on bookings that can still be cancelled | 2 | M | My Bookings page | Component + E2E tests | DEC-018, DEC-021 | Confirmed |
| REQ-22 | Admin UI to add, update and delete events, and to add seats | 2 | M | Admin events page | Component + E2E tests | DEC-013, DEC-014, DEC-020 | Confirmed |
| REQ-23 | Visually appealing, responsive, great user experience | 2 | M | Design system (Phase G) | Impeccable critique/audit, responsive checks | Phase G | Confirmed |

## Process (PDF p.2–3)

| ID | Requirement | Page | M/O | Proposed implementation | Verification | Decisions | Status |
|---|---|---|---|---|---|---|---|
| REQ-24 | TDD: tests first, visible Red-Green-Refactor in commit history (esp. backend); high, meaningful coverage | 2 | M | Phase I workflow | Commit history, coverage report | DEC-011 | Confirmed |
| REQ-25 | Clean code, SOLID, meaningful comments and naming | 2 | M | Layered backend, Phase J conventions | Code review | DEC-007 | Confirmed |
| REQ-26 | Git, frequent clear commits narrating the journey | 3 | M | Phase K workflow | Commit history | Phase K | Confirmed |
| REQ-27 | AI co-author trailer on every AI-assisted commit (two blank lines before trailer) | 3 | M | Phase K workflow | Commit history | Phase K | Confirmed |
| REQ-28 | README section titled "My AI Usage": tools, how used, reflection | 3 | M | README | Review | Phase K | Confirmed |
| REQ-29 | Be ready to discuss AI usage in the interview | 3 | M | AI usage plan | n/a | Phase K | Confirmed |

## Deliverables and submission (PDF p.3–4)

| ID | Requirement | Page | M/O | Proposed implementation | Verification | Decisions | Status |
|---|---|---|---|---|---|---|---|
| DEL-01 | Public Git repository link or Git bundle | 3–4 | M | Phase L | Submission checklist | Phase L | Confirmed |
| DEL-02 | README: project explanation, local setup (backend and frontend), screenshots, "My AI Usage" | 3 | M | Root README | Submission checklist | Phase L | Confirmed |
| DEL-03 | Test report showing results of the test suite | 3 | M | Generated from real test runs | Submission checklist | Phase I | Confirmed |
| DEL-04 | `prompts/` folder at repo root with every AI session exactly as exported (no summarising, editing or converting; redaction of credentials, personal info, local paths allowed) | 3–4 | M | Raw session exports | Submission checklist | Phase K | Confirmed |
| DEL-05 | Deployed live application link | 4 | O | Phase L | Submission checklist | Phase L | Confirmed |
| DEL-06 | Fresh repository; first commit dated after receiving the assessment; no reuse of other Incubyte katas; no plagiarism | 4 | M | New repo for this kata | Git log | Phase K | Confirmed |
| DEL-07 | Bundle option: commit everything, `git bundle create <name>.bundle --all`, verify, upload | 4 | M if bundle chosen | Phase L | `git bundle verify` | Phase L | Confirmed |
