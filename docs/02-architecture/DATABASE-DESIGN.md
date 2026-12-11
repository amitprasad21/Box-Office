# Database Design

Data model, constraints, indexes, migrations and seeding for the Event Ticket Booking System.

| | |
|---|---|
| Database | PostgreSQL 16 (Docker Compose), with a separate test database ([DEC-008](../discovery/DECISION-LOG.md)) |
| Access | Prisma Client. Services use the Prisma client directly; there is no repository layer ([DEC-046](../discovery/DECISION-LOG.md)). |
| Source of truth | [Assessment PDF](../../Event%20Ticket%20Booking%20System%20Incubyte%20Assessment.pdf), [REQUIREMENTS-REGISTER.md](../discovery/REQUIREMENTS-REGISTER.md), [DECISION-LOG.md](../discovery/DECISION-LOG.md) |
| Related | [SYSTEM-ARCHITECTURE.md](./SYSTEM-ARCHITECTURE.md), [ARCHITECTURE-DECISION-RECORDS.md](./ARCHITECTURE-DECISION-RECORDS.md), [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md), [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md), [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md), [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md) |

This document replaces the separately proposed `ER-DIAGRAM.md` and `DATABASE-MIGRATIONS.md`.

---

## 1. Purpose and scope

This document defines the **persistent data model** and the **database rules** that protect it:

- the three tables, every column, its type, nullability, default and the requirement or decision it comes from;
- the constraints the database enforces on its own (unique, CHECK, foreign keys, enums), independent of application code;
- the indexes and the queries each one serves;
- the proposed `schema.prisma` and the hand-written SQL that Prisma cannot express;
- how the database participates in the nine data-integrity situations (transaction mechanics are in [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md));
- the migration workflow, the seed script contract and the test database strategy;
- the query pattern behind each endpoint.

Out of scope: HTTP request and response shapes ([API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md)), validation messages and business workflow narration ([BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md)), JWT and password handling ([AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md)).

### 1.1 Entity overview

| Entity | Table | Why it exists | Source |
|---|---|---|---|
| `User` | `users` | Register and log in; owner of bookings; carries the role that gates admin endpoints. | REQ-03, REQ-04, REQ-05, BR-05, DEC-002, DEC-029 |
| `Event` | `events` | Everything the PDF requires per event (id, code, name, venue, category, date/time, price, seats available) plus `capacity` and two optional presentation fields. | REQ-15, BR-01, DEC-004, DEC-012 |
| `Booking` | `bookings` | The booking record required by BR-04: user, event, tickets, total price at booking time, booking date/time, status. | REQ-11, REQ-13, REQ-14, BR-04, BR-05 |

### 1.2 Why exactly three entities

Discovery concluded "User, Event, Booking (no others justified)" ([DISCOVERY-LOG.md](../discovery/DISCOVERY-LOG.md), Phase C). Each candidate that was considered and rejected:

| Candidate | Why it is not a table |
|---|---|
| `Category` table | Categories are a fixed list ([DEC-016](../discovery/DECISION-LOG.md)); a Postgres enum gives validation and filters without a join. Adding a category is a migration, which is accepted. |
| `Venue` table | The PDF treats venue as a field of the event; search is partial text on the venue name (REQ-08). No venue attributes exist to normalise. |
| `Seat` / `Ticket` rows | No seat maps or e-tickets (out of scope, Phase A). Inventory is a counter (`seatsAvailable`) changed by atomic conditional updates; one row per ticket would add nothing. |
| `Payment` / `Refund` | Payments and refunds are explicitly out of scope (Phase A). |
| `Role` / permissions table | Two roles only, read from the user row on every request ([DEC-029](../discovery/DECISION-LOG.md)); an enum is sufficient. |
| `RefreshToken` / sessions | Stateless 24h JWT with no refresh token ([DEC-009](../discovery/DECISION-LOG.md)). |
| Audit / booking history table | Booking status, `createdAt` and `cancelledAt` are the history the PDF asks for (BR-04, BR-05). |

---

## 2. Entity-relationship diagram

```mermaid
erDiagram
    USER ||--o{ BOOKING : "makes"
    EVENT ||--o{ BOOKING : "is booked by"

    USER {
        uuid        id            PK "default gen uuid"
        varchar100  name             "1-100 chars"
        varchar254  email         UK "stored lowercase, max 254"
        text        passwordHash     "bcrypt hash, never returned"
        Role        role             "USER or ADMIN, default USER"
        timestamptz createdAt        "default now()"
        timestamptz updatedAt        "set by Prisma on update"
    }

    EVENT {
        uuid        id               PK "default gen uuid"
        varchar20   code             UK "trimmed, uppercased, A-Z 0-9 hyphen, 3-20"
        varchar120  name                "1-120 chars"
        varchar120  venue               "1-120 chars"
        Category    category            "CONCERT CONFERENCE SPORTS THEATRE COMEDY OTHER"
        varchar2000 description         "nullable"
        varchar2048 imageUrl            "nullable, http or https URL"
        timestamptz startsAt            "UTC, indexed"
        integer     ticketPriceCents    "paise, CHECK >= 0"
        integer     capacity            "1-100000, never above 100000"
        integer     seatsAvailable      "CHECK 0 <= seatsAvailable <= capacity"
        timestamptz deletedAt           "nullable, soft delete"
        timestamptz createdAt           "default now()"
        timestamptz updatedAt           "set by Prisma on update"
    }

    BOOKING {
        uuid          id              PK "default gen uuid"
        uuid          userId          FK "users.id, ON DELETE RESTRICT, indexed with createdAt"
        uuid          eventId         FK "events.id, ON DELETE RESTRICT, indexed"
        integer       tickets            "CHECK >= 1"
        integer       unitPriceCents     "event price at booking time, frozen"
        bigint        totalPriceCents    "unitPriceCents x tickets, frozen, JSON number"
        BookingStatus status             "CONFIRMED or CANCELLED"
        timestamptz   createdAt          "booking date and time"
        timestamptz   cancelledAt        "nullable"
    }
```

Cardinalities:

- A `User` has zero or many `Booking`s; every `Booking` belongs to exactly one `User`.
- An `Event` has zero or many `Booking`s; every `Booking` belongs to exactly one `Event`.
- A user may hold **several bookings for the same event** ([DEC-017](../discovery/DECISION-LOG.md)), so there is no unique constraint on `(userId, eventId)`.

