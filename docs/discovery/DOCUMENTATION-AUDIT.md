# Documentation Audit

**Date:** 2026-12-11
**Scope:** every Markdown file under `docs/` except `06-delivery/IMPLEMENTATION-PLAN.md` (being written by another agent, not edited) and `discovery/` (only `OPEN-QUESTIONS.md` edited; this file added). Sources of truth: the assessment PDF, [REQUIREMENTS-REGISTER.md](./REQUIREMENTS-REGISTER.md) and [DECISION-LOG.md](./DECISION-LOG.md) (DEC-001 to DEC-063; a later decision overrides an earlier one).

This audit changed documentation only. No code was written, nothing was installed and no tests were run, so no results are claimed.

## 1. Checks

| # | Check | Result | Fixes (files) |
|---|---|---|---|
| 1 | DEC-063 applied (12 items) | Fixed | API-SPECIFICATION, BUSINESS-RULES, INVENTORY-AND-CONCURRENCY, AUTHENTICATION-AND-SECURITY, DATABASE-DESIGN, SYSTEM-ARCHITECTURE, PRODUCT-REQUIREMENTS, ACCEPTANCE-CRITERIA, TEST-CASE-MATRIX, TESTING-STRATEGY, QUALITY-CHECKLIST, SCREEN-SPECIFICATIONS, FRONTEND-ARCHITECTURE, RESPONSIVE-AND-ACCESSIBILITY, ANIMATION-AND-INTERACTION-GUIDELINES, DESIGN-SYSTEM, DEPLOYMENT-GUIDE. Open points that DEC-063 settles are marked "Resolved by DEC-063". |
| 2 | New behaviour has ACs and TCs | Fixed | 8 ACs added (AC-AUTH-16, AC-BOOK-13, AC-MYB-08, AC-CAN-12, AC-ADM-15, AC-SRCH-12, AC-UI-16, AC-NFR-13) and 8 TCs added (TC-API-AUTH-25, TC-API-BOOK-16, TC-API-MYB-06, TC-API-CAN-12, TC-API-ADM-09, TC-API-SRCH-14, TC-UNIT-UI-10, TC-UI-NFR-02). Totals: 127 ACs, 201 TCs. PERF-01..06 mapped to AC-NFR-06 / AC-NFR-01 (QUALITY-CHECKLIST). |
| 3 | DB ↔ API ↔ frontend field names and types | Pass, with fixes | `tickets` range (1–100,000), My Bookings `orderBy [createdAt desc, id desc]` and empty search params now match across DATABASE-DESIGN, API-SPECIFICATION, BUSINESS-RULES and PRODUCT-REQUIREMENTS. No non-canonical field names found. |
| 4 | Status and error codes across API / BR / AC / TC | Pass | Only the canonical codes are used (`VALIDATION_ERROR`, `NOT_FOUND`, `EVENT_STARTED`, `INSUFFICIENT_SEATS`, `EVENT_CODE_TAKEN`, `ALREADY_CANCELLED`, `EMAIL_TAKEN`, `RATE_LIMITED`, `INTERNAL_ERROR`, plus 401/403 codes). |
| 5 | Check orders (DEC-059, DEC-063) | Fixed | Add-seats order (401 → 403 → 400 schema → 404 → 409 `EVENT_STARTED` → 400 ceiling) added to SYSTEM-ARCHITECTURE route table and §7, AUTHENTICATION-AND-SECURITY, TESTING-STRATEGY, BUSINESS-RULES, ACCEPTANCE-CRITERIA. Cancel route chain now validates `params, body`. |
| 6 | Deletion semantics, capacity ceiling, BIGINT, DB clock, lock order | Pass, with fixes | Inventory invariant limited to non-deleted events (INVENTORY-AND-CONCURRENCY helper, DATABASE-DESIGN §7.3, AC-NFR-11, TESTING-STRATEGY). Ceiling enforced atomically everywhere. BIGINT, `SELECT now()` and event-before-booking lock order consistent with ADR-003/ADR-015. |
| 7 | Screens ↔ journeys ↔ components | Fixed | Copy contradictions fixed: cancel toast wording, skeleton count (6), add-seats error copy, My Bookings secondary text, low-seats text, DESIGN-SYSTEM copy examples aligned to SCREEN-SPECIFICATIONS. Customer journey Cancel condition now includes "not deleted" (PRODUCT-REQUIREMENTS). Explicit focus return documented in SCREEN-SPECIFICATIONS, FRONTEND-ARCHITECTURE (Dialog `returnFocusRef`), RESPONSIVE-AND-ACCESSIBILITY, ANIMATION guidelines, NFR-04. |
| 8 | Security ↔ middleware ↔ env var names | Pass, with fixes | Env names consistent everywhere (`DATABASE_URL`, `JWT_SECRET`, `FRONTEND_ORIGIN`, `PORT`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV`, `TRUST_PROXY`, `VITE_API_URL`); `TEST_DATABASE_URL` / `VITE_API_BASE_URL` appear only as "not used". `createApp({ rateLimit })` factory now in SYSTEM-ARCHITECTURE, TESTING-STRATEGY, AUTHENTICATION-AND-SECURITY, API-SPECIFICATION. `backend/.env.test.example` and its `.gitignore` exception in SYSTEM-ARCHITECTURE, AUTHENTICATION-AND-SECURITY, DEPLOYMENT-GUIDE, TESTING-STRATEGY. |
| 9 | Traceability (TEST-CASE-MATRIX §12) | Pass, with fixes | Every REQ-01..29, BR-01..28 (incl. BR-01..05 from the PDF) and DEL-01..07 has a row; every AC/TC ID referenced outside the plan exists; every AC is referenced by at least one TC or manual check. Phase labels aligned (add-seats P2, "P8 E2E and polish"). |
| 10 | Scope control | Pass | Payments, refunds, QR, emails, waitlists, analytics, seat maps, uploads, password reset and social login appear only in PRODUCT-REQUIREMENTS §2.5 (out of scope). |
| 11 | PDF compliance | Pass | Endpoints and `tickets`/`seats` body fields as in the PDF; booking record fields; README section titled exactly "My AI Usage"; `prompts/` raw transcripts; trailer `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>` after two blank lines; `git bundle create <your-full-name>.bundle --all` and `git bundle verify` (SUBMISSION-CHECKLIST §7). |
| 12 | No invented results | Pass | No coverage figures, pass counts, deployed URLs or screenshots claimed; "90% line" appears only as a target (DEC-044). |
| 13 | Links | Fixed | Broken anchor in QUALITY-CHECKLIST to DEPLOYMENT-GUIDE §9 fixed. `TESTING-STRATEGY` → `../TEST-REPORT.md` points at a file generated during implementation (DEC-062); left as is. |

## 2. Remaining issues

| Item | Status |
|---|---|
| IMPLEMENTATION-PLAN.md uses wildcard IDs (`AC-ADM-*`, `TC-UNIT-ADM-*`), maps event create/edit tasks to `AC-ADM-*` (they are `AC-EVT-*`), and predates the DEC-063 ACs/TCs. | Not edited (out of scope for this audit). Raised as OQ-06 in [OPEN-QUESTIONS.md](./OPEN-QUESTIONS.md). |
| Booking-success focus fallback when the Book button becomes disabled: focus moves to the card heading (same pattern as cancel). | Judgement call within DEC-063 item 9; recorded in RESPONSIVE-AND-ACCESSIBILITY. |
| Prisma P2002 `meta.target` shape (SYSTEM-ARCHITECTURE open point 5). | Implementation-time verification by tests, not a decision. |
| OQ-01, OQ-02, OQ-04, OQ-05 | Answered by the owner after the audit: DEC-065 to DEC-068. OQ-03 (install approval) remains until implementation starts. |

## 3. Requirements coverage summary

| Set | Total | Covered by AC | Covered by TC | Covered by checklist / code review only |
|---|---|---|---|---|
| REQ (REQ-01..29) | 29 | 22 | 22 | 7 (REQ-01, REQ-24..29: stack choice and process/delivery items, verified in QUALITY-CHECKLIST and SUBMISSION-CHECKLIST) |
| BR (BR-01..28; PDF rules BR-01..05) | 28 | 28 | 28 | 0 |
| DEL (DEL-01..07) | 7 | 0 | 0 | 7 (SUBMISSION-CHECKLIST §1–§8) |

Totals: 127 acceptance criteria, 201 test cases. Three ACs are verified only by manual checks (AC-NFR-06 performance, AC-NFR-12, AC-UI-15), as listed in TEST-CASE-MATRIX §11.2.
