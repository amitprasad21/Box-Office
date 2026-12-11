# Event Ticket Booking System: Documentation

Implementation-ready documentation for the Incubyte TDD kata "Event Ticket Booking System". The source of truth is the assessment PDF in the repository root. Every requirement is traced from the PDF through decisions, specifications, acceptance criteria and test cases to implementation tasks.

> Status: documentation complete, implementation not started. Nothing here reports test results, coverage, screenshots or deployment URLs; those are produced during implementation.

## How to read this

| If you want to… | Start with |
|---|---|
| Understand what we are building and why | [PRODUCT-REQUIREMENTS.md](01-product/PRODUCT-REQUIREMENTS.md) |
| See every requirement extracted from the PDF | [REQUIREMENTS-REGISTER.md](discovery/REQUIREMENTS-REGISTER.md) |
| See every decision and its rationale | [DECISION-LOG.md](discovery/DECISION-LOG.md), [ARCHITECTURE-DECISION-RECORDS.md](02-architecture/ARCHITECTURE-DECISION-RECORDS.md) |
| Implement the backend | [API-SPECIFICATION.md](03-backend/API-SPECIFICATION.md), [BUSINESS-RULES.md](03-backend/BUSINESS-RULES.md), [INVENTORY-AND-CONCURRENCY.md](03-backend/INVENTORY-AND-CONCURRENCY.md), [DATABASE-DESIGN.md](02-architecture/DATABASE-DESIGN.md) |
| Implement the frontend | [SCREEN-SPECIFICATIONS.md](04-frontend/SCREEN-SPECIFICATIONS.md), [DESIGN-SYSTEM.md](04-frontend/DESIGN-SYSTEM.md), [FRONTEND-ARCHITECTURE.md](04-frontend/FRONTEND-ARCHITECTURE.md) |
| Write tests first | [TESTING-STRATEGY.md](05-quality/TESTING-STRATEGY.md), [TEST-CASE-MATRIX.md](05-quality/TEST-CASE-MATRIX.md) |
| Know what to build next | [IMPLEMENTATION-PLAN.md](06-delivery/IMPLEMENTATION-PLAN.md) |
| Submit | [SUBMISSION-CHECKLIST.md](06-delivery/SUBMISSION-CHECKLIST.md) |

## Document map

### 01 · Product
- [PRODUCT-REQUIREMENTS.md](01-product/PRODUCT-REQUIREMENTS.md): overview, scope, personas, journeys, functional (FR) and non-functional (NFR) requirements.
- [ACCEPTANCE-CRITERIA.md](01-product/ACCEPTANCE-CRITERIA.md): Given/When/Then criteria (AC-*).

### 02 · Architecture
- [SYSTEM-ARCHITECTURE.md](02-architecture/SYSTEM-ARCHITECTURE.md): context, stack, backend layers, middleware, data flows.
- [ARCHITECTURE-DECISION-RECORDS.md](02-architecture/ARCHITECTURE-DECISION-RECORDS.md): ADR-001 onward.
- [DATABASE-DESIGN.md](02-architecture/DATABASE-DESIGN.md): ER diagram, schema, constraints, indexes, migrations, seed.

### 03 · Backend
- [API-SPECIFICATION.md](03-backend/API-SPECIFICATION.md): every endpoint and the error conventions.
- [BUSINESS-RULES.md](03-backend/BUSINESS-RULES.md): rule catalogue (BR-*) and the eleven workflows.
- [INVENTORY-AND-CONCURRENCY.md](03-backend/INVENTORY-AND-CONCURRENCY.md): booking, cancellation and deletion transactions.
- [AUTHENTICATION-AND-SECURITY.md](03-backend/AUTHENTICATION-AND-SECURITY.md): auth design and security requirements (SEC-*).

### 04 · Frontend
- [DESIGN-SYSTEM.md](04-frontend/DESIGN-SYSTEM.md): "Box Office Editorial" tokens and components.
- [SCREEN-SPECIFICATIONS.md](04-frontend/SCREEN-SPECIFICATIONS.md): each screen, its states and copy.
- [FRONTEND-ARCHITECTURE.md](04-frontend/FRONTEND-ARCHITECTURE.md): routing, auth state, data fetching, component inventory.
- [RESPONSIVE-AND-ACCESSIBILITY.md](04-frontend/RESPONSIVE-AND-ACCESSIBILITY.md): breakpoints and WCAG 2.2 AA checklist.
- [ANIMATION-AND-INTERACTION-GUIDELINES.md](04-frontend/ANIMATION-AND-INTERACTION-GUIDELINES.md): motion inventory and feedback patterns.

### 05 · Quality
- [TESTING-STRATEGY.md](05-quality/TESTING-STRATEGY.md): pyramid, tools, TDD procedure, concurrency and E2E testing.
- [TEST-CASE-MATRIX.md](05-quality/TEST-CASE-MATRIX.md): test cases (TC-*) and the requirements traceability matrix.
- [QUALITY-CHECKLIST.md](05-quality/QUALITY-CHECKLIST.md): Definition of Done, review, performance and accessibility checks.

### 06 · Delivery
- [IMPLEMENTATION-PLAN.md](06-delivery/IMPLEMENTATION-PLAN.md): phases P0–P9, tasks (T-*), dependencies.
- [DEVELOPMENT-WORKFLOW.md](06-delivery/DEVELOPMENT-WORKFLOW.md): Red-Green-Refactor in git, commit format, AI usage plan, prompts/ procedure.
- [DEPLOYMENT-GUIDE.md](06-delivery/DEPLOYMENT-GUIDE.md): local setup, tests, build, optional deployment.
- [SUBMISSION-CHECKLIST.md](06-delivery/SUBMISSION-CHECKLIST.md): deliverables verification.

### Discovery
- [DISCOVERY-LOG.md](discovery/DISCOVERY-LOG.md): the conversation record, phase by phase.
- [DECISION-LOG.md](discovery/DECISION-LOG.md): DEC-001 onward.
- [REQUIREMENTS-REGISTER.md](discovery/REQUIREMENTS-REGISTER.md): REQ, BR and DEL IDs from the PDF.
- [OPEN-QUESTIONS.md](discovery/OPEN-QUESTIONS.md): items still waiting on the owner.
- [ASSUMPTIONS-REGISTER.md](discovery/ASSUMPTIONS-REGISTER.md)
- [SKILL-APPLICABILITY-MATRIX.md](discovery/SKILL-APPLICABILITY-MATRIX.md)
- [DOCUMENTATION-AUDIT.md](discovery/DOCUMENTATION-AUDIT.md): cross-document consistency audit and coverage summary.

## ID conventions

| Prefix | Meaning | Defined in |
|---|---|---|
| REQ, BR-01..05, DEL | Requirements from the PDF | REQUIREMENTS-REGISTER |
| BR-06+ | Derived business rules | BUSINESS-RULES |
| DEC | Decisions | DECISION-LOG |
| ADR | Architecture decision records | ARCHITECTURE-DECISION-RECORDS |
| FR, NFR | Functional and non-functional requirements | PRODUCT-REQUIREMENTS |
| SEC | Security requirements | AUTHENTICATION-AND-SECURITY |
| AC-<AREA>-nn | Acceptance criteria | ACCEPTANCE-CRITERIA |
| TC-<LAYER>-<AREA>-nn | Test cases | TEST-CASE-MATRIX |
| T-P<n>.<m> | Implementation tasks | IMPLEMENTATION-PLAN |
| OQ, ASM | Open questions, assumptions | discovery/ |