---

## 3. Tables

Conventions for all tables:

- Prisma model names are singular PascalCase and mapped with `@@map` to plural lowercase tables (`users`, `events`, `bookings`). Column names are the Prisma field names (camelCase), so in raw SQL they must be double-quoted (`"seatsAvailable"`).
- Primary keys are UUIDs generated by Prisma (`@default(uuid())`) and stored as Postgres `uuid` ([DEC-017](../discovery/DECISION-LOG.md)). Malformed UUIDs in a path are rejected by Zod with 400 before any query runs ([DEC-027](../discovery/DECISION-LOG.md)).
- All timestamps are `timestamptz(3)` holding UTC ([DEC-017](../discovery/DECISION-LOG.md)).
- Length limits from the brief are mirrored as `varchar(n)` where a maximum exists. Zod remains the first line of validation (400 with field details); the column length is a backstop. Strings are trimmed by Zod before length checks ([DEC-058](../discovery/DECISION-LOG.md)).
- "Now" is always the database clock: each service transaction reads it once with a parameterless `tx.$queryRaw\`SELECT now()\`` and passes that value into every Prisma filter and `cancelledAt`/`deletedAt` write in the transaction ([DEC-056](../discovery/DECISION-LOG.md)). In Postgres `now()` is constant within a transaction.

### 3.1 `users` (model `User`)

| Column | Postgres type | Prisma type | Null | Default | Constraint | Rationale | Source |
|---|---|---|---|---|---|---|---|
| `id` | `uuid` | `String @db.Uuid` | No | `uuid()` (Prisma) | PK | Non-guessable id; used as JWT `sub`. | DEC-017, DEC-032 |
| `name` | `varchar(100)` | `String @db.VarChar(100)` | No | none | length 1–100 (Zod) | Display name shown in the UI. | REQ-03, DEC-022 |
| `email` | `varchar(254)` | `String @db.VarChar(254)` | No | none | UNIQUE `users_email_key`; max 254 chars (Zod) | Login identifier. Trimmed and normalised to lowercase before insert and lookup, so the plain unique index is effectively case-insensitive. Duplicate → 409 `EMAIL_TAKEN`. | REQ-03, DEC-017, DEC-022, DEC-058 |
| `passwordHash` | `text` | `String` | No | none | none | bcryptjs hash, cost 12 (4 in tests, DEC-060). Never selected into API responses. | DEC-028, DEC-032 |
| `role` | `"Role"` enum | `Role` | No | `USER` | enum `USER`, `ADMIN` | Register always creates `USER`; only the seed creates `ADMIN`. Read from the DB on every request. | DEC-002, DEC-029, DEC-031 |
| `createdAt` | `timestamptz(3)` | `DateTime @db.Timestamptz(3)` | No | `now()` | none | Audit. | DEC-017 |
| `updatedAt` | `timestamptz(3)` | `DateTime @db.Timestamptz(3) @updatedAt` | No | set by Prisma | none | Audit (e.g. when the seed resets the admin password). | DEC-017 |

### 3.2 `events` (model `Event`)

