# Discovery Log

Running record of the product discovery conversation, so the work can resume after any interruption.
Decisions are recorded formally in [DECISION-LOG.md](./DECISION-LOG.md).

## Ground rules

- Source of truth: `Event Ticket Booking System Incubyte Assessment.pdf` (4 pages), project root.
- Discuss first, document second, implement later. No application code, dependency installs, git init or migrations without separate approval.
- Ponytail philosophy: the simplest implementation that fully satisfies the requirements, never cutting data integrity, concurrency safety, security, accessibility or meaningful tests.

## Stage 1–2: Inspection (2026-12-11)

**Workspace:** `C:\ZZassingment` contains only the assessment PDF. It is not a git repository, and it has no code, CLAUDE.md or design assets.

**Toolchain present:** Node 24.12, npm 10.2, Git 2.44, Docker 28.4. PostgreSQL is not installed locally (no `psql`), so Docker is the likely way to run it.

**Skills:**

| Skill | State |
|---|---|
| design-extract | Installed (runs via `npx designlang`) |
| React Bits | Not installed; components are copy-in source (shadcn/jsrepo), licence MIT + Commons Clause |
| GSAP skills | Installed (8 skills) |
| Playwright CLI | Skill installed; CLI binary not on PATH |
| Transitions.dev | Installed (+ transitions-polish) |
| Impeccable | Installed (v4.8) |
| ECC | Not installed; selective install possible (`tdd-workflow`, `security-review`) |
| Ponytail | Installed in a different Claude profile for another project; not active here; applied as a principle |

No skill has been installed or changed.

**Open ambiguities identified:** see the Phase A decisions below for those already resolved. Still open for later phases:
- Total capacity vs seats available (Phase C).
- Event deletion when bookings exist vs the "booking record must be stored" rule (Phase C).
- `GET /api/events/search` must be routed before any `/:id` route (Phase E).
- `prompts/` must contain this and every other AI session, complete and unedited (Phase K).
- The repo's first commit must be dated after the assessment was received (Phase K).

## Phase A: Product vision and scope (2026-12-11)

Questions asked: public browsing, admin creation, details page vs dialog, extra event fields, admin booking.
Answer: the owner accepted all recommendations. See DEC-001 to DEC-006.

### Scope summary

| Category | Items |
|---|---|
| Assessment requirements | Register and login (JWT); admin create, update and delete events; add seats; list upcoming events; search and filter by name, venue, category, date range and price range; book tickets; my bookings; cancel booking; all business rules on PDF p.2; React + Tailwind SPA; TDD; README with "My AI Usage"; test report; `prompts/` |
| Necessary supporting functionality | Seeded admin account and demo events; logout; route guards for authenticated and admin routes; consistent API error format; disabled-state reasons on the Book button ("Sold out" / "Started") |
| Approved enhancements | Optional `description` and `imageUrl` on events (DEC-004); booking dialog with a live total (DEC-003) |
| Optional, undecided | Deployment (Phase L) |
| Explicitly out of scope | Payments, refunds, QR or e-tickets, emails and notifications, waitlists, analytics, seat maps, file uploads, password reset, social login, microservices |

Status: **Phase A closed.**

## Phase B: Technology stack (2026-12-11)

Questions asked: Express vs NestJS, data access, token storage, frontend data fetching, validation and test tools.
Answer: the owner accepted all recommendations. See DEC-007 to DEC-011.

**Stack:** Express + TypeScript, Prisma, PostgreSQL 16 (Docker Compose), Zod, JWT Bearer (24h); React + Vite + TypeScript + Tailwind, React Router, TanStack Query; Vitest, Supertest, React Testing Library, Playwright.

Deferred to later phases: logging approach (J), error format (E), rate limiting, CORS and headers (F), deployment (L).

Status: **Phase B closed.**

## Phase C: Database and data model (2026-12-11)

Questions asked: capacity vs seats available, seat edits via PUT, deletion with bookings, money format and currency, category list. Minor proposals were presented for challenge.
Answer: the owner accepted all recommendations and proposals. See DEC-012 to DEC-017.

