# Inventory and Concurrency

This document explains how the backend keeps seat counts correct when requests run in parallel. It covers the inventory invariant, the transactions for booking, cancellation, deletion and add-seats, the race conditions that matter, and the exact tests that prove each one.
It replaces the separately proposed `BOOKING-WORKFLOW.md` and `CANCELLATION-WORKFLOW.md`. The request-level workflows (validation, responses) live in [BUSINESS-RULES.md](./BUSINESS-RULES.md#4-workflows).

Sources: PDF p.1–2 (REQ-11, REQ-12, REQ-14, BR-02, BR-03, BR-04, BR-05); [DECISION-LOG.md](../discovery/DECISION-LOG.md) DEC-008, DEC-012, DEC-013, DEC-014, DEC-015, DEC-017, DEC-018, DEC-020, DEC-055, DEC-056, DEC-057; the Phase C concurrency table in [DISCOVERY-LOG.md](../discovery/DISCOVERY-LOG.md).
Related: [DATABASE-DESIGN.md](../02-architecture/DATABASE-DESIGN.md), [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

## 1. Scope and environment

- PostgreSQL 16, default isolation level **READ COMMITTED**. Nothing in this design raises the isolation level.
- Prisma interactive transactions (`prisma.$transaction(async (tx) => { ... })`). A thrown error rolls the whole transaction back.
- Services use the Prisma client directly. No raw SQL carries user input (DEC-032). The one raw statement in this design, `SELECT now()`, has no parameters (§8, DEC-056).
- The API process is stateless, so correctness never depends on in-process memory or on there being one server instance.

## 2. The inventory invariant

For every event:

```
0 <= seatsAvailable <= capacity                                   (always; DB CHECK)
capacity <= 100,000                                               (always; enforced by Zod at create and by the add-seats guard, DEC-055)
seatsAvailable = capacity - SUM(tickets of CONFIRMED bookings)    (non-deleted events only, DEC-063)
```

The equation applies to non-deleted events only (DEC-063). An event deleted **before** it started has no `CONFIRMED` bookings, because deletion cancels them (DEC-014, DEC-057); its `seatsAvailable` is left as it was and is no longer meaningful. An event deleted **after** it started keeps its bookings and seats unchanged (DEC-057). In both cases the deleted event's seats are frozen and the equation is not asserted; only the CHECK bounds still apply.

### 2.1 Every operation that touches seats

| Operation | `capacity` | `seatsAvailable` | Booking change | Guard (inside the same `UPDATE ... WHERE`) | Source |
|---|---|---|---|---|---|
| Create event | set to `capacity` | set to `capacity` | none | Zod 1..100,000; future `startsAt` | DEC-012, DEC-020 |
| Book | unchanged | `- tickets` | insert `CONFIRMED` | `deletedAt IS NULL AND startsAt > now AND seatsAvailable >= tickets` | REQ-11, BR-02, BR-03 |
| Cancel | unchanged | `+ tickets` | `CONFIRMED → CANCELLED` | booking `status = CONFIRMED AND event.startsAt > now` | REQ-14, BR-05 |
| Add seats | `+ seats` | `+ seats` | none | `deletedAt IS NULL AND startsAt > now AND capacity <= 100000 - seats` | REQ-12, DEC-012, DEC-055 |
| Delete event | unchanged | unchanged | all `CONFIRMED → CANCELLED` if upcoming; none if started | `deletedAt IS NULL` | DEC-014, DEC-057 |
| Update event (PUT) | not writable | not writable | none (prices on bookings are frozen) | strict schema rejects seat fields | DEC-013, DEC-015 |

No other code path writes `capacity` or `seatsAvailable`. Code review checks this rule: a grep for `seatsAvailable` in `data:` clauses must hit only these four services.

### 2.2 Why each operation preserves the invariant

- **Book.** `seatsAvailable >= tickets` before the decrement means `seatsAvailable >= 0` after it. The booking insert adds exactly `tickets` to the confirmed sum.
- **Cancel.** It only applies to a `CONFIRMED` booking, whose tickets were previously subtracted. Adding them back cannot exceed `capacity`, because `capacity` never decreases.
- **Add seats.** Both sides of the equation grow by `seats`.
- **Delete.** The event leaves the set the equation applies to (non-deleted events, DEC-063). Its seats are frozen, so the CHECK bounds still hold.
- **Backstop.** If a bug ever bypassed these rules, the DB CHECK `0 <= seatsAvailable <= capacity` would reject the write (500, transaction rolled back) rather than store an impossible state.

## 3. Why a conditional atomic UPDATE

### 3.1 The pattern

The business condition and the write are one SQL statement. The affected-row count is the answer:

```sql
UPDATE events
SET    "seatsAvailable" = "seatsAvailable" - $tickets, "updatedAt" = $now
WHERE  id = $id AND "deletedAt" IS NULL AND "startsAt" > $now AND "seatsAvailable" >= $tickets;
-- 1 row  -> seats reserved
-- 0 rows -> the condition was false at the moment of writing; diagnose why
```

Prisma expresses this without raw SQL as `tx.event.updateMany({ where, data: { seatsAvailable: { decrement } } })`, which returns `{ count }` (DEC-008).

### 3.2 How PostgreSQL row locks make it safe under READ COMMITTED

1. An `UPDATE` takes a row-level write lock on every row it modifies. The lock is held until the transaction commits or rolls back.
2. Suppose transaction B's `UPDATE` targets a row that transaction A has locked. B **waits**. When A commits, PostgreSQL does not use B's stale snapshot. It re-fetches the **latest committed version** of that row and **re-evaluates B's `WHERE` clause** against it. This is the READ COMMITTED "EvalPlanQual" recheck. If the condition still holds, B updates the new version. If not, B updates 0 rows.
3. If A rolls back instead, B proceeds against the original version.

So two bookings for the last seat cannot both see "1 seat left". The second one is evaluated after the first has committed `seatsAvailable = 0`. No phantom read is possible because only one row is involved, and it is addressed by primary key.

### 3.3 Alternatives considered

| Alternative | How it would work | Why it was not chosen |
|---|---|---|
| `SELECT ... FOR UPDATE`, then check in code, then `UPDATE` | Pessimistic lock, then read, decide, write | Same row lock, but two round trips while holding it, and more code. Prisma has no `FOR UPDATE` API, so it needs raw SQL, which runs against DEC-032's preference. The check moves into TypeScript, where it can drift from the write. |
| Application-level lock (mutex or a per-event in-memory queue) | Serialise requests in Node | Only works within one process: it breaks with two instances, and the lock is lost on a crash. It also does not protect against writes from scripts or seed code. It adds a component to test. |
| `SERIALIZABLE` isolation | Let PostgreSQL detect conflicting transactions | Conflicts surface as serialization failures (`40001`) that **must be retried** by the caller. Under the 20-parallel-request test, most transactions would abort and need a retry loop. The extra complexity buys nothing for a single-row counter. |
| Optimistic version column (`version = version + 1 WHERE version = $read`) | Read, then compare-and-swap | Fails on **any** concurrent change, even when seats were sufficient, so it needs retries. The conditional update fails only when the business condition is actually false. |
| Conditional atomic `UPDATE` (chosen) | One statement: guard plus write | Single round trip, no retries, no raw SQL. A failure means the request genuinely cannot be satisfied. The lock is held only for the remaining milliseconds of the transaction. |

"Optimistic" here means that no lock is taken before the decision: the decision and the lock happen in the same statement. The lock is row-level, so bookings for different events never block each other.

## 4. Booking transaction

### 4.1 Sequence

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant API as Express (auth, Zod, controller)
    participant S as Booking service
    participant DB as PostgreSQL

    C->>API: POST /api/events/:id/book { tickets }
    API->>API: auth (401), UUID param + tickets int >= 1 (400)
    API->>S: book(userId, eventId, tickets)
    S->>DB: BEGIN
    S->>DB: SELECT now()
    S->>DB: UPDATE events SET seatsAvailable -= tickets WHERE id AND deletedAt IS NULL AND startsAt > now AND seatsAvailable >= tickets
    Note over DB: Row lock taken on the event (waits if another transaction holds it, then rechecks WHERE)
    alt count = 0
        S->>DB: SELECT deletedAt, startsAt FROM events WHERE id
        S->>DB: ROLLBACK
        S-->>API: 404 NOT_FOUND / 409 EVENT_STARTED / 409 INSUFFICIENT_SEATS
    else count = 1
        S->>DB: SELECT ticketPriceCents FROM events WHERE id (row locked by us)
        S->>DB: INSERT INTO bookings (userId, eventId, tickets, unitPriceCents, totalPriceCents, status CONFIRMED)
        alt insert fails
            S->>DB: ROLLBACK (decrement undone)
            S-->>API: error -> 500 INTERNAL_ERROR
        else insert ok
            S->>DB: COMMIT (row lock released)
            S-->>API: booking
            API-->>C: 201 booking
        end
    end
```

### 4.2 Prisma sketch

The names are illustrative. The error helpers map to the canonical codes in [API-SPECIFICATION.md](./API-SPECIFICATION.md).

```ts
// services use the Prisma client; tx is the interactive-transaction client
async function dbNow(tx: Prisma.TransactionClient): Promise<Date> {
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  return now; // transaction start time, constant for the whole transaction
}

export async function bookTickets(userId: string, eventId: string, tickets: number) {
  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);

    const { count } = await tx.event.updateMany({
      where: {
        id: eventId,
        deletedAt: null,
        startsAt: { gt: now },
        seatsAvailable: { gte: tickets },
      },
      data: { seatsAvailable: { decrement: tickets } },
    });

    if (count === 0) {
      throw await diagnoseBookingFailure(tx, eventId, now); // throwing rolls back
    }

    // We hold the row lock, so no concurrent PUT can change the price before commit.
    const { ticketPriceCents } = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { ticketPriceCents: true },
    });

    return tx.booking.create({
      data: {
        userId,
        eventId,
        tickets,
        unitPriceCents: ticketPriceCents,
        totalPriceCents: BigInt(ticketPriceCents) * BigInt(tickets), // BIGINT column (DEC-055); max 10^12
        status: 'CONFIRMED',
      },
      include: {
        event: { select: { id: true, code: true, name: true, venue: true, startsAt: true, deletedAt: true } },
      },
    }); // the serialiser maps deletedAt -> isDeleted and totalPriceCents (bigint) -> JSON number
  });
}