| Column | Postgres type | Prisma type | Null | Default | Constraint | Rationale | Source |
|---|---|---|---|---|---|---|---|
| `id` | `uuid` | `String @db.Uuid` | No | `uuid()` (Prisma) | PK | The PDF's "unique ID". | REQ-15, DEC-017 |
| `code` | `varchar(20)` | `String @db.VarChar(20)` | No | none | UNIQUE `events_code_key` | Human event code. Trimmed and uppercased by the service, then must match `^[A-Z0-9-]{3,20}$` (Zod). Duplicate on create or update → 409 `EVENT_CODE_TAKEN`. Uniqueness includes soft-deleted events: their codes stay reserved. | REQ-15, BR-01, DEC-017, DEC-057 |
| `name` | `varchar(120)` | `String @db.VarChar(120)` | No | none | length 1–120 (Zod) | Searchable by partial, case-insensitive match. | REQ-08, REQ-15 |
| `venue` | `varchar(120)` | `String @db.VarChar(120)` | No | none | length 1–120 (Zod) | Searchable by partial, case-insensitive match. | REQ-08, REQ-15 |
| `category` | `"Category"` enum | `Category` | No | none | enum `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `COMEDY`, `OTHER` | Fixed list for filters and badges. | REQ-15, DEC-016 |
| `description` | `varchar(2000)` | `String? @db.VarChar(2000)` | Yes | `NULL` | ≤ 2000 chars (Zod) | Optional copy for the booking dialog. | DEC-004 |
| `imageUrl` | `varchar(2048)` | `String? @db.VarChar(2048)` | Yes | `NULL` | http/https URL ≤ 2048 (Zod) | Optional image; category placeholder when absent. URL only, no uploads. | DEC-004 |
| `startsAt` | `timestamptz(3)` | `DateTime @db.Timestamptz(3)` | No | none | index `events_startsAt_idx` | The PDF's "date and time". Must be in the future on create and when changed on update. Compared against "now" for list, search, book, cancel, update and add-seats. | REQ-15, BR-03, DEC-017, DEC-020 |
| `ticketPriceCents` | `integer` | `Int` | No | none | CHECK `>= 0`; 0..10,000,000 (Zod) | Price in paise (INR). `0` allows free events. | REQ-15, DEC-015 |
| `capacity` | `integer` | `Int` | No | none | 1..100,000 at create (Zod); never above 100,000 in total (add-seats guard, over → 400 `VALIDATION_ERROR`); upper bound of the seats CHECK | Total seats ever offered. Set on create, increased only by add-seats. Never accepted by PUT. | DEC-012, DEC-013, DEC-055 |
| `seatsAvailable` | `integer` | `Int` | No | none (service sets `= capacity` on create) | CHECK `0 <= seatsAvailable <= capacity` | The PDF's "seats available". Changed only by atomic statements: book (decrement), cancel (increment), add-seats (increment with capacity). | REQ-11, REQ-12, BR-02, DEC-012, DEC-013 |
| `deletedAt` | `timestamptz(3)` | `DateTime? @db.Timestamptz(3)` | Yes | `NULL` | none | Soft delete marker. Non-null rows are invisible to list, search, book, update, add-seats and delete (404). | REQ-10, DEC-014 |
| `createdAt` | `timestamptz(3)` | `DateTime @db.Timestamptz(3)` | No | `now()` | none | Returned in the event shape. | DEC-017 |
| `updatedAt` | `timestamptz(3)` | `DateTime @db.Timestamptz(3) @updatedAt` | No | set by Prisma | none | Returned in the event shape. | DEC-017 |

### 3.3 `bookings` (model `Booking`)

| Column | Postgres type | Prisma type | Null | Default | Constraint | Rationale | Source |
|---|---|---|---|---|---|---|---|
| `id` | `uuid` | `String @db.Uuid` | No | `uuid()` (Prisma) | PK | Used in `/api/bookings/:id/cancel`. | REQ-14, DEC-017 |
| `userId` | `uuid` | `String @db.Uuid` | No | none | FK → `users.id` `ON DELETE RESTRICT`; composite index `(userId, createdAt)` | The booking's owner; only this user may cancel. | BR-04, BR-05, DEC-032 |
| `eventId` | `uuid` | `String @db.Uuid` | No | none | FK → `events.id` `ON DELETE RESTRICT`; index | The booked event. | BR-04 |
| `tickets` | `integer` | `Int` | No | none | CHECK `>= 1`; 1..100,000 (Zod, DEC-063) | Number of tickets. No per-booking business cap beyond seats available; the Zod maximum equals the capacity ceiling and keeps out-of-range integers away from the column. | BR-02, DEC-019, DEC-063 |
| `unitPriceCents` | `integer` | `Int` | No | none | none (copied from a value already checked `>= 0`) | `Event.ticketPriceCents` read inside the booking transaction. Kept so the total is explainable after the event price changes. | BR-04, DEC-015 |
| `totalPriceCents` | `bigint` | `BigInt` | No | none | none | `unitPriceCents × tickets`, computed once by the service and never recalculated. `BIGINT` because the maximum (100,000 × 10,000,000 = 10¹²) overflows `integer`; the response mapper converts it with `Number()` and it is serialised as a JSON number (10¹² < 2⁵³). | BR-04, DEC-015, DEC-055 |
| `status` | `"BookingStatus"` enum | `BookingStatus` | No | `CONFIRMED` | enum `CONFIRMED`, `CANCELLED` | Changes only from `CONFIRMED` to `CANCELLED`, via a conditional update. | BR-04, BR-05 |
| `createdAt` | `timestamptz(3)` | `DateTime @db.Timestamptz(3)` | No | `now()` | none | The PDF's "date and time of booking"; sort key for My Bookings (newest first, then `id` descending as tie-break, DEC-063). | BR-04, DEC-021 |
| `cancelledAt` | `timestamptz(3)` | `DateTime? @db.Timestamptz(3)` | Yes | `NULL` | none | Set in the same statement that sets `CANCELLED` (user cancel, or delete of an upcoming event), to the transaction's DB time. | BR-05, DEC-014, DEC-017, DEC-056, DEC-057 |

`Booking` deliberately has no `updatedAt`: its only mutation is the cancellation, which `cancelledAt` records.

---

## 4. Constraints

### 4.1 Unique constraints

| Name | Table(columns) | Enforces | API outcome |
|---|---|---|---|
| `users_pkey`, `events_pkey`, `bookings_pkey` | `id` | Unique IDs (REQ-15) | n/a |
| `users_email_key` | `users(email)` | One account per email (stored lowercase) | Prisma `P2002` on `email` → 409 `EMAIL_TAKEN` |
| `events_code_key` | `events(code)` | BR-01 unique event code (stored uppercase), including soft-deleted events (DEC-057) | Prisma `P2002` on `code` → 409 `EVENT_CODE_TAKEN` |

Services rely on the unique index rather than a "check then insert" query: two concurrent creates with the same code cannot both succeed, and the loser receives `P2002`, which the service maps to the 409. A pre-check is optional for a nicer message but never the guarantee.

### 4.2 CHECK constraints

Prisma's schema language cannot declare CHECK constraints. They are added as hand-written SQL appended to the generated migration (see [section 6.2](#62-check-constraints-sql) and [section 9.2](#92-adding-sql-that-prisma-cannot-express)). Prisma Migrate ignores them when diffing, so later migrations do not drop them.

| Name | Table | Expression | Protects | Source |
|---|---|---|---|---|
| `events_seats_available_range_check` | `events` | `"seatsAvailable" >= 0 AND "seatsAvailable" <= "capacity"` | Overselling (negative seats) and restoring more seats than exist | DEC-012, BR-02, BR-05 |
| `events_ticket_price_non_negative_check` | `events` | `"ticketPriceCents" >= 0` | Negative prices | DEC-015 |
| `bookings_tickets_positive_check` | `bookings` | `"tickets" >= 1` | Zero or negative bookings | BR-02 |

The 100,000 total-capacity ceiling (DEC-055) is not a CHECK; it is enforced by Zod (create) and by the add-seats conditional update (section 10).

The CHECKs are a **backstop**. Every valid flow is already guarded by Zod (400) and by the conditional updates (409). If a CHECK ever fires, it means an application bug; the Prisma error is not mapped to a domain code and surfaces as 500 `INTERNAL_ERROR`, and the transaction rolls back so no partial change is stored.

### 4.3 Foreign keys

| Name | Column | References | On delete | On update |
|---|---|---|---|---|
| `bookings_userId_fkey` | `bookings.userId` | `users.id` | `RESTRICT` | `CASCADE` (Prisma default; ids never change) |
| `bookings_eventId_fkey` | `bookings.eventId` | `events.id` | `RESTRICT` | `CASCADE` (Prisma default; ids never change) |

Why `Restrict` and not `Cascade` or `SetNull`:

- BR-04 requires every booking record to be stored. A cascade would silently erase bookings if anyone hard-deleted an event or user; `SetNull` would leave bookings without the user or event BR-04 requires.
- Events are never hard-deleted by the application: `DELETE /api/events/:id` is a soft delete ([DEC-014](../discovery/DECISION-LOG.md)). `RESTRICT` makes an accidental hard delete (a stray `prisma.event.delete`, a manual SQL statement) fail loudly instead of destroying history.
- The application has no user deletion endpoint. `RESTRICT` keeps that true at the database level for any user who has bookings.

### 4.4 Enums

| Postgres type | Values | Used by | Source |
|---|---|---|---|
| `"Role"` | `USER`, `ADMIN` | `users.role` | DEC-002, DEC-029 |
| `"Category"` | `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, `COMEDY`, `OTHER` | `events.category` | DEC-016 |
| `"BookingStatus"` | `CONFIRMED`, `CANCELLED` | `bookings.status` | BR-04 |