**Entities:** User, Event, Booking (no others justified).

**Concurrency handling agreed:**

| Situation | Handling |
|---|---|
| Simultaneous booking of last seats | Conditional decrement `WHERE seatsAvailable >= n AND startsAt > now() AND deletedAt IS NULL`; 0 rows → 409 |
| Insert fails after decrement | Same transaction; full rollback |
| Double or concurrent cancellation | Conditional `WHERE status = 'CONFIRMED'`; 0 rows → 409 |
| Price edited after booking | `totalPriceCents` frozen on booking |
| Delete with bookings | Soft delete + cancel confirmed bookings (DEC-014) |
| Add seats | `capacity` and `seatsAvailable` incremented together |
| Available > capacity | DB CHECK constraint |
| Booking a started event | Rejected inside the same conditional update |

ER diagram to be produced in Stage 5 from these decisions.

Status: **Phase C closed.**

## Phase D: Business rules and workflows (2026-12-11)

Questions asked: cancellation cutoff, per-booking cap, admin date rules, event visibility. Minor validation rules were presented for challenge.
Answer: the owner accepted all recommendations and proposals. See DEC-018 to DEC-022.

**Booking flow:** validate → transaction → conditional decrement → 0 rows diagnosed as 404, 409 (started) or 409 (insufficient seats) → insert booking with frozen total → commit → 201.
**Cancellation flow:** validate → load booking (404 / 403 for not owner) → transaction → conditional status update (CONFIRMED and not started) → 0 rows diagnosed as 409 (already cancelled) or 409 (started) → restore seats → commit → 200.

Full workflows for all eleven flows will be written in Stage 5.

Status: **Phase D closed.**

## Phase E: API design (2026-12-11)

Questions asked: error format, pagination, register auto-login, extra endpoints. Minor conventions were presented for challenge.
Answer: the owner accepted all recommendations and proposals. See DEC-023 to DEC-027.

**Endpoints:** the 11 required endpoints exactly as in the PDF, plus `GET /api/health`. `DELETE /api/events/:id` returns 204 (soft delete); `GET /api/events` accepts admin-only `includePast=true`.

Status: **Phase E closed.**

## Phase F: Security and authentication (2026-12-11)

Questions asked: password hashing, role source of truth, rate limiting, admin seed credentials. Security baseline presented for challenge.
Answer: the owner accepted all recommendations and proposals. See DEC-028 to DEC-032.

Status: **Phase F closed.**

## Process change: parallel documentation (2026-12-11)

The owner asked for faster progress using multiple agents in parallel. Approach agreed:
1. The documents for Phases A–F were generated in parallel as soon as their decisions were approved. Five agents worked from one shared conventions brief and [REQUIREMENTS-REGISTER.md](./REQUIREMENTS-REGISTER.md).
2. All remaining questions (Phases G–L) were asked in one batch.
3. Frontend, architecture and delivery documents were generated in a second wave. Acceptance criteria, test matrix and implementation plan followed in a third wave, then a consistency audit.

## Phases G–L (2026-12-11)

Questions asked in one batch: visual direction, theme, references, screens, motion, frontend structure, dialogs, forms, routing, TDD commits, test DB, coverage and report, E2E, layering, logging, tooling, git, co-author trailer, prompts, local setup, deployment, submission.
Answer: the owner accepted all recommendations. See DEC-033 to DEC-054 (DEC-053, deployment, is deferred).

Status: **Discovery complete.**

## Stages 5–7: Generation and audit (2026-12-11)

- 29 documents generated by parallel agents in three waves. A usage-limit interruption stopped seven agents, which were then resumed from where they stopped.
- Open points raised by agents were resolved as accepted proposals DEC-055 to DEC-064.
- A cross-document audit was run; results are in [DOCUMENTATION-AUDIT.md](./DOCUMENTATION-AUDIT.md).
- Owner answered OQ-01, OQ-02, OQ-04 and OQ-05 (DEC-065 to DEC-068). OQ-03 (install approval) remains until implementation starts.

Status: **Documentation complete. Implementation not started; it waits for the owner to initiate it.**