async function diagnoseBookingFailure(tx: Prisma.TransactionClient, eventId: string, now: Date) {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: { deletedAt: true, startsAt: true },
  });
  if (!event || event.deletedAt) return notFound('Event not found.');                    // 404 NOT_FOUND
  if (event.startsAt <= now) return conflict('EVENT_STARTED', 'This event has already started.');
  return conflict('INSUFFICIENT_SEATS', 'Not enough seats available.');                   // 409
}
```

### 4.3 Failure diagnosis

The conditional update says only *that* the request failed. The diagnosis read says *why*. It runs after the failed update, so it reflects the latest committed state. The order follows the generic check order: existence (404), then the started state (409 `EVENT_STARTED`), then capacity (409 `INSUFFICIENT_SEATS`). The diagnosis read never decides whether a booking happens. It only picks the error message. That is why it does not need a lock: if the event changes between the update and the diagnosis, the worst case is a less precise 409 message, never a wrong booking.

### 4.4 Rollback behaviour

| Failure point | Effect |
|---|---|
| Zod validation (400) | No transaction is opened. Nothing to roll back. |
| `count = 0` | Nothing was written. The thrown error ends the transaction with ROLLBACK. |
| Price read or `booking.create` fails (FK violation, CHECK violation, connection loss, Prisma transaction timeout) | Prisma rolls back. The decrement is undone. The client gets 500 `INTERNAL_ERROR`, and `seatsAvailable` equals its value before the request. |
| Process crashes mid-transaction | PostgreSQL aborts the open transaction when the connection drops. Same result as a rollback. |

The BR-02 requirement that "seats available must not change" on an invalid request is therefore met in every path.

## 5. Cancellation transaction

### 5.1 Lock ordering

Delete locks the event row first and then the booking rows (§6). If cancellation locked the booking row first and the event row second, a concurrent cancel and delete on the same event could deadlock. PostgreSQL would then abort one of the two transactions, which surfaces from Prisma as a transaction error and a 500. To avoid that, **every transaction that touches both tables locks the event row before any booking row** (DEC-056). Cancellation therefore starts with a no-op update on the event (`seatsAvailable = seatsAvailable`, written in Prisma as `increment: 0`), which takes its row lock. If the cancellation then fails, the rollback discards that touch (including the `updatedAt` change).

### 5.2 Sequence

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (owner)
    participant API as Express (auth, Zod, controller)
    participant S as Booking service
    participant DB as PostgreSQL

    C->>API: POST /api/bookings/:id/cancel
    API->>API: auth (401), UUID param (400)
    API->>S: cancel(userId, bookingId)
    S->>DB: SELECT id, userId, eventId, tickets FROM bookings WHERE id
    alt missing
        S-->>API: 404 NOT_FOUND
    else userId != caller (admins included)
        S-->>API: 403 FORBIDDEN
    else owner
        S->>DB: BEGIN
        S->>DB: SELECT now()
        S->>DB: UPDATE events SET seatsAvailable = seatsAvailable WHERE id = booking.eventId (no-op; locks event row first)
        S->>DB: UPDATE bookings SET status = CANCELLED, cancelledAt = now WHERE id AND status = CONFIRMED AND event.startsAt > now
        Note over DB: Booking row lock; a concurrent cancel waits here, then rechecks status = CONFIRMED
        alt count = 0
            S->>DB: SELECT status FROM bookings WHERE id
            S->>DB: ROLLBACK
            S-->>API: 409 ALREADY_CANCELLED (status CANCELLED) or 409 EVENT_STARTED
        else count = 1
            S->>DB: UPDATE events SET seatsAvailable += tickets WHERE id = booking.eventId
            S->>DB: COMMIT
            S-->>API: booking
            API-->>C: 200 booking
        end
    end
```