Enum values are uppercase in the DB and in JSON. Adding a value is an `ALTER TYPE ... ADD VALUE` produced by `prisma migrate dev`.

---

## 5. Indexes

| Index | Columns | Kind | Queries served |
|---|---|---|---|
| `events_code_key` | `events(code)` | Unique B-tree | BR-01 uniqueness on create and update. |
| `events_startsAt_idx` | `events("startsAt")` | B-tree | `GET /api/events`: `WHERE "startsAt" > now` + `ORDER BY "startsAt" ASC` + `LIMIT/OFFSET`. `GET /api/events/search`: the same upcoming filter plus `from`/`to` range. |
| `events_category_idx` | `events(category)` | B-tree | `GET /api/events/search?category=...`. |
| `users_email_key` | `users(email)` | Unique B-tree | Login lookup by email; register duplicate detection. |
| `bookings_userId_createdAt_idx` | `bookings("userId", "createdAt")` | B-tree | `GET /api/bookings/me`: `WHERE "userId" = :me ORDER BY "createdAt" DESC, id DESC` (DEC-062, DEC-063); the index supplies the `createdAt` order and the rare ties are sorted by `id`. Also makes the FK check on `users` cheap. |
| `bookings_eventId_idx` | `bookings("eventId")` | B-tree | (DEC-062) `DELETE /api/events/:id` of an upcoming event: `UPDATE bookings ... WHERE "eventId" = :id AND status = 'CONFIRMED'`. Also makes the FK `RESTRICT` check cheap. |
| primary keys | `id` on all tables | Unique B-tree | Auth middleware user lookup per request (DEC-029); book, update, add-seats, delete, cancel by id. |

Queries that intentionally use no dedicated index:

- `name` / `venue` partial case-insensitive search compiles to `ILIKE '%term%'`, which a B-tree cannot serve. At assessment scale (tens to hundreds of events) the filter runs over rows already narrowed by `startsAt`. No text-search index is used at this scale (DEC-062). `%` and `_` in the search term are matched literally: Prisma `contains` escapes them (DEC-058), and a test asserts it.
- `minPriceCents` / `maxPriceCents` filter on `ticketPriceCents` after the `startsAt` narrowing.

---

## 6. Proposed `schema.prisma`

This snippet is the proposed `backend/prisma/schema.prisma` content. It is documentation; the real file is written test-first during implementation ([IMPLEMENTATION-PLAN.md](../06-delivery/IMPLEMENTATION-PLAN.md)).

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  USER
  ADMIN
}

enum Category {
  CONCERT
  CONFERENCE
  SPORTS
  THEATRE
  COMEDY
  OTHER
}

enum BookingStatus {
  CONFIRMED
  CANCELLED
}

model User {
  id           String    @id @default(uuid()) @db.Uuid
  name         String    @db.VarChar(100)
  email        String    @unique @db.VarChar(254) // trimmed + lowercased by the service
  passwordHash String
  role         Role      @default(USER)
  createdAt    DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt    DateTime  @updatedAt @db.Timestamptz(3)

  bookings     Booking[]

  @@map("users")
}

model Event {
  id               String    @id @default(uuid()) @db.Uuid
  code             String    @unique @db.VarChar(20)   // trimmed + uppercased by the service
  name             String    @db.VarChar(120)
  venue            String    @db.VarChar(120)
  category         Category
  description      String?   @db.VarChar(2000)
  imageUrl         String?   @db.VarChar(2048)
  startsAt         DateTime  @db.Timestamptz(3)
  ticketPriceCents Int                                  // paise; CHECK >= 0 (migration SQL)
  capacity         Int                                  // 1..100,000; total never above 100,000 (DEC-055)
  seatsAvailable   Int                                  // CHECK 0 <= seatsAvailable <= capacity (migration SQL)
  deletedAt        DateTime? @db.Timestamptz(3)
  createdAt        DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt        DateTime  @updatedAt @db.Timestamptz(3)

  bookings         Booking[]

  @@index([startsAt])
  @@index([category])
  @@map("events")
}

