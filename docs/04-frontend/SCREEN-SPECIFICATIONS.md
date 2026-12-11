# Screen Specifications

Screen-by-screen UX specification for the Event Ticket Booking SPA. This document absorbs the former UI-UX-SPECIFICATION.

| Related document | What it owns |
|---|---|
| [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | Colors, type, spacing, radii, motion tokens, component styling ("Box Office Editorial", DEC-033) |
| [FRONTEND-ARCHITECTURE.md](./FRONTEND-ARCHITECTURE.md) | Routing, AuthContext, `lib/api.ts`, query keys, component inventory |
| [RESPONSIVE-AND-ACCESSIBILITY.md](./RESPONSIVE-AND-ACCESSIBILITY.md) | Breakpoint behaviour, WCAG 2.2 AA checklist |
| [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | Endpoints, request/response shapes, error codes |
| [BUSINESS-RULES.md](../03-backend/BUSINESS-RULES.md) | Booking, cancellation, deletion rules |
| [ACCEPTANCE-CRITERIA.md](../01-product/ACCEPTANCE-CRITERIA.md) | Testable acceptance criteria per requirement |

This document names visual treatments (for example "ticket stub", "accent button") but never defines their values; those live in [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md).

---

## 1. Screen set

Four routes, no others (DEC-036, DEC-041). `/` redirects to `/events`.

| Route | Screen | Who | Requirements |
|---|---|---|---|
| `/login` | Login / Register (one screen, mode switch) | Visitors | REQ-03, REQ-04, REQ-05, REQ-17 |
| `/events` | Upcoming events: filter bar, card grid, Load more, booking dialog with success state | USER, ADMIN | REQ-07, REQ-08, REQ-11, REQ-18, REQ-19, REQ-20, BR-02, BR-03 |
| `/bookings` | My Bookings with Cancel + confirmation | USER, ADMIN | REQ-13, REQ-14, REQ-21, BR-04, BR-05 |
| `/admin/events` | Manage events: table, create/edit dialog, add-seats dialog, delete confirmation | ADMIN | REQ-06, REQ-09, REQ-10, REQ-12, REQ-22, BR-01 |

REQ-23 (visually appealing, responsive, great UX) applies to every screen.

No event details page and no separate confirmation page exist (DEC-003, DEC-036). Admins may book like any user (DEC-005).

---

## 2. UX principles for this app

These are the rules every screen below follows. Each one is specific enough to check in review.

| # | Principle | What it means here | Source |
|---|---|---|---|
| P1 | The task is the page | `/events` opens straight onto the event grid; no hero, no marketing block. The poster treatment is reserved for `/login`, the only screen a visitor sees before having a task. | DEC-033, Impeccable operate guidance |
| P2 | The server decides | Seat counts, "started", totals and permissions are decided by the API. The UI predicts states (disabled Book button, Cancel eligibility) only to avoid pointless requests, and always handles the server disagreeing (409 with a clear message, then refetch). No optimistic updates. | DEC-008, DEC-018, [FRONTEND-ARCHITECTURE.md §6](./FRONTEND-ARCHITECTURE.md#6-tanstack-query) |
| P3 | Say why something is unavailable | A disabled control always carries a visible text reason ("Sold out", "Started", "Event removed"), never colour or opacity alone. | REQ-20, DEC-036, WCAG 1.4.1 |
| P4 | Every screen has four states | Loading (skeleton matching final layout), empty (explains what to do next), error (what happened + Try again), success (confirmation in context). | DEC-036 |
| P5 | Destructive actions confirm, safe option first | Cancel booking and Delete event open a confirmation dialog whose initial focus is the non-destructive button. | DEC-039, WCAG 3.3.4 spirit |
| P5a | Focus goes back where it came from | After every `dialog.close()` the code explicitly calls `focus()` on the control that opened the dialog (Book, Cancel booking, New event, Edit, Add seats, Delete); it never relies on the browser's own focus restoration. If that control no longer exists or can no longer take focus, focus goes to the fallback in [RESPONSIVE-AND-ACCESSIBILITY.md §4.6](./RESPONSIVE-AND-ACCESSIBILITY.md#46-focus-management-for-dialog) (for example the booking card's heading after a cancel, the page `h1` after a delete). | DEC-039, DEC-063, WCAG 2.4.3 |
| P6 | Money and time are unambiguous | Prices in INR via `Intl.NumberFormat('en-IN', …)` in monospace; dates in the browser's locale and time zone, always with a time-zone abbreviation. | DEC-015, DEC-017 |
| P7 | Errors are inline and persistent | Field errors sit under the field and stay until the field changes. Toasts are used only for success confirmations, never for errors. | WCAG 3.3.1, 4.1.3 |
| P8 | Familiar controls | Native `<dialog>`, native inputs and selects, standard buttons. The ticket motif is a detail on cards and the success state, not on controls. | DEC-033, DEC-039 |
| P9 | Motion conveys state only | Dialog open/close, toast, skeleton reveal, error shake, success check; all removed or reduced under `prefers-reduced-motion`. | DEC-037 |

---

## 3. Shared elements

### 3.1 App shell (all authenticated screens)

```
+--------------------------------------------------------------------------+
| [Skip to main content]                                                   |
| Box Office   Events   My bookings   Manage events*    {name} (Admin*)  [Log out] |
+--------------------------------------------------------------------------+
| <main>  page h1, page content                                            |
+--------------------------------------------------------------------------+
  * ADMIN only
```

"Box Office" is the product name (DEC-068); it is used wherever a wordmark is needed.

Below 1024 px (`lg`): wordmark on the left, a `Menu` button on the right that discloses the links, user name and Log out in a vertical list. Details in [FRONTEND-ARCHITECTURE.md §3](./FRONTEND-ARCHITECTURE.md#3-navigation-bar-per-role).

### 3.2 Global feedback

| Situation | Behaviour | Exact copy |
|---|---|---|
| Any 401 outside the login/register forms | Log out, clear query cache, go to `/login`, show an info notice above the form (not a toast) | "Your session has ended. Log in again to continue." |
| Network failure (fetch rejects) | Inline error where the request was made | "Can't reach the server. Check your connection and try again." |
| `INTERNAL_ERROR` (500) or unparseable error body | Inline error where the request was made | "Something went wrong on our side. Try again in a moment." |
| `RATE_LIMITED` (429) | Form-level error on login/register | "Too many attempts. Wait a minute, then try again." |
| `FORBIDDEN` (403) on an admin request | Page or dialog error | "You don't have permission to do that. If your role changed, log out and in again." |

### 3.3 Canonical error code → message map

Context-specific overrides are listed per screen. The UI always shows its own copy mapped from `error.code` (this table and the per-screen tables); the server `error.message` is shown only as a fallback for a code with no mapping (DEC-063). Field errors under inputs come from `details[].message`, which the API writes as user-facing sentences ([API-SPECIFICATION.md §2.3](../03-backend/API-SPECIFICATION.md#23-validation-error-example)).

| Code | Status | Default UI message | Where shown |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Field messages from `details[].message` under each field; form-level fallback "Some fields need attention." | Under fields; form alert |
| `UNAUTHENTICATED` | 401 | Login form: "Invalid email or password." Elsewhere: global logout (§3.2) | Form alert / login notice |
| `FORBIDDEN` | 403 | See §3.2; cancel: "You can only cancel your own bookings." | Dialog or page alert |
| `NOT_FOUND` | 404 | Event: "This event is no longer available." Booking: "This booking no longer exists." | Dialog alert |
| `EVENT_CODE_TAKEN` | 409 | "This event code is already in use. Choose another." | Under Code field |
| `EMAIL_TAKEN` | 409 | "An account with this email already exists. Log in instead." | Under Email field |
| `INSUFFICIENT_SEATS` | 409 | "Not enough seats left for that many tickets. Seat counts have been updated; choose fewer tickets." | Booking dialog alert |
| `EVENT_STARTED` | 409 | Booking: "This event has already started and can't be booked." Cancel: "This event has started, so the booking can no longer be cancelled." Edit/Add seats: "This event has started and can no longer be changed." | Dialog alert |
| `ALREADY_CANCELLED` | 409 | "This booking was already cancelled." | Dialog alert, then list refresh |
| `RATE_LIMITED` | 429 | §3.2 | Form alert |
| `INTERNAL_ERROR` | 500 | §3.2 | Inline alert |

After any 409 or 404 from a mutation, the relevant queries are invalidated so the screen shows the server's current truth (see [FRONTEND-ARCHITECTURE.md §6](./FRONTEND-ARCHITECTURE.md#6-tanstack-query)).

---

## 4. `/login` — Login and Register

**Purpose.** Let a visitor log in or create an account, then land on `/events`. It is also the first impression of the product, so it carries the poster-style layout (DEC-033). Unauthenticated visitors cannot browse events (DEC-001), so this page must explain what the product is in one line.

**User.** Visitors without a valid token. An authenticated user visiting `/login` is redirected to `/events`.

**Requirements.** REQ-03, REQ-04, REQ-05, REQ-17; DEC-001, DEC-022, DEC-025, DEC-030.

**Main actions.** Log in; switch to Register; create account; switch back.

**Mode switch.** One route, two modes. Mode is held in the URL as `/login?mode=register` so the browser Back button and a shared link restore the right form. The switch is a text link under the submit button ("New here? Create an account" / "Already have an account? Log in"), not tabs, because only one form is ever relevant.

**Information hierarchy (ordered).**
1. Product statement (poster panel): wordmark "Box Office" (DEC-068) and one line, "Book seats for concerts, talks, matches and shows."
2. Form heading: "Log in" or "Create an account" (the page `h1`).
3. Session notice, if redirected after a 401.
4. Form fields.
5. Primary button.
6. Mode switch link.

**Wireframe, desktop (≥ 1024 px).**

```
+-------------------------------------+-------------------------------------+
|                                     |                                     |
|   POSTER PANEL (vermilion field)    |   Log in                       (h1) |
|   Box Office                        |   [notice: session ended]           |
|   Book seats for concerts,          |                                     |
|   talks, matches and shows.         |   Email                             |
|                                     |   [______________________________]  |
|   (no perforation: the ticket       |   Password                          |
|    motif is not used on /login)     |   [______________________________]  |
|                                     |                                     |
|                                     |   [          Log in            ]    |
|                                     |   New here? Create an account       |
+-------------------------------------+-------------------------------------+
```

**Wireframe, mobile (360 px).**

```
+------------------------------+
| Box Office                   |  poster band
| Book seats for concerts,     |
| talks, matches and shows.    |
+------------------------------+
| Log in                  (h1) |
| Email                        |
| [__________________________] |
| Password                     |
| [__________________________] |
| [         Log in          ]  |
| New here? Create an account  |
+------------------------------+
```

**Fields.**

| Mode | Field | Input | Attributes | Client rule (message) |
|---|---|---|---|---|
| Login | Email | `type="email"` | `required`, `autocomplete="email"` | Empty: "Enter your email." Invalid: "Enter a valid email address." |
| Login | Password | `type="password"` | `required`, `maxLength=200`, `autocomplete="current-password"` | Empty: "Enter your password." |
| Register | Name | `type="text"` | `required`, `maxLength=100`, `autocomplete="name"` | Empty: "Enter your name." |
| Register | Email | `type="email"` | `required`, `autocomplete="email"` | As above |
| Register | Password | `type="password"` | `required`, `minLength=8`, `maxLength=72`, `autocomplete="new-password"` | "Use 8 to 72 characters." Hint always visible under the field: "8 to 72 characters." |

Login does not apply the 8–72 policy to the password; like the server, it only requires a non-empty value of at most 200 characters (DEC-063), and the server returns the generic 401 for any wrong credentials. Paste into password fields is never blocked (WCAG 3.3.8).

**Components.** `LoginPage`, `AuthForm` (login and register modes), `Input`, `Button`, form-level alert; no dialog.

**Data source.** `POST /api/auth/login`, `POST /api/auth/register` (mutations, no query key). On success `AuthContext.login(token, user)` stores both and navigates to the `from` location saved by `RequireAuth`, else `/events` (DEC-025 auto-login after register).

**States.**

| State | Behaviour and copy |
|---|---|
| Idle | Form as above. |
| Submitting | Button loading state (`aria-busy="true"`, `aria-disabled="true"`, spinner), label "Logging in…" / "Creating account…"; fields `readOnly`; repeat submits ignored. |
| Error | Form-level alert above the button (`role="alert"`) or field error per mapping below; error shake on the alert except for `RATE_LIMITED` (reduced-motion: none). |
| Success | Immediate navigation; no toast on login. After register, `/events` shows toast "Welcome, {name}. Your account is ready." |
| Loading / empty | Not applicable (no data fetched). |

**Error mapping.**

| Code | Where | Copy |
|---|---|---|
| `UNAUTHENTICATED` (login) | Form alert | "Invalid email or password." (matches server message; never reveals which was wrong) |
| `EMAIL_TAKEN` (register) | Email field | "An account with this email already exists. Log in instead." with the words "Log in instead" as a link that switches mode and keeps the email value |
| `VALIDATION_ERROR` | Fields from `details` | Server `details[].message`; unknown fields → form alert "Some fields need attention." |
| `RATE_LIMITED` | Form alert | "Too many attempts. Wait a minute, then try again." |
| Network / `INTERNAL_ERROR` | Form alert | §3.2 copy |

The global 401 handler is not applied to `/api/auth/*` requests, so a wrong password shows the form error instead of "logging out" (DEC-060; see [FRONTEND-ARCHITECTURE.md §5](./FRONTEND-ARCHITECTURE.md#5-libapits-contract)).

---

## 5. `/events` — Upcoming events

**Purpose.** Show all upcoming events (including sold-out ones), let the user narrow them down, and book tickets without leaving the page.

**User.** Any authenticated user (USER or ADMIN).

**Requirements.** REQ-07, REQ-08, REQ-11, REQ-18, REQ-19, REQ-20, BR-02, BR-03; DEC-003, DEC-019, DEC-021, DEC-024, DEC-027.

**Main actions.** Filter and search; clear filters; load more; open booking dialog; choose ticket count; confirm booking; go to My Bookings from the success state.

**Information hierarchy (ordered).**
1. Page heading `h1` "Upcoming events" and result summary ("Showing 12 of 30 events").
2. Filter bar.
3. Event cards, each: image/category placeholder with category badge (and "Sold out" stamp) → name (display serif) → date and time → venue → perforation → stub: price (monospace) and event code (monospace, small) → seats line → Book button (anatomy in [DESIGN-SYSTEM.md 13.6](./DESIGN-SYSTEM.md#136-card-event-card-featureseventseventcard)).
4. Load more button / end-of-list text.

**Wireframe, desktop (1440 px, 4 columns).**

```
+--------------------------------------------------------------------------------+
| (app shell)                                                                    |
+--------------------------------------------------------------------------------+
| Upcoming events                                       Showing 12 of 30 events  |
| +----------------------------------------------------------------------------+ |
| | Name [________]  Venue [________]  Category [All     v]                     | |
| | From [dd/mm/yyyy]  To [dd/mm/yyyy]  Min ₹ [____]  Max ₹ [____]              | |
| |                                              [Clear filters]  [ Search ]    | |
| +----------------------------------------------------------------------------+ |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ |
| | [image/placeh.] | | [image]SOLD OUT | | [image]         | | [image]         | |
| | [Concert]       | | [Sports]        | | [Theatre]       | | [Comedy]        | |
| | Arijit Live     | | ...             | | ...             | | ...             | |
| | Sun, 14 Mar 2027| |                 | |                 | |                 | |
| | 7:30 pm IST     | |                 | |                 | |                 | |
| | NSCI Dome       | |                 | |                 | |                 | |
| |- - - - - - - - -| |- - - - - - - - -| |- - - - - - - - -| |- - - - - - - - -| |
| | ₹1,499.00 ARJ-24| | ₹900.00  IPL-07 | |                 | |                 | |
| | 34 of 200 seats | | Sold out        | |                 | |                 | |
| | left            | |                 | |                 | |                 | |
| | [    Book     ] | | [ Sold out  ]   | |                 | |                 | |
| +-----------------+ +-----------------+ +-----------------+ +-----------------+ |
|  ... (rows of cards) ...                                                       |
|                         [ Load more events ]                                   |
+--------------------------------------------------------------------------------+
```

The dashed line is the ticket-stub perforation separating the event body from the "stub" holding price, code, seats line and the Book button (DEC-033). Columns: 1 below 640 px, 2 from 640 px, 3 from 1024 px, 4 from 1280 px ([DESIGN-SYSTEM.md 8.3](./DESIGN-SYSTEM.md#83-grids)).

**Wireframe, mobile (360 px, 1 column).**

```
+------------------------------+
| Box Office            [Menu] |
+------------------------------+
| Upcoming events         (h1) |
| Showing 12 of 30 events      |
| [ Filters (2 active)    v ]  |  disclosure; expands to stacked fields
| +--------------------------+ |
| | [image / placeholder]    | |
| | [Concert]                | |
| | Arijit Live              | |
| | Sun, 14 Mar 2027,        | |
| | 7:30 pm IST              | |
| | NSCI Dome                | |
| |- - - - - - - - - - - - - | |
| | ₹1,499.00         ARJ-24 | |
| | 34 of 200 seats left     | |
| | [         Book         ] | |
| +--------------------------+ |
| ...                          |
| [    Load more events     ]  |
+------------------------------+
```

**Components.** `EventFilters`, `EventCard`, `BookButton` (state from `getBookState`), `BookingDialog`, `Skeleton`, `EmptyState`, `ErrorState`, `Badge`, `Button`, `Input`, `Select`, `Dialog`, `Toast`.

**Data source.**

| Data | Endpoint | Query key | Notes |
|---|---|---|---|
| Events, no filters | `GET /api/events?page=n&pageSize=12` | `['events', {}]` | `useInfiniteQuery`; next page while `page * pageSize < total` |
| Events, any filter set | `GET /api/events/search?{filters}&page=n&pageSize=12` | `['events', filters]` | Same page shape; empty filter values are omitted from the key and the URL |
| Book | `POST /api/events/:id/book` `{ tickets }` | mutation | On success invalidate `['events']` and `['bookings','me']` |

Endpoint choice follows DEC-061: no filter set → `/api/events`; any filter set → `/api/events/search`. Query schemas are strict (DEC-058): the client sends only the documented parameters (`name`, `venue`, `category`, `from`, `to`, `minPriceCents`, `maxPriceCents`, `page`, `pageSize`), never empty values, and never a `pageSize` above 50.

### 5.1 Filter bar

| Filter | Control | Sent as | Client rule |
|---|---|---|---|
| Name | text input | `name` (trimmed) | none |
| Venue | text input | `venue` (trimmed) | none |
| Category | `<select>`: All, Concert, Conference, Sports, Theatre, Comedy, Other | `category` enum value; "All" omits it | none |
| From | `type="date"` | `from` = local start of that day as ISO 8601 UTC (DEC-061) | none |
| To | `type="date"` | `to` = local end of that day (23:59:59.999) as ISO 8601 UTC, so the chosen day is included (API ranges are inclusive; DEC-061) | To before From: "End date must be on or after the start date." |
| Min price (₹) | `type="number"`, `min=0`, `step=0.01`, `inputmode="decimal"` | `minPriceCents` = rupees × 100 (string-based conversion, see `lib/format.ts`) | Max below Min: "Maximum price must be at least the minimum." |
| Max price (₹) | as above | `maxPriceCents` | as above |

- Filters apply on **Search** (form submit, Enter key works in any field), not on every keystroke. This keeps requests predictable and avoids announcing results mid-typing.
- **Search** is the `primary` button; **Clear filters** (`secondary`) resets all fields and returns to `GET /api/events`. Shown only when at least one filter is applied.
- The client checks the two range rules before sending; if the server still returns `VALIDATION_ERROR` (for example `from > to`), `details` are mapped to the matching fields.
- Mobile (below 640 px): the bar is collapsed behind a `Filters` disclosure button showing the number of applied filters ("Filters (2 active)"); styling in [DESIGN-SYSTEM.md 13.17](./DESIGN-SYSTEM.md#1317-feature-compositions-screen-component--spec).

### 5.2 Event card content rules

| Element | Rule |
|---|---|
| Image | `imageUrl` if present; on load error, or when absent, show the category placeholder from [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md). Alt policy in [RESPONSIVE-AND-ACCESSIBILITY.md §4.10](./RESPONSIVE-AND-ACCESSIBILITY.md#410-image-alternative-text). |
| Name | `h2` in display serif; long names wrap to at most 2 lines with ellipsis and the full name in the dialog. |
| Code | Monospace, in the stub next to the price, as returned (already uppercase). |
| Date | `formatDateTime(startsAt)` (§8.3). |
| Price | `formatPrice(ticketPriceCents)`; `0` renders "Free". |
| Seats line | "{seatsAvailable} of {capacity} seats left"; 1–10 left → "Only {n} seats left" (warning colour); `seatsAvailable = 0` → "Sold out". |
| Description | Not on the card; shown in the booking dialog (DEC-003). |

### 5.3 Book button state table

State is computed by the pure function `getBookState(event, now)` (tested first, DEC-042). `now` is the browser clock at render; the server remains authoritative (P2).

| Order checked | Condition | Button label | Enabled | Extra visible text | Test |
|---|---|---|---|---|---|
| 1 | `new Date(startsAt) <= now` | "Started" | No (`disabled`) | — (label is the reason) | RTL: `getByRole('button', { name: 'Started' })` is disabled; also when sold out (DEC-061) |
| 2 | `seatsAvailable === 0` | "Sold out" | No (`disabled`) | Seats line also reads "Sold out" | RTL + Playwright E2E (3), DEC-045 |
| 3 | otherwise | "Book" | Yes | — | RTL: click opens dialog |
| — | Booking request in flight (dialog Confirm button) | "Booking…" | No: `aria-disabled="true"`, `aria-busy="true"` (stays focusable) | — | RTL: clicks ignored while mutation pending |
| — | Events query loading | No button; card skeleton shows a button-shaped block | — | — | RTL: skeleton has `aria-hidden`, region `aria-busy` |

"Started" wins over "Sold out" because it is the more permanent reason (DEC-061). On `/events` a started event can appear only if the page has been open since before `startsAt`; the button state is recomputed each render, and a periodic refetch (staleTime 30 s, refetch on focus) removes it from the list.

### 5.4 Booking dialog

Opened by **Book**. Native `<dialog>` with `showModal()` (DEC-039).

```
+------------------------------------------------+
| Arijit Live            (h2 serif, title)  [ X ] |
| Sun, 14 Mar 2027, 7:30 pm IST · NSCI Dome       |
| Short description text (if any), max ~4 lines   |
|- - - - - - - - - - - - - - - - - - - - - - - - -|
| Tickets                                         |
| [ − ]  [  2  ]  [ + ]     34 seats left         |
| ₹1,499.00 × 2                                   |
| Total                              ₹2,998.00    |
|                                                 |
| [ alert area ]                                  |
|                 [ Cancel ]  [ Confirm booking ] |
+------------------------------------------------+
```

| Element | Rule |
|---|---|
| Tickets input | `type="number"`, `min=1`, `max=seatsAvailable`, `step=1`, `inputmode="numeric"`, default `1`, label "Tickets" (DEC-019: no cap beyond seats available) |
| − / + buttons | Accessible names "Decrease tickets" / "Increase tickets"; − disabled at 1, + disabled at `seatsAvailable` |
| Live total | `ticketPriceCents × tickets`, formatted; region is `aria-live="polite"` so the new total is announced. Display only; the booking response's `totalPriceCents` is what the success state shows |
| Client validation | Not a whole number ≥ 1: "Enter a whole number of tickets, 1 or more." Above seats: "Only {seatsAvailable} seats are left." |
| Confirm | "Confirm booking"; pending: "Booking…" (`aria-disabled`, `aria-busy`). While pending, Escape and Cancel do not close the dialog |
| Cancel / X | Close without booking |

**Booking error mapping (dialog alert, `role="alert"`).**

| Code | Copy | Follow-up |
|---|---|---|
| `INSUFFICIENT_SEATS` | "Not enough seats left for that many tickets. Seat counts have been updated; choose fewer tickets." | Invalidate `['events']`; dialog reads the refreshed `seatsAvailable` and updates `max` (the typed value is not silently changed; it shows the above-max error if needed); if it became 0 the Confirm button is replaced by text "This event just sold out." |
| `EVENT_STARTED` | "This event has already started and can't be booked." | Invalidate `['events']`; Confirm hidden |
| `NOT_FOUND` | "This event is no longer available." | Invalidate `['events']`; Confirm hidden |
| `VALIDATION_ERROR` | `details` message under Tickets | — |
| Network / `INTERNAL_ERROR` | §3.2 | Confirm stays available to retry |

**Success state (same dialog, content replaced).**

```
+------------------------------------------------+
|  (✓ check, animated; static if reduced motion)  |
|  You're booked                       (h2)       |
|  2 tickets · Arijit Live                        |
|  Sun, 14 Mar 2027, 7:30 pm IST · NSCI Dome      |
|- - - - - - - - - - - - - - - - - - - - - - - - -|  ticket stub
|  Total                            ₹2,998.00     |
|  Booked on 11 Dec 2026, 4:05 pm IST             |
|                                                 |
|      [ View my bookings ]   [ Done ]            |
+------------------------------------------------+
```

Values come from the `201` booking response (`tickets`, `totalPriceCents`, `createdAt`, `event`). Focus moves to the "You're booked" heading. "View my bookings" navigates to `/bookings`; "Done" closes and returns focus to the card's Book button. The label is "Total", never "paid", because payments are out of scope (DISCOVERY-LOG Phase A).

### 5.5 Page states

| State | Behaviour | Exact copy |
|---|---|---|
| Loading (first page) | 6 card skeletons in the grid; region `aria-busy="true"`; visually hidden text | "Loading events…" |
| Loading (more) | "Load more events" button in loading state; 3 card skeletons appended | "Loading…" |
| Empty, no filters | `EmptyState` | Title "No upcoming events yet." Body: "New events will appear here as soon as they're announced." (ADMIN also sees a link "Create an event" → `/admin/events`) |
| Empty, with filters | `EmptyState` | Title "No events match these filters." Body: "Try a wider date or price range, or clear the filters." Button "Clear filters" |
| Error (first page) | `ErrorState`, `role="alert"` | "We couldn't load events." + §3.2 reason line + button "Try again" |
| Error (Load more) | Inline under the grid, loaded cards stay | "Couldn't load more events." + "Try again" |
| End of list | Replaces Load more | "That's every upcoming event." |
| Success (booking) | Dialog success state (§5.4); seats on the card refresh after invalidation | — |
| Success (load more) | Polite live region | "{n} more events loaded." |

---

## 6. `/bookings` — My Bookings

**Purpose.** Show every booking the user has made, newest first, with its frozen price and status, and allow cancelling those that are still cancellable.

**User.** Any authenticated user; shows only the caller's bookings (`GET /api/bookings/me`).

**Requirements.** REQ-13, REQ-14, REQ-21, BR-04, BR-05; DEC-014, DEC-018, DEC-021, DEC-032, DEC-057.

**Main actions.** Read bookings; Cancel an eligible booking; confirm or back out.

**Information hierarchy (ordered).**
1. `h1` "My bookings" and count ("5 bookings").
2. Booking cards in API order (newest first), each: event name → status badge → event date/time and venue → tickets × unit price → total (monospace, prominent) → booked-on date → event code → Cancel button or reason text.

**Wireframe, desktop (1024 px+, single column of wide ticket cards, max readable width).**

```
+------------------------------------------------------------------------+
| My bookings                                             5 bookings (h1)|
| +--------------------------------------------------+-------------------+ |
| | Arijit Live                      [Confirmed]     | TOTAL             | |
| | Sun, 14 Mar 2027, 7:30 pm IST · NSCI Dome        | ₹2,998.00         | |
| | 2 tickets × ₹1,499.00          Code ARJ-24       |                   | |
| | Booked 11 Dec 2026, 4:05 pm IST                  | [ Cancel booking ]| |
| +--------------------------------------------------+-------------------+ |
| +--------------------------------------------------+-------------------+ |
| | Stand-up Night        [Cancelled] [Event removed]| TOTAL             | |
| | ...                                              | ₹800.00           | |
| | Cancelled 12 Dec 2026, 9:10 am IST               | (no button)       | |
| +--------------------------------------------------+-------------------+ |
+------------------------------------------------------------------------+
           the right column is the ticket "stub", separated by perforation
```

**Wireframe, mobile (360 px).**

```
+------------------------------+
| My bookings             (h1) |
| 5 bookings                   |
| +--------------------------+ |
| | Arijit Live  [Confirmed] | |
| | Sun, 14 Mar 2027,        | |
| | 7:30 pm IST · NSCI Dome  | |
| | 2 × ₹1,499.00            | |
| | Booked 11 Dec 2026 ...   | |
| |- - - - - - - - - - - - - | |
| | Total        ₹2,998.00   | |
| | [   Cancel booking    ]  | |
| +--------------------------+ |
+------------------------------+
```

**Components.** `BookingCard`, `Badge`, `Button`, `Dialog` (confirmation), `Toast`, `Skeleton`, `EmptyState`, `ErrorState`.

**Data source.** `GET /api/bookings/me` → `{ items }`, query key `['bookings','me']`; not paginated (DEC-024). Cancel: `POST /api/bookings/:id/cancel`, on success invalidate `['bookings','me']` and `['events']`.

### 6.1 Status display

| Booking condition | Badge text | Secondary text |
|---|---|---|
| `status = CONFIRMED`, event upcoming, not deleted | "Confirmed" | — (Cancel booking button shown) |
| `status = CONFIRMED`, `startsAt` passed, not deleted | "Confirmed" | "Event has started" (no Cancel) |
| `status = CONFIRMED`, `event.isDeleted = true` (only possible when a started event was deleted: its bookings stay confirmed, DEC-057) | "Confirmed" + "Event removed" | "Event has started" (no Cancel) |
| `status = CANCELLED`, `event.isDeleted = false` | "Cancelled" | "Cancelled {formatDateTime(cancelledAt)}" |
| `status = CANCELLED`, `event.isDeleted = true` (an upcoming event was deleted, DEC-014, DEC-057) | "Cancelled" + "Event removed" | "Cancelled {formatDateTime(cancelledAt)}" |

Badges always carry text; colour is secondary (WCAG 1.4.1).

### 6.2 Cancel eligibility rule

Implemented as the pure function `canCancel(booking, now)` (tests first, DEC-042):

```ts
canCancel(booking, now) =
  booking.status === 'CONFIRMED' &&
  new Date(booking.event.startsAt) > now &&
  !booking.event.isDeleted
```

Matches BR-05 and DEC-018 (allowed while `now < startsAt`, no buffer). Deleting an upcoming event cancels its confirmed bookings on the server; deleting a started event leaves them confirmed, but they already fail the `startsAt` check (DEC-057). The `isDeleted` check is therefore defensive. When `canCancel` is false, no Cancel button is rendered and the secondary text from §6.1 explains why. The server can still refuse (clock skew, race), which is handled by the error mapping below.

### 6.3 Cancel confirmation

```
+-----------------------------------------------+
| Cancel this booking?                     (h2) |
| 2 tickets for Arijit Live                     |
| Sun, 14 Mar 2027, 7:30 pm IST                 |
| Your seats will be released to other people.  |
| This can't be undone.                         |
| [ alert area ]                                |
|          [ Keep booking ]  [ Cancel booking ] |
+-----------------------------------------------+
```

- Initial focus: **Keep booking** (safe action, P5).
- Confirm button uses the destructive style from [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md); pending label "Cancelling…", disabled, `aria-busy`; Escape ignored while pending.
- Keep booking, Escape or Close: dialog closes and focus is explicitly returned to the card's "Cancel booking" button (P5a, DEC-063).
- Success: dialog closes, toast "Booking cancelled. {n} tickets released." ("1 ticket released." for one; plural helper, §8.1), card updates to Cancelled after refetch. Focus returns to the card's heading (the Cancel button no longer exists).

| Code | Copy (dialog alert) | Follow-up |
|---|---|---|
| `ALREADY_CANCELLED` | "This booking was already cancelled." | Invalidate `['bookings','me']`; button becomes "Close" |
| `EVENT_STARTED` | "This event has started, so the booking can no longer be cancelled." | Invalidate; button becomes "Close" |
| `FORBIDDEN` | "You can only cancel your own bookings." | Close only |
| `NOT_FOUND` | "This booking no longer exists." | Invalidate; "Close" |
| `VALIDATION_ERROR` | "Something went wrong on our side. Try again in a moment." (a malformed id is a client bug, not user-fixable) | — |
| Network / `INTERNAL_ERROR` | §3.2 | Confirm stays to retry |

The card's button is labelled "Cancel booking" (secondary); the confirming button in the dialog is "Cancel booking" in the destructive style.

### 6.4 Page states

| State | Copy / behaviour |
|---|---|
| Loading | 3 booking-card skeletons; visually hidden "Loading your bookings…" |
| Empty | Title "You haven't booked anything yet." Body "Browse upcoming events and book your first seats." Button "Browse events" → `/events` |
| Error | "We couldn't load your bookings." + §3.2 reason + "Try again" |
| Success (cancel) | Toast as above |

---

## 7. `/admin/events` — Manage events

**Purpose.** Let the admin create, edit and delete events and add seats, including viewing past events (DEC-021).

**User.** ADMIN only (`RequireAdmin`). A USER navigating here is redirected to `/events`.

**Requirements.** REQ-06, REQ-09, REQ-10, REQ-12, REQ-22, BR-01; DEC-012, DEC-013, DEC-014, DEC-020, DEC-021, DEC-055, DEC-057, DEC-058.

**Main actions.** New event; Edit; Add seats; Delete; Load more.

**Information hierarchy (ordered).**
1. `h1` "Manage events", count ("30 events, including past"), primary button **New event**.
2. Table: Name (with code beneath, monospace; the row header) → Starts (date/time) → Category → Price → Seats ("34 / 200") → Status → Actions.
3. Load more.

**Wireframe, desktop (1024 px+).**

```
+-------------------------------------------------------------------------------------+
| Manage events                                                       [ + New event ] |
| 30 events, including past                                                           |
| +---------------------------------------------------------------------------------+ |
| | Name / Code        | Starts              | Category | Price     | Seats   | Status   | Actions                     | |
| |--------------------+---------------------+----------+-----------+---------+----------+-----------------------------| |
| | Tech Summit        | 2 Dec 2026, 6:00 pm | Conf.    | ₹2,500.00 | 0 / 300 | Started  | Started events can't be     | |
| | TSM-26             |   IST               |          |           |         |          | edited.          [Delete]   | |
| | Arijit Live        | 14 Mar 2027, 7:30 pm| Concert  | ₹1,499.00 | 34 / 200| Upcoming | [Edit] [Add seats] [Delete] | |
| | ARJ-24             |   IST               |          |           |         |          |                             | |
| | Derby Final        | 20 Apr 2027, ...    | Sports   | ₹900.00   | 0 / 500 | Sold out | [Edit] [Add seats] [Delete] | |
| +---------------------------------------------------------------------------------+ |
|                              [ Load more events ]                                   |
+-------------------------------------------------------------------------------------+
```

**Wireframe, mobile (360 px): stacked rows.**

```
+------------------------------+
| Manage events           (h1) |
| [      + New event        ]  |
| +--------------------------+ |
| | Arijit Live              | |
| | Code      ARJ-24         | |
| | Starts    14 Mar 2027,   | |
| |           7:30 pm IST    | |
| | Category  Concert        | |
| | Price     ₹1,499.00      | |
| | Seats     34 / 200       | |
| | Status    Upcoming       | |
| | [Edit] [Add seats]       | |
| | [Delete]                 | |
| +--------------------------+ |
+------------------------------+
```

Stacked-row technique and its accessibility handling: [RESPONSIVE-AND-ACCESSIBILITY.md §2.4](./RESPONSIVE-AND-ACCESSIBILITY.md#24-admin-table-on-mobile).

**Components.** `AdminEventTable`, `EventFormDialog` (create and edit), `AddSeatsDialog`, `DeleteEventDialog` (built from `Dialog`), `Badge`, `Button`, `Input`, `Select`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`.

**Data source.**

| Data | Endpoint | Query key | Invalidates on success |
|---|---|---|---|
| Table | `GET /api/events?includePast=true&page=n&pageSize=50` (50 is the maximum, DEC-058) | `['events', { includePast: true }]` (`useInfiniteQuery`) | — |
| Create | `POST /api/events` | mutation | `['events']` |
| Edit | `PUT /api/events/:id` | mutation | `['events']` |
| Add seats | `POST /api/events/:id/add-seats` `{ seats }` | mutation | `['events']` |
| Delete | `DELETE /api/events/:id` → 204 | mutation | `['events']`, `['bookings','me']` (DEC-061; the admin's own bookings for an upcoming event are cancelled too, DEC-014, DEC-057) |

**Row status and actions.**

| Condition | Status text | Actions available |
|---|---|---|
| `startsAt <= now` | "Started" | Delete only, with text "Started events can't be edited." (DEC-020); Edit and Add seats are not rendered |
| upcoming, `seatsAvailable = 0` | "Sold out" | Edit, Add seats, Delete |
| upcoming | "Upcoming" | Edit, Add seats, Delete |

Action buttons have accessible names that include the event name, for example "Edit Arijit Live" (visible label "Edit", the name added with visually hidden text).

### 7.1 Create / edit event dialog

```
+--------------------------------------------------------+
| New event / Edit event                            [X]  |
| Code *          [ARJ-24______]  3–20 letters, digits, hyphen |
| Name *          [_____________________________]        |
| Venue *         [_____________________________]        |
| Category *      [Concert           v]                  |
| Starts at *     [14/03/2027, 19:30]  Your time zone: IST|
| Ticket price ₹ *[1499.00]                              |
| Capacity *      [200]          (create only)           |
| Image URL       [https://…____________________]        |
| Description     [                              ] 0/2000|
| [ form alert ]                                         |
|                        [ Cancel ]  [ Create event ]    |
+--------------------------------------------------------+
```

| Field | Input | HTML attributes | Client message | Sent as |
|---|---|---|---|---|
| Code | text, uppercase display | `required`, `minLength=3`, `maxLength=20`, `pattern="[A-Za-z0-9-]{3,20}"`, `autocapitalize="characters"` | "Use 3 to 20 letters, digits or hyphens." | `code` (trimmed; server uppercases) |
| Name | text | `required`, `maxLength=120` | "Enter the event name (up to 120 characters)." | `name` |
| Venue | text | `required`, `maxLength=120` | "Enter the venue (up to 120 characters)." | `venue` |
| Category | select | `required` | "Choose a category." | enum value |
| Starts at | `datetime-local` | `required`, `min` = now (local) | "Choose a date and time in the future." | `new Date(value).toISOString()` |
| Ticket price (₹) | number | `required`, `min=0`, `max=100000`, `step=0.01` | "Enter a price from ₹0 to ₹1,00,000." | `ticketPriceCents` (integer paise) |
| Capacity (create only) | number | `required`, `min=1`, `max=100000`, `step=1` | "Enter a whole number from 1 to 100,000." | `capacity` |
| Image URL | `type="url"` | `maxLength=2048`, `pattern="https?://.+"` | "Enter a full web address starting with http:// or https://." | `imageUrl`: omitted when empty on create; on edit always sent, `null` when empty |
| Description | textarea | `maxLength=2000`, live counter "{n}/2000" | — | `description`: omitted when empty on create; on edit always sent, `null` when empty |

- Edit mode pre-fills from the row's event; `startsAt` is converted to local `datetime-local` format. Capacity is shown as read-only text, "Capacity 200. Use Add seats to increase it." (DEC-013); the PUT body never includes `capacity` or `seatsAvailable` (strict schema → 400).
- PUT is a full replacement (DEC-058): the edit form sends every detail field (`code`, `name`, `venue`, `category`, `startsAt`, `ticketPriceCents`, `description`, `imageUrl`). An omitted or `null` `description`/`imageUrl` clears the stored value, so the form must send the pre-filled values unchanged to keep them, and `null` only when the admin has emptied the field.
- `min` on Starts at is applied on create, and on edit only if the value is changed (DEC-020: a future time is required only when `startsAt` changes).
- Submit labels: "Create event" / "Save changes"; pending "Saving…".
- Success: dialog closes, toast "Event created." / "Changes saved."; focus returns to New event / the row's Edit button.

| Code | Where | Copy |
|---|---|---|
| `EVENT_CODE_TAKEN` | Code field | "This event code is already in use. Choose another." |
| `VALIDATION_ERROR` | Fields via `details[].field` (`ticketPriceCents` → Ticket price field) | Server `details[].message`; unmatched fields → form alert "Some fields need attention." |
| `EVENT_STARTED` (edit) | Form alert | "This event has started and can no longer be changed." Then invalidate `['events']` |
| `NOT_FOUND` (edit) | Form alert | "This event no longer exists. It may have been deleted." Then invalidate |
| `FORBIDDEN` | Form alert | §3.2 |
| Network / `INTERNAL_ERROR` | Form alert | §3.2 |

### 7.2 Add seats dialog

```
+--------------------------------------------+
| Add seats                             (h2) |
| Arijit Live · ARJ-24                       |
| Currently 34 of 200 seats available        |
| Seats to add * [ 50 ]                      |
| New totals: 84 of 250                      |  aria-live="polite"
| [ alert ]                                  |
|               [ Cancel ]  [ Add seats ]    |
+--------------------------------------------+
```

- Input: `type="number"`, `required`, `min=1`, `max` = 100,000 − current `capacity`, `step=1`. Total capacity can never exceed 100,000 (DEC-055). Messages: below 1 or not whole → "Enter a whole number of seats, 1 or more."; above max → "Capacity can't exceed 100,000. You can add up to {100000 − capacity} seats." If capacity is already 100,000, the input is replaced by that text with 0 and the Add seats button is not rendered.
- Preview is display only; the 200 response's event replaces it.
- Success toast: "Added {seats} seats to {name}." On close (success, Cancel or Escape) focus is explicitly returned to the row's Add seats button (P5a, DEC-063).
- Errors: `EVENT_STARTED` "This event has started and can no longer be changed."; `NOT_FOUND` "This event no longer exists. It may have been deleted."; `VALIDATION_ERROR` (including the server's capacity-ceiling 400, DEC-055) shown under the Seats field from `details`, else the ceiling copy above; both 409/404 invalidate `['events']`.

### 7.3 Delete confirmation

```
+------------------------------------------------+
| Delete "Arijit Live"?                     (h2) |
| The event will be removed from the event list  |
| and search. All confirmed bookings for it will |
| be cancelled; their seats are not restored.    |
| This can't be undone from the app.             |
|   (started event: second sentence replaced by  |
|    "Its bookings are kept as history.")        |
| [ alert ]                                      |
|            [ Keep event ]  [ Delete event ]    |
+------------------------------------------------+
```

- Initial focus: **Keep event**. Destructive style on **Delete event**; pending "Deleting…".
- Success (204): toast "Event deleted. Its confirmed bookings were cancelled." (upcoming event) or "Event deleted. Its bookings are kept as history." (started event, DEC-057); focus moves to the `h1` (the row is gone).
- `NOT_FOUND`: "This event was already deleted." then invalidate and close on "Close".
- Keep event or Escape: focus is explicitly returned to the row's Delete button (P5a, DEC-063).
- Deleting a started event is allowed (DEC-020); its bookings stay CONFIRMED (not cancellable, shown with "Event removed" in My Bookings), so the dialog and toast copy differ as above (DEC-057).

### 7.4 Page states

| State | Copy / behaviour |
|---|---|
| Loading | Table skeleton: header + 6 rows; visually hidden "Loading events…" |
| Loading (more) | "Load more events" button in loading state |
| Empty | "No events yet." Body "Create your first event to open bookings." Button "New event" |
| Error | "We couldn't load events." + §3.2 reason + "Try again"; `FORBIDDEN` shows §3.2 permission copy instead |
| End of list | "All events are shown." |

---

## 8. UX copy guidelines

### 8.1 Tone

| Rule | Do | Don't |
|---|---|---|
| Plain, direct, second person | "You're booked" | "Booking transaction completed successfully" |
| Sentence case for headings and buttons | "Cancel booking" | "Cancel Booking" |
| Buttons say the action, with the object when ambiguous | "Delete event", "Add seats" | "OK", "Submit", "Yes" |
| Errors: what happened + what to do next | "Not enough seats left… choose fewer tickets." | "Error 409" |
| No blame, no exclamation marks in errors | "Enter a valid email address." | "Invalid input!" |
| No raw codes, ids or stack text in UI | — | "INSUFFICIENT_SEATS" |
| One verb per concept | Log in / Log out / Create an account / Book / Cancel booking / Delete event | Mixing "Sign in" and "Log in" |
| Plurals correct | "1 ticket", "2 tickets" via `Intl.PluralRules` or a two-form helper | "2 ticket(s)" |
| Ellipsis for in-progress labels | "Booking…" | "Booking..." |

### 8.2 Money (INR)

- All amounts are integer paise from the API (DEC-015). Format once, in `lib/format.ts`:

```ts
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const formatPrice = (paise: number) => (paise === 0 ? 'Free' : inr.format(paise / 100));
// 149900 → "₹1,499.00"; 10000000 → "₹1,00,000.00" (Indian digit grouping)
```

- Prices render in the monospace face ([DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md)).
- Rupee inputs are converted to paise with string arithmetic (split on ".", pad to 2 decimals) rather than `Math.round(x * 100)` on floats, so "0.29" becomes `29`, not `28.999…`.

### 8.3 Dates and times

- Stored and sent as UTC ISO 8601; displayed in the browser's locale and time zone (DEC-017), always with a time-zone abbreviation so a user travelling, or a reviewer in another zone, is never misled.

```ts
const dateTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
// en-IN, Asia/Kolkata: "Sun, 14 Mar 2027, 7:30 pm IST"
```

- `dateStyle`/`timeStyle` must not be combined with `timeZoneName` (the `Intl` constructor throws), hence the explicit fields.
- Some locales produce an offset instead of an abbreviation (for example "GMT+5:30"); that is acceptable.
- The `datetime-local` input on the admin form shows a hint "Your time zone: {abbr}" derived from the same formatter.
- Tests fix the zone (`TZ=Asia/Kolkata` for Vitest, `timezoneId` and `locale` in Playwright config) so expected strings are stable; see [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md).

### 8.4 Numbers

- Seat counts use `Intl.NumberFormat('en-IN')` ("1,00,000"), consistent with prices.

---

## Open points

1. **Clearing optional fields on edit.** Resolved by DEC-058 (PUT is a full replacement; the edit form always sends `description` and `imageUrl`, `null` when empty, §7.1).
2. **Server validation message wording.** Resolved: the API writes user-facing field messages in its Zod schemas ([API-SPECIFICATION.md §2.3](../03-backend/API-SPECIFICATION.md#23-validation-error-example)), and DEC-063 item 8 makes the UI's own code-mapped copy primary with the server `message` as fallback only.
3. **Product name.** Resolved by DEC-068: "Box Office".