### 5.3 Prisma sketch

```ts
export async function cancelBooking(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { userId: true, eventId: true, tickets: true },
  });
  if (!booking) throw notFound('Booking not found.');
  if (booking.userId !== userId) throw forbidden('You can only cancel your own bookings.');

  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);

    // 1. Lock order: event row before booking row (see 5.1). No-op: seatsAvailable = seatsAvailable + 0.
    await tx.event.update({
      where: { id: booking.eventId },
      data: { seatsAvailable: { increment: 0 } },
    });

    // 2. The guard and the write are one statement.
    const { count } = await tx.booking.updateMany({
      where: { id: bookingId, status: 'CONFIRMED', event: { startsAt: { gt: now } } },
      data: { status: 'CANCELLED', cancelledAt: now },
    });

    if (count === 0) {
      const current = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        select: { status: true },
      });
      throw current.status === 'CANCELLED'
        ? conflict('ALREADY_CANCELLED', 'This booking is already cancelled.')
        : conflict('EVENT_STARTED', 'This event has already started.');
    }

    // 3. Restore seats in the same transaction.
    await tx.event.update({
      where: { id: booking.eventId },
      data: { seatsAvailable: { increment: booking.tickets } },
    });

    return tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: {
        event: { select: { id: true, code: true, name: true, venue: true, startsAt: true, deletedAt: true } },
      },
    });
  });
}
```