model Booking {
  id              String        @id @default(uuid()) @db.Uuid
  userId          String        @db.Uuid
  eventId         String        @db.Uuid
  tickets         Int                                   // CHECK >= 1 (migration SQL)
  unitPriceCents  Int
  totalPriceCents BigInt                                // BIGINT; serialised as a JSON number (DEC-055)
  status          BookingStatus @default(CONFIRMED)
  createdAt       DateTime      @default(now()) @db.Timestamptz(3)
  cancelledAt     DateTime?     @db.Timestamptz(3)

  user            User          @relation(fields: [userId], references: [id], onDelete: Restrict)
  event           Event         @relation(fields: [eventId], references: [id], onDelete: Restrict)

  @@index([userId, createdAt])
  @@index([eventId])
  @@map("bookings")
}
```

### 6.1 Generated DDL (expected shape, for review)

The `init` migration generated by `prisma migrate dev --create-only --name init` will contain statements equivalent to:

```sql
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');
CREATE TYPE "Category" AS ENUM ('CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'COMEDY', 'OTHER');
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "users" (
  "id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'USER',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
-- events and bookings follow the same pattern (bookings."totalPriceCents" BIGINT NOT NULL);
-- indexes: users_email_key, events_code_key, events_startsAt_idx, events_category_idx,
--          bookings_userId_createdAt_idx, bookings_eventId_idx
-- FKs: bookings_userId_fkey, bookings_eventId_fkey ... ON DELETE RESTRICT ON UPDATE CASCADE
```

The exact generated text is whatever Prisma emits; it is reviewed, not hand-edited, apart from the appended CHECK block below.

### 6.2 CHECK constraints SQL

Appended by hand to the end of the `init` migration's `migration.sql` before it is first applied:

```sql
-- CHECK constraints (not expressible in schema.prisma). See docs/02-architecture/DATABASE-DESIGN.md section 4.2.
ALTER TABLE "events"
  ADD CONSTRAINT "events_seats_available_range_check"
  CHECK ("seatsAvailable" >= 0 AND "seatsAvailable" <= "capacity");

ALTER TABLE "events"
  ADD CONSTRAINT "events_ticket_price_non_negative_check"
  CHECK ("ticketPriceCents" >= 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_tickets_positive_check"
  CHECK ("tickets" >= 1);
```

A database integration test asserts each CHECK exists by attempting a violating write through Prisma and expecting a rejection (for example, `UPDATE events SET "seatsAvailable" = "capacity" + 1`). See [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

---

## 7. Design decisions

### 7.1 Money in integer paise ([DEC-015](../discovery/DECISION-LOG.md))

- All money columns are integers in paise: `ticketPriceCents` and `unitPriceCents` are `INTEGER`, `totalPriceCents` is `BIGINT` ([DEC-055](../discovery/DECISION-LOG.md)); ₹1,499.00 is stored as `149900`. Currency is always INR and is not stored.
- Integer arithmetic is exact, so `totalPriceCents = unitPriceCents × tickets` never has rounding error, unlike floats. Compared with `NUMERIC` + Prisma `Decimal`, integers serialize to plain JSON numbers and need no decimal library on either side. Prisma returns `BigInt` for `totalPriceCents`, which `JSON.stringify` cannot serialise, so the booking response mapper converts it with `Number()`; the largest possible value (10¹²) is exact in a JS number.
- The `Cents` suffix is kept from DEC-015 as the generic "minor unit" name even though the unit is paise.
- The frontend formats with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(cents / 100)`.
- Integer range: the largest total is 100,000 tickets × 10,000,000 paise = 10¹², above `integer` (2,147,483,647) but far inside `bigint` and below 2⁵³.

### 7.2 `timestamptz` in UTC ([DEC-017](../discovery/DECISION-LOG.md))

- `timestamptz` stores an absolute instant, so comparisons with "now" are correct regardless of the server's or the browser's time zone. The API accepts and returns ISO 8601 strings (`2027-02-14T13:30:00.000Z`); the browser displays local time.
- `timestamp` without time zone was rejected: Prisma's default `DateTime` mapping is `timestamp(3)`, which would make the stored value depend on the writer's offset. Every `DateTime` therefore carries `@db.Timestamptz(3)`.
- "Has the event started?" is `startsAt <= now`, where `now` is the database clock. Prisma `updateMany` filters cannot call SQL `now()`, so each transaction first runs the parameterless `tx.$queryRaw\`SELECT now()\`` and passes the returned instant into its filters ([DEC-056](../discovery/DECISION-LOG.md)). App-server clock skew therefore cannot move the cutoff.

### 7.3 `capacity` + `seatsAvailable` invariant ([DEC-012](../discovery/DECISION-LOG.md), [DEC-013](../discovery/DECISION-LOG.md))

- Two columns: `capacity` (total offered) and `seatsAvailable` (still bookable). The UI can show "x of y left".
- The database enforces `0 <= seatsAvailable <= capacity` with a CHECK, so neither overselling nor over-restoring can be committed, even by a buggy code path.
- There are exactly four writers, each a single atomic statement:

| Operation | Statement effect | Guard in `WHERE` |
|---|---|---|
| Create event | `seatsAvailable = capacity` | n/a (insert) |
| Book | `seatsAvailable -= tickets` | `deletedAt IS NULL AND startsAt > now AND seatsAvailable >= tickets` |
| Cancel | `seatsAvailable += booking.tickets` | runs only after the booking row was moved `CONFIRMED → CANCELLED` in the same transaction |
| Add seats | `capacity += seats, seatsAvailable += seats` | `deletedAt IS NULL AND startsAt > now AND capacity <= 100000 - seats` (DEC-055) |

- `PUT /api/events/:id` never touches either column; the strict Zod schema rejects them with 400 (DEC-013).
- Application-level invariant (not DB-enforced, verified by tests): for a non-deleted event, `capacity - seatsAvailable = SUM(tickets) of its CONFIRMED bookings`. It applies to non-deleted events only ([DEC-063](../discovery/DECISION-LOG.md)): a deleted event's seats are frozen at deletion and are not asserted.
- Lock ordering ([DEC-056](../discovery/DECISION-LOG.md)): every transaction locks the event row before any booking row. Book and add-seats touch the event first by nature; delete updates the event before its bookings; cancellation starts with a no-op `UPDATE events SET "seatsAvailable" = "seatsAvailable" WHERE id = :eventId` to take the event row lock before it updates the booking. With one global order, cancel and delete cannot deadlock.

### 7.4 Soft delete ([DEC-014](../discovery/DECISION-LOG.md))

- `DELETE /api/events/:id` sets `deletedAt = now`. If the event is **upcoming** (`startsAt > now`), the same transaction sets every `CONFIRMED` booking of that event to `CANCELLED` with `cancelledAt = now`; seats are not restored. If the event has **started**, its bookings are left unchanged as history ([DEC-057](../discovery/DECISION-LOG.md)).
- Booking history survives (BR-04), and statuses stay truthful: a booking for a deleted upcoming event shows as cancelled, a booking for a deleted started event keeps its status; both show the event summary's `isDeleted: true`.
- Cost: every event read used by list, search, book, update, add-seats and delete must include `deletedAt IS NULL` (section 10). The only read that deliberately includes deleted events is the event summary embedded in bookings.
- The event code stays reserved after deletion because `events_code_key` covers deleted rows; reuse → 409 `EVENT_CODE_TAKEN` ([DEC-057](../discovery/DECISION-LOG.md)). No partial unique index is needed.

### 7.5 Frozen `unitPriceCents` and `totalPriceCents` (BR-04)

- BR-04: total price is "ticket price at the time of booking multiplied by the number of tickets". Inside the booking transaction the service reads the event's current `ticketPriceCents`, stores it as `unitPriceCents`, and stores `totalPriceCents = unitPriceCents × tickets`.
- Neither column is ever updated. `PUT /api/events/:id` changing `ticketPriceCents` therefore has no effect on existing bookings, which an API test asserts.
- Storing both values (rather than total only) lets the UI show "2 × ₹1,499.00 = ₹2,998.00" after a price change without recomputing from the event.

### 7.6 Multiple bookings per event ([DEC-017](../discovery/DECISION-LOG.md))

- There is no unique `(userId, eventId)` constraint. Booking twice creates two rows, each independently cancellable, each with its own frozen price.
- This keeps booking a single insert (no upsert or merge of ticket counts) and lets a user cancel part of their purchase by cancelling one booking.

---

## 8. Data-integrity situations

The database mechanism for each situation agreed in Phase C. Transaction code, isolation behaviour and the concurrency tests are in [INVENTORY-AND-CONCURRENCY.md](../03-backend/INVENTORY-AND-CONCURRENCY.md). All transactions run at Postgres's default `READ COMMITTED` isolation via a Prisma interactive transaction (`prisma.$transaction(async (tx) => ...)`).

| # | Situation | DB mechanism | Outcome |
|---|---|---|---|
| 1 | Two users book the last seats at the same time | Conditional `UPDATE events SET "seatsAvailable" = "seatsAvailable" - n WHERE id = :id AND "deletedAt" IS NULL AND "startsAt" > now AND "seatsAvailable" >= n`. The first `UPDATE` takes the row lock; the second waits, then Postgres re-evaluates its `WHERE` against the committed row and matches 0 rows. CHECK `seatsAvailable >= 0` is the backstop. | One 201; the other 409 `INSUFFICIENT_SEATS`. Never oversold. |
| 2 | Failure after the inventory check (e.g. booking insert fails) | Decrement and `INSERT INTO bookings` run in one transaction; any thrown error rolls both back. | 500 `INTERNAL_ERROR`; `seatsAvailable` unchanged. |
| 3 | Same booking cancelled twice (sequentially) | No-op update on the event row (lock order, DEC-056), then conditional `UPDATE bookings SET status = 'CANCELLED', "cancelledAt" = now WHERE id = :id AND status = 'CONFIRMED' AND <event not started>`. Second call matches 0 rows, diagnosis finds `CANCELLED`. | 409 `ALREADY_CANCELLED`; seats restored only once. |
| 4 | Same booking cancelled concurrently | Same conditional update; the row lock serialises the two transactions and the loser's re-evaluated `WHERE` fails on `status = 'CONFIRMED'`. The seat increment only runs when the update matched 1 row. | One 200; the other 409 `ALREADY_CANCELLED`; seats restored exactly once. |
| 5 | Event price changed after booking | `unitPriceCents` and `totalPriceCents` are copied onto the booking row at insert and never updated. | Existing bookings keep their original prices. |
| 6 | Event deleted while it has bookings | Soft delete (`deletedAt`) plus, for an upcoming event only, `UPDATE bookings ... WHERE "eventId" = :id AND status = 'CONFIRMED'` in one transaction (event row first, DEC-056, DEC-057); FK `ON DELETE RESTRICT` blocks any hard delete. A concurrent booking either commits first (and is then cancelled by the delete's later statement, which sees committed rows) or waits on the event row lock and then fails `deletedAt IS NULL`. | 204; bookings of an upcoming event kept as `CANCELLED`, bookings of a started event unchanged; event returns 404 afterwards. |
| 7 | Admin adds seats (possibly during bookings) | Single `UPDATE events SET capacity = capacity + s, "seatsAvailable" = "seatsAvailable" + s WHERE id = :id AND "deletedAt" IS NULL AND "startsAt" > now AND capacity <= 100000 - s`. Relative increments under the row lock never lose a concurrent decrement. | 200 with new values; 404 deleted; 409 `EVENT_STARTED`; 400 `VALIDATION_ERROR` if capacity would exceed 100,000 (DEC-055). |
| 8 | `seatsAvailable` would exceed `capacity` | CHECK `"seatsAvailable" <= "capacity"`. PUT cannot set either column (DEC-013); cancel restores only tickets that were taken. | Commit refused; transaction rolled back (500 if ever reached). |
| 9 | Booking an event that has started | `"startsAt" > now` is part of the same conditional decrement as situation 1, so there is no window between "check" and "book". | 409 `EVENT_STARTED`; seats unchanged. |

When a conditional update matches 0 rows, the service re-reads the row inside the same transaction to choose the error (404 / 409 `EVENT_STARTED` / 409 `INSUFFICIENT_SEATS` for booking; 409 `ALREADY_CANCELLED` / 409 `EVENT_STARTED` for cancel; 404 / 409 `EVENT_STARTED` / 400 capacity ceiling for add-seats).

There is no deadlock situation: every transaction locks the event row before booking rows (DEC-056).

---

## 9. Migrations and seeding

### 9.1 Workflow

All commands run from `backend/`. The connection string always comes from `DATABASE_URL`: `backend/.env` for development, `backend/.env.test` (its own `DATABASE_URL` pointing at the test database) for tests. There is no `TEST_DATABASE_URL` ([DEC-060](../discovery/DECISION-LOG.md)).

| Context | Command | Effect |
|---|---|---|
| Local development, schema change | `npx prisma migrate dev --name <name>` | Generates a new migration from the `schema.prisma` diff, applies it to the dev DB, runs `prisma generate`. |
| Local development, migration needing hand-written SQL | `npx prisma migrate dev --create-only --name <name>`, edit `migration.sql`, then `npx prisma migrate dev` | Lets SQL such as CHECK constraints be appended before the migration is applied for the first time. |
| Local development, fresh start | `npx prisma migrate reset` | Drops the dev DB, re-applies all migrations, runs the seed. Destroys dev data. |
| Test database (before the test run) | `npx prisma migrate reset --force --skip-seed` (or `migrate deploy` against an existing test DB) run with `DATABASE_URL` loaded from `backend/.env.test` (the loading mechanism is fixed in [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md)) | Brings the test DB to the latest schema without demo data. Run from the Vitest global setup or an npm `pretest` script. |
| Production / deployed environment | `npx prisma migrate deploy` | Applies pending committed migrations only. Never generates migrations, never resets. |
| CI | `npx prisma migrate deploy` against the CI Postgres service, then tests | Same as production path, proving the committed migrations apply cleanly. |

### 9.2 Adding SQL that Prisma cannot express

1. Change `schema.prisma` if needed.
2. `npx prisma migrate dev --create-only --name <name>`.
3. Append the SQL (for example the CHECK block in section 6.2) to the new `prisma/migrations/<timestamp>_<name>/migration.sql`, with a comment pointing to this document.
4. `npx prisma migrate dev` to apply it.
5. Add or update the integration test that proves the constraint.

### 9.3 Naming convention

- Folder names are generated by Prisma as `<UTC timestamp>_<name>`; `<name>` is lowercase `snake_case`, imperative, describing the change: `init`, `add_event_image_url`, `add_category_festival`.
- One logical change per migration, committed together with the `schema.prisma` change and the test that needed it.
- Constraint and index names follow Prisma's defaults (`<table>_<column>_key`, `<table>_<column>_idx`, `<table>_<column>_fkey`); hand-written CHECKs use `<table>_<meaning>_check`.

### 9.4 Applied migrations are never edited

Once a migration has been applied anywhere outside one developer's machine (committed and pushed, applied to the test DB in CI, or deployed), its `migration.sql` is immutable. Prisma stores a checksum per migration and `migrate deploy` refuses to continue when a file has changed. A mistake is corrected by a new migration. Before first push, an unpushed migration may be regenerated with `migrate reset`.

### 9.5 Seed script contract

`backend/prisma/seed.ts`, registered as Prisma's seed command and run by `npx prisma db seed` (and automatically by `migrate reset` in development).

| Rule | Detail | Source |
|---|---|---|
| Admin credentials from env | Reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`. | DEC-031 |
| Fails if missing | If either variable is absent or empty, the script exits non-zero with a message naming the missing variable and writes nothing. It applies the same password rule as register (8–72 bytes UTF-8, DEC-058). | DEC-031, DEC-022 |
| Admin upsert | `upsert` keyed on the lowercased email: create with `role: ADMIN` and a bcryptjs hash; on re-run update `role` to `ADMIN` and `passwordHash` from the current `ADMIN_PASSWORD`. The password is never logged. | DEC-002, DEC-028, DEC-032 |
| Idempotent events | Each demo event is upserted by its `code`; the update branch is empty (`update: {}`), so re-running never resets seat counts or overwrites admin edits. | BR-01 |
| ~8 demo events | Spread across all six categories, with and without `imageUrl` and `description`, a range of prices including one free (`0`) event, start dates computed relative to the seed run time (days to weeks ahead). | REQ-18, REQ-19, DEC-004, DEC-016 |
| One sold-out event | Created as an upcoming event whose seats are taken by real `CONFIRMED` bookings owned by the seeded admin (admins may book, DEC-005), so the application invariant `capacity - seatsAvailable = confirmed tickets` holds. Demonstrates the disabled "Sold out" Book button. | REQ-20, DEC-005, DEC-012 |
| One past event | `startsAt` a few days before the seed run. Written directly through Prisma, which bypasses the API's "future only" rule (DEC-020) on purpose. Visible only to the admin via `includePast=true`; demonstrates the "Started" state. | REQ-20, DEC-021 |
| No real secrets | Demo data only; `.env.example` carries placeholders for `ADMIN_EMAIL` / `ADMIN_PASSWORD`. | DEC-031, DEC-032 |

Vitest API tests never use the seed; they create their own data through factories. Playwright E2E runs against the test database, which its global setup resets and seeds before the run ([DEC-060](../discovery/DECISION-LOG.md)).

### 9.6 Test database strategy

- **Separate database.** Docker Compose (Postgres only, DEC-052) provides a second database reached through the `DATABASE_URL` in `backend/.env.test`, which the test environment loads instead of `backend/.env` (DEC-060). Dev data is never touched by tests ([DEC-008](../discovery/DECISION-LOG.md), [DEC-011](../discovery/DECISION-LOG.md)).
- **Schema before tests.** The Vitest global setup applies migrations to the test DB once per run (section 9.1), so tests always run against the same SQL, CHECKs included, that production would use.
- **Clean state per test.** A `beforeEach` helper truncates all tables:

  ```sql
  TRUNCATE TABLE "bookings", "events", "users" RESTART IDENTITY CASCADE;
  ```

  It is issued with `prisma.$executeRaw` using a fixed literal (no user input, consistent with DEC-032).
- **No parallel files against one DB.** Backend integration test files run sequentially (Vitest `fileParallelism: false` for the backend project) because they share one database and truncate it. Concurrency tests fire parallel requests *within* a test, which is intended.
- **Fast hashing.** bcryptjs cost is 4 in the test env (DEC-028, DEC-060) so user factories stay fast.

Details of factories and test layout are in [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md).

---

## 10. Query patterns by endpoint

`now` below is the database time read once at the start of each transaction (T) with `tx.$queryRaw\`SELECT now()\`` (DEC-056); non-transactional reads (list, search) read it the same way before the query. **Every query that reads or writes an event as an event filters `deletedAt IS NULL`.** The single exception is the event summary embedded in a booking response, which must show deleted events (`isDeleted = deletedAt IS NOT NULL`).

| Endpoint | Prisma operations (inside a transaction where marked T) | Index used |
|---|---|---|
| `GET /api/health` | `$queryRaw\`SELECT 1\``; failure → 503 `{ "status": "unavailable" }` (DEC-058) | none |
| Auth middleware (every protected route) | `user.findUnique({ where: { id: sub } })`; missing → 401 | `users_pkey` |
| `POST /api/auth/register` | `user.create({ data: { name, email: lower(email), passwordHash, role: USER } })`; `P2002` → 409 `EMAIL_TAKEN` | `users_email_key` |
| `POST /api/auth/login` | `user.findUnique({ where: { email: lower(email) } })`; missing → compare against a dummy bcrypt hash, then 401 (DEC-060); bad password → 401 | `users_email_key` |
| `GET /api/events` | `event.findMany({ where: { deletedAt: null, startsAt: { gt: now } }, orderBy: { startsAt: 'asc' }, skip, take })` + `event.count` with the same `where`. Admin with `includePast=true` drops the `startsAt` condition only. | `events_startsAt_idx` |
| `GET /api/events/search` | `findMany` + `count` with `where: { deletedAt: null, startsAt: { gt: now, gte: from, lte: to }, name: { contains, mode: 'insensitive' }, venue: { contains, mode: 'insensitive' }, category, ticketPriceCents: { gte: min, lte: max } }`, absent filters omitted (empty or whitespace-only query values count as absent, DEC-063); `contains` matches `%` and `_` literally (DEC-058); same order and paging. | `events_startsAt_idx`, `events_category_idx` |
| `POST /api/events` | `event.create({ data: { ...fields, code: upper(trim(code)), seatsAvailable: capacity } })`; `P2002` (including a soft-deleted event's code, DEC-057) → 409 `EVENT_CODE_TAKEN` | `events_code_key` |
| `PUT /api/events/:id` | T: `now`; `event.updateMany({ where: { id, deletedAt: null, startsAt: { gt: now } }, data: details })` where `details` is a full replacement (omitted or `null` `description`/`imageUrl` written as `NULL`, DEC-058); count 0 → re-read: missing/deleted 404, started 409 `EVENT_STARTED`; new `startsAt <= now` → 400; `P2002` → 409 `EVENT_CODE_TAKEN` (order per DEC-059); then `findUnique` to return the event. | `events_pkey`, `events_code_key` |
| `DELETE /api/events/:id` | T: `now`; `event.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: now } })` (event row locked first); count 0 → 404; read `startsAt`; only if `startsAt > now`: `booking.updateMany({ where: { eventId: id, status: CONFIRMED }, data: { status: CANCELLED, cancelledAt: now } })`. Started event: bookings unchanged (DEC-057). | `events_pkey`, `bookings_eventId_idx` |
| `POST /api/events/:id/book` | T: `now`; `event.updateMany({ where: { id, deletedAt: null, startsAt: { gt: now }, seatsAvailable: { gte: tickets } }, data: { seatsAvailable: { decrement: tickets } } })`; count 0 → diagnose 404 / 409 `EVENT_STARTED` / 409 `INSUFFICIENT_SEATS`; read `ticketPriceCents`; `booking.create({ data: { userId, eventId, tickets, unitPriceCents, totalPriceCents: BigInt(unitPriceCents) * BigInt(tickets), status: CONFIRMED }, include: event summary })` | `events_pkey` |
| `POST /api/events/:id/add-seats` | T: `now`; `event.updateMany({ where: { id, deletedAt: null, startsAt: { gt: now }, capacity: { lte: 100000 - seats } }, data: { capacity: { increment: seats }, seatsAvailable: { increment: seats } } })`; count 0 → re-read: 404, 409 `EVENT_STARTED`, or 400 `VALIDATION_ERROR` (capacity would exceed 100,000, DEC-055); `findUnique` to return the event. | `events_pkey` |
| `GET /api/bookings/me` | `booking.findMany({ where: { userId: me }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] (DEC-063), include: { event: { select: { id, code, name, venue, startsAt, deletedAt } } } })`. No `deletedAt` filter on the included event. Not paginated. | `bookings_userId_createdAt_idx` |
| `POST /api/bookings/:id/cancel` | `booking.findUnique({ where: { id } })` → 404 / 403 if `userId ≠ me` (DEC-059); T: `now`; `event.update({ where: { id: eventId }, data: { seatsAvailable: { increment: 0 } } })` (no-op that locks the event row first, DEC-056); `booking.updateMany({ where: { id, status: CONFIRMED, event: { startsAt: { gt: now } } }, data: { status: CANCELLED, cancelledAt: now } })`; count 0 → re-read: 409 `ALREADY_CANCELLED` or 409 `EVENT_STARTED`; `event.update({ where: { id: eventId }, data: { seatsAvailable: { increment: tickets } } })`; return booking with event summary. | `bookings_pkey`, `events_pkey` |

Notes:

- `updateMany` is used instead of `update` for conditional writes because `update` requires a unique `where` and throws when no row matches; `updateMany` returns `{ count }`, which drives the diagnosis without exceptions.
- Cancelling a booking whose event was soft-deleted cannot restore seats incorrectly: the delete already set that booking to `CANCELLED`, so the cancel returns 409 `ALREADY_CANCELLED` before any increment.

---

## 11. Open points

The open points raised in the first draft of this document are resolved:

| # | Former point | Resolution |
|---|---|---|
| 1 | `totalPriceCents` can overflow `integer` | Resolved by DEC-055: `BIGINT` column, serialised as a JSON number (sections 3.3, 7.1). |
| 2 | `capacity` growth via repeated add-seats is unbounded | Resolved by DEC-055: total `capacity` never exceeds 100,000; add-seats that would exceed it → 400 `VALIDATION_ERROR` (sections 7.3, 10). |
| 3 | "Started" checked with DB `now()` from Prisma | Resolved by DEC-056: `SELECT now()` once per transaction, passed into filters (section 7.2). |
| 4 | Soft-deleted codes stay in the unique index | Resolved by DEC-057: codes of soft-deleted events stay reserved (409 `EVENT_CODE_TAKEN`). |
| 5 | Deleting a started event cancels its bookings | Resolved by DEC-057: only an upcoming event's confirmed bookings are cancelled; a started event's bookings stay unchanged. |
| 6 | No email maximum length | Resolved by DEC-058: max 254 characters (Zod) and `varchar(254)`. |
| 7 | My Bookings sort not covered by `(userId)` index | Resolved by DEC-062: composite index `Booking(userId, createdAt)`. |
| 8 | No index for `ILIKE '%term%'` search | Resolved by DEC-062: no text-search index at this scale. |

Points from later reviews:

| # | Point | Resolution |
|---|---|---|
| 11 | `tickets` above the 32-bit range would fail in Postgres with 500 | Resolved by DEC-063: Zod limits `tickets` to 1–100,000. |
| 12 | Inventory invariant for deleted events | Resolved by DEC-063: asserted for non-deleted events only (section 7.3). |
| 13 | My Bookings order tie-break | Resolved by DEC-063: `createdAt` desc, then `id` desc. |

Remaining, accepted without a decision entry:

| # | Point | Position |
|---|---|---|
| 9 | No CHECK ties `totalPriceCents = unitPriceCents × tickets` or `capacity >= 1`. | Accepted: correctness relies on the single booking code path, Zod and tests. |
| 10 | Seeding a sold-out event with bookings owned by the admin means the admin's My Bookings page shows those demo bookings. | Accepted (cosmetic during demos). |