### 5.4 Double and concurrent cancel safety

- **Sequential double cancel.** The second call's update matches 0 rows, because the status is no longer `CONFIRMED`. The diagnosis reads `CANCELLED` and returns 409 `ALREADY_CANCELLED`. The seats were restored only once, and `cancelledAt` keeps its first value.
- **Concurrent cancels.** Each transaction first queues on the event row lock, so they run one after another. The first one to commit flips the status. The others then see the committed `CANCELLED` row and update 0 rows. Without the event lock, the booking row lock plus the READ COMMITTED recheck of `status = CONFIRMED` would still let only one succeed. The event lock exists to prevent deadlocks, not double restores.
- **Cancel racing a delete.** Both transactions lock the event row first, so they cannot deadlock. If the delete of an upcoming event wins, it cancels the booking, and the cancel then reports 409 `ALREADY_CANCELLED`. If the cancel wins, the seats are restored and the delete then has one fewer booking to cancel. (A started event's booking cannot be cancelled at all, so that race always ends in 409 `EVENT_STARTED`.)
- **Ownership check outside the transaction.** `userId` on a booking never changes, so checking it before the transaction cannot go stale.
- **Started check.** Cancellation is allowed while `now() < startsAt` (DEC-018). The `startsAt` condition is evaluated in the same statement as the status change.

## 6. Deletion transaction

```ts
export async function deleteEvent(eventId: string) {
  await prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);

    // 1. Lock the event row and soft delete it. A booking holding the lock finishes first.
    const { count } = await tx.event.updateMany({
      where: { id: eventId, deletedAt: null },
      data: { deletedAt: now },
    });
    if (count === 0) throw notFound('Event not found.'); // unknown or already deleted

    // 2. Started events keep their bookings as history (DEC-057).
    const { startsAt } = await tx.event.findUniqueOrThrow({ where: { id: eventId }, select: { startsAt: true } });
    if (startsAt <= now) return;

    // 3. New statement, new READ COMMITTED snapshot: it sees every booking committed before step 1 got the lock.
    await tx.booking.updateMany({
      where: { eventId, status: 'CONFIRMED' },
      data: { status: 'CANCELLED', cancelledAt: now },
    });
    // Seats are not restored: the event is gone (DEC-014).
  });
}
```

**Why the order matters.** A booking transaction holds the event row lock from its decrement until it commits. The delete's step 1 waits for that commit, and step 3 runs as a fresh statement afterwards, so step 3 sees the new booking and cancels it. Once step 1 has committed, any later booking's conditional update re-checks `deletedAt IS NULL` and gets 0 rows, which the diagnosis reports as 404. Reversing the order (bookings first, then the event) would let a booking that commits between the two steps stay `CONFIRMED` on a deleted event.

Started events can be deleted (DEC-020). Deleting a started event leaves its bookings unchanged (DEC-057): rewriting attended bookings as cancelled would falsify history. Its `seatsAvailable` is also unchanged; like every deleted event it leaves the set the invariant equation applies to (DEC-063). The deleted event's code stays reserved, because the unique index covers all rows (DEC-057).

## 7. Add-seats operation

```ts
export async function addSeats(eventId: string, seats: number) {
  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);
    const { count } = await tx.event.updateMany({
      where: { id: eventId, deletedAt: null, startsAt: { gt: now }, capacity: { lte: MAX_CAPACITY - seats } },
      data: { capacity: { increment: seats }, seatsAvailable: { increment: seats } },
    }); // MAX_CAPACITY = 100_000 (DEC-055)
    if (count === 0) {
      const event = await tx.event.findUnique({ where: { id: eventId }, select: { deletedAt: true, startsAt: true } });
      if (!event || event.deletedAt) throw notFound('Event not found.');
      if (event.startsAt <= now) throw conflict('EVENT_STARTED', 'This event has already started.');
      throw validationError('seats', 'Total capacity cannot exceed 100000.'); // 400 VALIDATION_ERROR
    }
    return tx.event.findUniqueOrThrow({ where: { id: eventId } });
  });
}
```

The capacity ceiling is part of the same guard, so concurrent add-seats calls can never together push `capacity` above 100,000. Both columns change in one statement under one row lock, so no reader or writer ever observes `capacity` and `seatsAvailable` out of step. Interleaving with bookings is safe in either order: each operation is a single-row conditional update that rechecks its condition against the latest committed values.

## 8. Time source

| Decision | Clock used | How |
|---|---|---|
| Book: has the event started? | DB `now()` | `dbNow(tx)` passed into the `updateMany` guard |
| Cancel: has the event started? | DB `now()` | same |
| Add seats / update: has the event started? | DB `now()` | same |
| Create / update: is the new `startsAt` in the future? | DB `now()` | `dbNow` from the Prisma client in the service |
| List / search: is the event upcoming? | DB `now()` | `dbNow` once per request |
| `createdAt`, `cancelledAt`, `deletedAt` | DB `now()` | `@default(now())` or the `now` value from `dbNow` |
| JWT `exp` | App clock | `jsonwebtoken` (not an inventory decision) |

**Why the DB clock (DEC-056).** It is a single clock shared by every API instance, and it is the clock that stamps `createdAt`. Rules such as "cannot book after start" (BR-03) and "cancel only before start" (BR-05) therefore cannot disagree between instances whose system clocks drift. Prisma cannot write `now()` inside a `where`, so the services read it once with a parameterless `SELECT now()` and pass it in as a bound value.

**Precision.** Inside a transaction, PostgreSQL's `now()` returns the **transaction start time**. A transaction that waited on a row lock still uses the time at which it began. If an event starts during those few milliseconds of waiting, a booking or cancellation could be accepted up to that lock-wait time after `startsAt`. This tolerance is accepted. The alternative, `clock_timestamp()`, would make `now` differ between statements of the same transaction.

**How tests control time.** There is no clock mocking. Tests set data relative to the real DB time:

- **Upcoming events.** Create them through the API with `startsAt = new Date(Date.now() + 60 * 60 * 1000)` (1 hour ahead). A Docker Postgres on the same machine shares the host clock, and one hour dwarfs any skew.
- **Started or past events.** The API refuses to create them (BR-06), so insert them directly with Prisma (`prisma.event.create({ data: { ..., startsAt: new Date(Date.now() - 60_000) } })`).
- **"Starts after booking."** Book through the API, then move the event into the past with `prisma.event.update({ where: { id }, data: { startsAt: new Date(Date.now() - 1000) } })`, then call cancel → expect 409 `EVENT_STARTED`.
- **No test depends on the exact boundary instant.** The `startsAt = now()` boundary is covered by the operators (`>` for allowed, `<=` for started) and by code review, not by a timing-sensitive test.

## 9. Concurrency and integrity situations

All tests run with Vitest and Supertest against the real Postgres test database (DEC-011).
**Common setup:** tests load `backend/.env.test`, whose own `DATABASE_URL` points at the test database (DEC-060). Truncate the tables before each test. Create users directly with Prisma using one precomputed bcrypt hash, and obtain tokens through `POST /api/auth/login` (or a test helper that signs `{ sub }` with the test `JWT_SECRET`). Create upcoming events through `POST /api/events` as the seeded test admin.
**Parallelism:** `await Promise.all([...requests])`. Each `request(app)` call runs concurrently, and contention happens in Postgres. This requires a Prisma connection pool larger than 1 (see Open point 2).
**Invariant helper:** every test in this table ends with `expectInventoryInvariant(eventId)`:

```ts
async function expectInventoryInvariant(eventId: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  const { _sum } = await prisma.booking.aggregate({
    where: { eventId, status: 'CONFIRMED' },
    _sum: { tickets: true },
  });
  expect(event.seatsAvailable).toBeGreaterThanOrEqual(0);
  expect(event.seatsAvailable).toBeLessThanOrEqual(event.capacity);
  expect(event.capacity).toBeLessThanOrEqual(100_000);
  // DEC-063: the equation applies to non-deleted events only; a deleted event's seats are frozen.
  if (event.deletedAt === null) {
    expect(event.seatsAvailable).toBe(event.capacity - (_sum.tickets ?? 0));
  }
}
```

| # | Situation | Mechanism | Test that proves it |
|---|---|---|---|
| 1 | Simultaneous booking of the last seats | Conditional decrement under the row lock with a READ COMMITTED recheck (§3.2) | **A:** event capacity 5. 20 distinct users each `POST /book { tickets: 1 }` via `Promise.all`. Expect exactly 5 × 201 and 15 × 409 `INSUFFICIENT_SEATS`, and no other status. DB: `seatsAvailable = 0`, 5 `CONFIRMED` bookings, sum of tickets 5. **B:** capacity 5, 10 users × `{ tickets: 2 }` in parallel → exactly 2 × 201, 8 × 409, `seatsAvailable = 1`. Run both inside a 5-iteration loop (fresh event each time) to catch rare interleavings. |
| 2 | Failure after the inventory check | Decrement and insert share one transaction; a throw rolls back (§4.4) | Service-level test: event with 5 seats. Call `bookTickets(randomUUID(), eventId, 2)`, which uses a user id that does not exist, so the booking insert fails on the FK after the decrement succeeded. Expect a rejection (Prisma FK error). DB: `seatsAvailable` still 5, zero bookings for the event. |
| 3 | Double cancellation | Conditional `status = CONFIRMED` update; 0 rows → diagnosis | Capacity 5, book 2 (seats 3). Cancel → 200, seats 5, record `cancelledAt` as T1. Cancel again → 409 `ALREADY_CANCELLED`. DB: seats 5, `cancelledAt` still T1, status `CANCELLED`. |
| 4 | Concurrent cancellation | Event row lock and booking row lock serialise; the recheck lets only one transaction match (§5.4) | Capacity 5, book 2 (seats 3). The owner sends 10 × `POST /api/bookings/:id/cancel` via `Promise.all`. Expect exactly 1 × 200 and 9 × 409 `ALREADY_CANCELLED`, and no 500 (a 500 would indicate a CHECK violation from a double restore, or a deadlock). DB: seats 5. |
| 5 | Price change after booking | `unitPriceCents` and `totalPriceCents` are copied onto the booking (DEC-015) | Event price 50,000. Book 2 → `totalPriceCents 100000`. Admin PUTs the price to 75,000 → 200. `GET /api/bookings/me` shows the first booking with unit 50,000 and total 100,000. A new booking of 1 → unit 75,000, total 75,000. |
| 6 | Delete with bookings | Soft delete plus cancellation of confirmed bookings in one transaction, event row first (§6) | **A:** capacity 10. User A books 2 and 3. User B books 1 and cancels it (`cancelledAt` = T1). `DELETE` → 204. DB: `deletedAt` set; A's two bookings `CANCELLED` with `cancelledAt` set; B's `cancelledAt` still T1; `seatsAvailable` 5 (not restored). After that: list and search omit the event; book, PUT, add-seats and a second DELETE → 404; A's `/bookings/me` shows `event.isDeleted: true`; A's cancel → 409 `ALREADY_CANCELLED`. **B (race):** capacity 20. `Promise.all([DELETE, ...10 × book { tickets: 1 }])`. Every book response is 201 or 404, the DELETE is 204, and afterwards there are zero `CONFIRMED` bookings for the event. **C (started):** book 2 on an upcoming event, move `startsAt` into the past via Prisma, `DELETE` → 204; the booking is still `CONFIRMED` with `cancelledAt: null`, seats unchanged; cancel → 409 `EVENT_STARTED`. **D (cancel vs delete race):** book 1 each for 10 users, then `Promise.all([DELETE, ...10 × cancel])` → no 500 (no deadlock); every cancel is 200 or 409 `ALREADY_CANCELLED`. |
| 7 | Add seats | `capacity` and `seatsAvailable` incremented in one conditional statement (§7) | **A:** capacity 5, sold out with 5 bookings. Add-seats `{ seats: 5 }` → 200, capacity 10, seats 5. **B (race):** capacity 5. `Promise.all` of 10 × add-seats `{ seats: 1 }` and 10 × book `{ tickets: 1 }`. All add-seats return 200. Let k be the number of 201 bookings: assert 5 ≤ k ≤ 10, every other booking is 409 `INSUFFICIENT_SEATS`, final capacity 15, `seatsAvailable = 15 − k`. Invariant helper passes. **C (ceiling):** capacity 99,995. `Promise.all` of 10 × add-seats `{ seats: 1 }` → exactly 5 × 200 and 5 × 400 `VALIDATION_ERROR`; final capacity 100,000 (DEC-055). |
| 8 | Available greater than capacity | DB CHECK `0 <= seatsAvailable <= capacity` (DEC-012); no API path writes seats outside §2.1 | Integration test on the schema: `prisma.event.update({ data: { seatsAvailable: capacity + 1 } })` rejects, and so does `seatsAvailable: -1`. After each, re-read the event and confirm it is unchanged. PUT with `seatsAvailable` or `capacity` → 400 (BR-09). |
| 9 | Booking a started event | `startsAt > now` inside the conditional decrement (§4) | Insert an event via Prisma with `startsAt = now − 60 s` and capacity 5. `POST /book { tickets: 1 }` → 409 `EVENT_STARTED`. DB: seats 5, zero bookings. Also: book an upcoming event, move `startsAt` to `now − 1 s` via Prisma, then cancel → 409 `EVENT_STARTED`, seats unchanged. |

## 10. Open points

1. **Prisma `updateMany` with a relation filter.** Cancellation filters on `event: { startsAt: { gt: now } }`. Implementation must confirm that Prisma emits this as a single `UPDATE ... WHERE ... AND EXISTS/IN (subquery)` statement and not as a separate select followed by an update by id. Double-cancel safety relies only on `status = CONFIRMED`, a column of the updated row, so situations 3 and 4 still hold either way. If Prisma splits the statement, the started check should instead read the event's `startsAt` after taking the event lock (step 1), because the event lock makes that read stable.
2. **Connection pool and transaction timeouts.** Prisma interactive transactions have default connection-wait (`maxWait`) and execution (`timeout`) limits. The parallel tests need a pool larger than 1 so that real contention happens, but small enough that 20 queued transactions do not exceed `maxWait`. The pool size (`connection_limit` on the `DATABASE_URL` in `backend/.env.test`, DEC-060) and any explicit transaction options should be fixed in [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md).
3. **`tickets` upper bound.** Resolved by DEC-063: `tickets` is validated as an integer 1–100,000, so a value above the 32-bit range is rejected with 400 before it reaches the database.
4. **Zero-increment event lock in cancellation.** Resolved by DEC-056.
5. **The `SELECT now()` raw query.** Resolved by DEC-056.
6. **Cumulative capacity.** Resolved by DEC-055 (ceiling 100,000 in the add-seats guard).
7. **Invariant scope and add-seats ceiling atomicity.** Resolved by DEC-063 (equation for non-deleted events only; ceiling enforced inside the conditional update, check order 401 → 403 → 400 → 404 → 409 `EVENT_STARTED` → 400 ceiling).
