# Frontend Architecture

Structure and runtime design of the React SPA. This document absorbs the former ROUTING-AND-NAVIGATION and COMPONENT-INVENTORY documents.

| Related document | What it owns |
|---|---|
| [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md) | What each screen shows, states, copy, error messages |
| [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | Visual tokens and component styling |
| [RESPONSIVE-AND-ACCESSIBILITY.md](./RESPONSIVE-AND-ACCESSIBILITY.md) | Breakpoints, WCAG 2.2 AA checklist |
| [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md) | Endpoints, shapes, error envelope |
| [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md) | JWT, CORS, rate limit |
| [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md) | Test levels, tooling, E2E flows |

**Stack (DEC-010, REQ-16).** React + Vite + TypeScript (`strict`, DEC-048) + Tailwind CSS, React Router, TanStack Query. No global state library, no component library, no form library, no animation library (DEC-037, DEC-038, DEC-040). Small additions approved in DEC-061: `lucide-react` (icons), `@fontsource-variable/besley`, `@fontsource-variable/schibsted-grotesk`, `@fontsource-variable/red-hat-mono` (self-hosted fonts), and `@axe-core/playwright` (dev dependency for E2E accessibility checks).

---

## 1. Folder structure

Follows the repository layout and DEC-038 (feature folders + small shared UI kit).

```
frontend/
├── index.html
├── vite.config.ts               # dev proxy /api → backend (§10)
├── .env.example                 # VITE_API_URL= (DEC-060)
├── e2e/                         # Playwright specs (DEC-045)
│   ├── book-and-cancel.spec.ts
│   ├── admin-event-lifecycle.spec.ts
│   └── sold-out.spec.ts
└── src/
    ├── main.tsx                 # QueryClientProvider, BrowserRouter, AuthProvider, ToastProvider
    ├── App.tsx                  # renders <AppRoutes />
    ├── routes.tsx               # route table (§2)
    ├── lib/
    │   ├── api.ts               # fetch wrapper, ApiError, NetworkError (§5)
    │   └── format.ts            # formatPrice, formatDateTime, rupeesToPaise, toDateTimeLocal
    ├── auth/
    │   ├── AuthContext.tsx      # AuthProvider, useAuth (§4)
    │   ├── RequireAuth.tsx
    │   └── RequireAdmin.tsx
    ├── components/
    │   ├── AppLayout.tsx        # header, nav, <main>, <Outlet />
    │   ├── EmptyState.tsx
    │   ├── ErrorState.tsx
    │   └── ui/                  # Button, Input, Select, Dialog, Badge, Toast, Skeleton (DEC-038)
    ├── features/
    │   ├── auth/                # LoginPage, AuthForm
    │   ├── events/              # EventsPage, EventFilters, EventCard, BookButton, BookingDialog,
    │   │                        # bookState.ts, useEvents.ts, useBookEvent.ts
    │   ├── bookings/            # BookingsPage, BookingCard, CancelBookingDialog,
    │   │                        # cancelEligibility.ts, useMyBookings.ts, useCancelBooking.ts
    │   └── admin/               # AdminEventsPage, AdminEventTable, EventFormDialog, AddSeatsDialog,
    │                            # DeleteEventDialog, useAdminEvents.ts, useEventMutations.ts
    └── test/
        ├── setup.ts                  # Vitest setup: jest-dom matchers, <dialog> polyfill if jsdom lacks it (DEC-061)
        └── renderWithProviders.tsx   # RTL helper: fresh QueryClient, MemoryRouter, AuthProvider
```

Rules:

- A feature folder may import from `lib/`, `auth/` and `components/`, never from another feature. The single exception is the `/events` empty state linking to `/admin/events` by URL, which needs no import.
- API calls live only in the feature `use*.ts` hooks, which call `lib/api.ts`. Components never call `fetch`.
- Business-state logic that the UI predicts (`getBookState`, `canCancel`) lives in plain `.ts` files so it is tested without rendering (DEC-042).
- Component tests sit next to the component (`EventCard.test.tsx`).

---

## 2. Routing table

React Router (`createBrowserRouter` or `<Routes>`; either is fine). DEC-041.

| Path | Element | Guard | Redirect rules |
|---|---|---|---|
| `/login` | `LoginPage` | none | Already authenticated → `/events` (replace). Reads `?mode=register` for the register form. |
| `/` | — | — | → `/events` (replace) |
| `/events` | `AppLayout` → `EventsPage` | `RequireAuth` | — |
| `/bookings` | `AppLayout` → `BookingsPage` | `RequireAuth` | — |
| `/admin/events` | `AppLayout` → `AdminEventsPage` | `RequireAuth` + `RequireAdmin` | USER → `/events` (replace) |
| `*` | — | — | → `/` (which resolves to `/events`, or `/login` through `RequireAuth`) |

```tsx
// routes.tsx (sketch)
<Routes>
  <Route path="/login" element={<LoginPage />} />
  <Route element={<RequireAuth />}>
    <Route element={<AppLayout />}>
      <Route path="/" element={<Navigate to="/events" replace />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/bookings" element={<BookingsPage />} />
      <Route element={<RequireAdmin />}>
        <Route path="/admin/events" element={<AdminEventsPage />} />
      </Route>
    </Route>
  </Route>
  <Route path="*" element={<Navigate to="/" replace />} />
</Routes>
```

```mermaid
flowchart TD
  A[Navigate to path] --> B{Path is /login?}
  B -- yes --> C{Token in AuthContext?}
  C -- yes --> E[/events/]
  C -- no --> L[LoginPage]
  B -- no --> D{RequireAuth: token?}
  D -- no --> L2[/login with state.from = requested location/]
  D -- yes --> F{Admin route?}
  F -- no --> P[Render page]
  F -- yes --> G{user.role === 'ADMIN'?}
  G -- yes --> P
  G -- no --> E
```

- `RequireAuth` saves the requested location in `state.from`; after login the user returns there (only same-app paths, since it is router state, not a query string).
- Guards are UX only. Authorisation is enforced by the API (DEC-029); a stale stored role that still says `ADMIN` gets `403 FORBIDDEN` from the API and sees the permission message from [SCREEN-SPECIFICATIONS.md §3.2](./SCREEN-SPECIFICATIONS.md#32-global-feedback).
- Page titles: each route sets `document.title` ("Upcoming events · Box Office", "My bookings · Box Office", "Manage events · Box Office", "Log in · Box Office"; "Box Office" is the product name, DEC-068) so screen reader users and browser history distinguish pages (WCAG 2.4.2).

---

## 3. Navigation bar per role

Rendered by `AppLayout` inside `<header>`; links are `NavLink`, which sets `aria-current="page"` on the active link.

| Role | Links (in order) | Right side |
|---|---|---|
| Visitor | none (no app shell on `/login`) | — |
| USER | Events (`/events`), My bookings (`/bookings`) | `{user.name}`, **Log out** button |
| ADMIN | Events, My bookings, Manage events (`/admin/events`) | `{user.name}` + "Admin" label, **Log out** |

- Below 1024 px (`lg`) the links, user name and Log out move behind a `Menu` button (`aria-expanded`, `aria-controls`); the menu closes on navigation and on Escape, returning focus to the button.
- Log out is a `<button>`, not a link: it calls `logout()` (§4) and navigates to `/login`. No API call exists or is needed (JWT is stateless, DEC-009).
- A "Skip to main content" link is the first focusable element.

---

## 4. AuthContext design

One context, no global store (DEC-010). Token and user come only from login/register responses; there is no `/api/auth/me` (DEC-026).

| Item | Design |
|---|---|
| State | `{ token: string \| null; user: { id, name, email, role: 'USER' \| 'ADMIN' } \| null }` |
| Derived | `isAuthenticated = token !== null`, `isAdmin = user?.role === 'ADMIN'` |
| localStorage keys | `auth.token` (raw JWT string), `auth.user` (JSON of the `user` shape) (DEC-061) |
| `login(token, user)` | Writes both keys, sets state. Used by both login and register (DEC-025 auto-login) |
| `logout(reason?)` | Removes both keys, sets state to nulls, `queryClient.clear()` so no previous user's bookings remain in cache, navigates to `/login` with `state.reason` (`'expired'` shows the session-ended notice) |
| Register/login calls | Made by `AuthForm` through `lib/api.ts`; on success it calls `login()` |

**Hydration on load.** State is initialised synchronously in the `useState` initialiser from localStorage, so guards never see a "logged out" first render and there is no loading flash:

```ts
function readStoredAuth(): AuthState {
  const token = localStorage.getItem('auth.token');
  const rawUser = localStorage.getItem('auth.user');
  if (!token || !rawUser) return { token: null, user: null };
  try {
    const user = JSON.parse(rawUser);
    if (typeof user?.id === 'string' && (user.role === 'USER' || user.role === 'ADMIN')) {
      return { token, user };
    }
  } catch { /* fall through */ }
  localStorage.removeItem('auth.token');
  localStorage.removeItem('auth.user');
  return { token: null, user: null };
}
```

- The token is not decoded or expiry-checked on the client. An expired token is detected by the first API call (401) and handled globally (§5). This avoids duplicating JWT logic and keeps the server the only judge (DEC-029).
- Cross-tab: a `storage` event listener calls `logout()` when `auth.token` is removed in another tab, so logging out in one tab logs out all.
- `AuthProvider` registers the global unauthenticated handler with `lib/api.ts` on mount: `setOnUnauthenticated(() => logout('expired'))`.

Security trade-off (token readable by scripts) is accepted in DEC-009; mitigations (no `dangerouslySetInnerHTML`, helmet headers) are in [AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md).

---

## 5. `lib/api.ts` contract

The only module that calls `fetch`.

| Concern | Contract |
|---|---|
| Base URL | `` `${import.meta.env.VITE_API_URL ?? ''}/api` `` — empty in dev (Vite proxy, §10), API origin in a deployed build |
| Headers | `Accept: application/json`; `Content-Type: application/json` when a body is sent; `Authorization: Bearer <token>` when `auth.token` exists |
| Body | `JSON.stringify(body)`; camelCase as the API expects |
| Success | 2xx: parse JSON; `204` returns `undefined` |
| Error envelope | Non-2xx with `{ error: { code, message, details? } }` → throw `ApiError` |
| Unparseable error | Non-2xx without the envelope (for example a proxy 502 HTML page) → `ApiError` with `code: 'INTERNAL_ERROR'`, generic message |
| Network failure | `fetch` rejects → throw `NetworkError` (a separate class, not an API code) |
| Error copy | Screens never render `ApiError.message` directly. They look up their own copy by `code` (the code→message map in [SCREEN-SPECIFICATIONS.md §3.3](./SCREEN-SPECIFICATIONS.md#33-canonical-error-code--message-map) plus per-screen overrides); the server `message` is used only as a fallback for an unmapped code (DEC-063) |
| 401 handling | If `status === 401` **and** the path does not start with `/auth/`, call the registered `onUnauthenticated` handler, then throw. Login/register 401s are form errors, not session expiry (DEC-060) |

```ts
export type ApiErrorCode =
  | 'VALIDATION_ERROR' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND'
  | 'EVENT_CODE_TAKEN' | 'EMAIL_TAKEN' | 'INSUFFICIENT_SEATS' | 'EVENT_STARTED'
  | 'ALREADY_CANCELLED' | 'RATE_LIMITED' | 'INTERNAL_ERROR';

export interface FieldIssue { field: string; message: string }

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly details: FieldIssue[] = [],
  ) { super(message); }
}

export class NetworkError extends Error {}

export function setOnUnauthenticated(handler: () => void): void;

export function apiRequest<T>(
  path: string,                       // e.g. '/events/search?name=live'
  options?: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal },
): Promise<T>;

/** Turns VALIDATION_ERROR details into { field: message } for forms (first message per field). */
export function fieldErrors(error: unknown): Record<string, string>;
```

Typed endpoint helpers live in the feature hooks (for example `useBookEvent` calls `apiRequest<Booking>(`/events/${id}/book`, { method: 'POST', body: { tickets } })`). Response types (`User`, `Event`, `Booking`, `Page<T>`) are declared once in `lib/api.ts` from the shapes in [API-SPECIFICATION.md](../03-backend/API-SPECIFICATION.md); there is no shared package with the backend (DEC-011).

Query-string building omits `undefined` and empty-string values and uses `URLSearchParams`, so user input is always encoded. Because list and search query schemas are strict (DEC-058), only documented parameters are sent and `pageSize` is never above 50 (12 on `/events`, 50 on `/admin/events`). Nothing personal goes in query strings; filters are event attributes only.

---

## 6. TanStack Query

### 6.1 Client defaults

```ts
new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,              // seat counts change; 30 s balances freshness and requests
      refetchOnWindowFocus: true,     // returning to the tab shows current seats
      retry: (count, err) =>
        !(err instanceof ApiError && err.status < 500) && count < 1,  // retry once on 5xx/network only
    },
    mutations: { retry: false },      // never auto-repeat a booking or cancellation
  },
});
```

### 6.2 Query keys

| Key | Endpoint | Hook | Used by |
|---|---|---|---|
| `['events', {}]` | `GET /api/events?page&pageSize=12` | `useEvents(filters)` (`useInfiniteQuery`) | `/events`, no filters |
| `['events', filters]` | `GET /api/events/search?…&page&pageSize=12` | `useEvents(filters)` | `/events`, any filter set |
| `['events', { includePast: true }]` | `GET /api/events?includePast=true&page&pageSize=50` | `useAdminEvents()` (`useInfiniteQuery`) | `/admin/events` |
| `['bookings', 'me']` | `GET /api/bookings/me` | `useMyBookings()` | `/bookings` |

`filters` is a normalised object (trimmed strings, empty values removed, prices already in paise, dates already ISO: local start/end of day converted to UTC, DEC-061) so equal filters always produce equal keys. `useEvents` calls `/api/events` when `filters` is empty and `/api/events/search` when any filter is set (DEC-061). `getNextPageParam: (last) => last.page * last.pageSize < last.total ? last.page + 1 : undefined`.

### 6.3 Invalidation after each mutation

| Mutation | Endpoint | Invalidate | Why |
|---|---|---|---|
| Book | `POST /api/events/:id/book` | `['events']`, `['bookings','me']` | Seats dropped; new booking exists (DEC-041) |
| Cancel booking | `POST /api/bookings/:id/cancel` | `['bookings','me']`, `['events']` | Status changed; seats restored |
| Create event | `POST /api/events` | `['events']` | New row/card |
| Update event | `PUT /api/events/:id` | `['events']` | Details changed |
| Add seats | `POST /api/events/:id/add-seats` | `['events']` | Capacity and seats changed |
| Delete event | `DELETE /api/events/:id` | `['events']`, `['bookings','me']` (DEC-061) | Event gone and bookings now show `event.isDeleted`; for an upcoming event its confirmed bookings (possibly the admin's own) are cancelled, for a started event they stay confirmed (DEC-014, DEC-057) |
| Any mutation failing with 404 or 409 | — | Same keys as its success | The UI's picture was stale; refetch the server's truth |

`invalidateQueries({ queryKey: ['events'] })` matches every key starting with `'events'`, covering user and admin lists.

### 6.4 Optimistic updates: none

Not used anywhere. Reasons:

- Booking success depends on concurrent requests from other users; the server's conditional update is the only correct answer (DEC-008). An optimistic seat decrement would show wrong numbers and then jump back on 409.
- The booking success state must show the server's frozen `totalPriceCents` and `createdAt` (BR-04), which only exist after the response.
- Every mutation completes in one request against a local or nearby API; a short "Booking…" / "Saving…" pending state is honest and simple.

---

## 7. Forms (DEC-040)

Four forms: login/register, filters, event create/edit, add seats (plus the ticket input in the booking dialog). All follow one pattern.

| Step | Mechanism |
|---|---|
| State | Controlled inputs, one `useState` object per form |
| Client rules | HTML attributes (`required`, `min`, `max`, `minLength`, `maxLength`, `pattern`, `type`) as the single declaration of client rules |
| Message rendering | `<form noValidate>`; on submit, read each control's `validity` (Constraint Validation API) and map `valueMissing`, `typeMismatch`, `tooShort`, `rangeUnderflow`, `patternMismatch`, … to the per-field copy in [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md). Native browser bubbles are not used (inconsistent styling, not announced reliably) |
| Cross-field rules | Small functions in the form (From ≤ To, Min ≤ Max price) |
| Submit with errors | No request; focus the first invalid field |
| Server errors | `VALIDATION_ERROR` → `fieldErrors(err)` → shown under matching fields; any other code → form-level alert using the code→message map, with the server `message` only as a fallback for an unmapped code (DEC-063) |
| Clearing | A field's error clears when that field changes; the form alert clears on next submit |

**Field-name mapping (server `details[].field` → input).** Inputs are named after API fields so most map 1:1.

| `details[].field` | Input |
|---|---|
| `name`, `email`, `password` | Register/login fields |
| `code`, `name`, `venue`, `category`, `startsAt`, `description`, `imageUrl`, `capacity` | Event form fields of the same name |
| `ticketPriceCents` | "Ticket price (₹)" input (user types rupees) |
| `tickets` | Booking dialog Tickets input |
| `seats` | Add seats input |
| `name`, `venue`, `category`, `from`, `to`, `minPriceCents`, `maxPriceCents` | Filter fields (price fields typed in rupees) |
| anything else | Form-level alert "Some fields need attention." plus the server message |

The server is the source of truth (DEC-011); client rules exist to save a round trip and give faster messages, and a mismatch is resolved in favour of the server.

---

## 8. Component inventory

Kept deliberately small. A component exists only if it is reused or holds logic worth testing on its own.

### 8.1 Shared UI primitives (`components/ui`, DEC-038)

| Component | Responsibility | Props sketch | Used by | Tests | Why it exists |
|---|---|---|---|---|---|
| `Button` | Native `<button>` with variants and pending state | `variant: 'primary' \| 'secondary' \| 'danger' \| 'ghost'`, `pending?: boolean`, `pendingLabel?`, native button props | All screens | RTL: disabled + `aria-busy` when pending | One button vocabulary across screens |
| `Input` | Label + input + hint + error wiring (`aria-invalid`, `aria-describedby`) | `label`, `name`, `hint?`, `error?`, native input props | All forms | RTL: error text linked via `aria-describedby` | Guarantees every field is labelled and errors are announced |
| `Select` | Same as `Input` for `<select>` | `label`, `name`, `options: {value,label}[]`, `error?` | Filters, event form | RTL: label association | Same reason as `Input` |
| `Dialog` | Wraps native `<dialog>` + `showModal()`; title, body, actions; initial focus; blocks close while busy. Records `document.activeElement` when it opens and, after `dialog.close()`, explicitly calls `focus()` on it, or on `returnFocusRef` when the trigger no longer exists (DEC-063; fallbacks in RESPONSIVE-AND-ACCESSIBILITY §4.6) | `open`, `onClose`, `title`, `initialFocusRef?`, `returnFocusRef?`, `busy?`, `children`, `actions` | Booking, cancel, event form, add seats, delete | RTL: `getByRole('dialog', { name })`; Escape closes unless busy; after close `document.activeElement` is the trigger | DEC-039, DEC-063; focus rules in one place |
| `Badge` | Text badge for category and status | `variant: 'category' \| 'confirmed' \| 'cancelled' \| 'soldOut' \| 'started' \| 'upcoming' \| 'eventRemoved'`, `category?`, `children` (text required); styles in [DESIGN-SYSTEM.md 13.9](./DESIGN-SYSTEM.md#139-badge-componentsuibadge) | Cards, table, bookings | RTL: text present | Status never by colour alone |
| `Toast` | `ToastProvider` + `useToast().show(message)`; `role="status"` region; success-only, no buttons | `message`, `duration` (default 5 s) | Success messages | RTL: `getByRole('status')` contains text | Transient success feedback (DEC-037) |
| `Skeleton` | Placeholder block, `aria-hidden` | `className` for shape | Loading states | Snapshot not needed; covered by page tests | Layout-matching loading (DEC-036) |

### 8.2 Shared app components (`components/`)

| Component | Responsibility | Props sketch | Used by | Tests | Why it exists |
|---|---|---|---|---|---|
| `AppLayout` | Skip link, header, nav per role, `<main id="main">`, `<Outlet/>` | none (reads `useAuth`) | All authenticated routes | RTL: "Manage events" link only for ADMIN; Log out calls `logout` | Nav rules in one place |
| `EmptyState` | Title, body, optional action | `title`, `body`, `action?` | 3 screens | via page tests | Same empty pattern on 3 screens |
| `ErrorState` | `role="alert"` message from an error + Try again | `title`, `error`, `onRetry` | 3 screens | RTL: Try again calls `refetch` | Same error pattern; maps `ApiError`/`NetworkError` to copy |

### 8.3 Auth (`auth/`, `features/auth`)

| Component | Responsibility | Props sketch | Used by | Tests |
|---|---|---|---|---|
| `AuthProvider` / `useAuth` | §4 | `children` | `main.tsx` | Hydration from localStorage; malformed user cleared; logout clears keys and cache |
| `RequireAuth`, `RequireAdmin` | Route guards (§2) | none | `routes.tsx` | RTL with `MemoryRouter`: redirects |
| `LoginPage` | Poster layout, mode from `?mode=` | none | `/login` | via `AuthForm` tests |
| `AuthForm` | Login/register form, submit, error mapping | `mode: 'login' \| 'register'`, `onModeChange` | `LoginPage` | Generic 401 message; `EMAIL_TAKEN` under Email; success calls `login` and navigates |

### 8.4 Events (`features/events`)

| Component / module | Responsibility | Props sketch | Used by | Tests |
|---|---|---|---|---|
| `getBookState` (`bookState.ts`) | `(event, now) → 'BOOKABLE' \| 'SOLD_OUT' \| 'STARTED'` | pure | `BookButton` | **Tests first** (DEC-042): every row of the Book-button table incl. started + sold out |
| `EventsPage` | Query, filters state, grid, Load more, dialog host | none | `/events` | Loading/empty/error; Load more appends |
| `EventFilters` | Filter form, normalises to `filters` | `value`, `onSubmit`, `onClear` | `EventsPage` | From > To and Min > Max client errors; empty values omitted |
| `EventCard` | Card content + `BookButton` | `event`, `onBook(event)` | `EventsPage` | Price/date formatting; placeholder on missing/broken image |
| `BookButton` | Label/disabled from `getBookState` | `event`, `now?`, `onClick` | `EventCard` | **Tests first**: "Book" / "Sold out" / "Started" |
| `BookingDialog` | Ticket stepper, live total, submit, error mapping, success state | `event`, `open`, `onClose` | `EventsPage` | **Tests first**: min/max clamp, total, 409 messages, success shows response total |

### 8.5 Bookings (`features/bookings`)

| Component / module | Responsibility | Props sketch | Used by | Tests |
|---|---|---|---|---|
| `canCancel` (`cancelEligibility.ts`) | Eligibility rule | pure `(booking, now) → boolean` | `BookingCard` | **Tests first**: confirmed/upcoming → true; cancelled, started, deleted, exactly-at-start, confirmed on a deleted started event (DEC-057) → false |
| `BookingsPage` | Query, list, dialog host | none | `/bookings` | States |
| `BookingCard` | Ticket-stub card, status badges, Cancel or reason text | `booking`, `onCancel(booking)` | `BookingsPage` | Cancel shown only when `canCancel`; "Event removed" badge when `event.isDeleted` |
| `CancelBookingDialog` | Confirmation + mutation + error mapping | `booking`, `open`, `onClose` | `BookingsPage` | Initial focus on "Keep booking"; `ALREADY_CANCELLED` copy |

### 8.6 Admin (`features/admin`)

| Component | Responsibility | Props sketch | Used by | Tests |
|---|---|---|---|---|
| `AdminEventsPage` | Query (`includePast`), New event, dialog host | none | `/admin/events` | States |
| `AdminEventTable` | Table/stacked rows, status, row actions | `events`, `now?`, `onEdit`, `onAddSeats`, `onDelete` | page | Started row shows Delete only |
| `EventFormDialog` | Create/edit form, paise/ISO conversion, mapping | `mode: 'create' \| 'edit'`, `event?`, `open`, `onClose` | page | PUT body excludes `capacity`; PUT body always includes `description` and `imageUrl` (`null` when emptied, DEC-058); `EVENT_CODE_TAKEN` under Code |
| `AddSeatsDialog` | Seats input, preview, mutation | `event`, `open`, `onClose` | page | Preview math; `max` = 100,000 − capacity and ceiling message (DEC-055); `EVENT_STARTED` copy |
| `DeleteEventDialog` | Confirmation + mutation | `event`, `open`, `onClose` | page | Initial focus on "Keep event"; copy differs for upcoming vs started events (DEC-057) |

Not created on purpose: a generic `ConfirmDialog` (two confirmations with different copy compose `Dialog` directly), a `Table` primitive (one table), a `Card` primitive (event and booking cards differ), a `Stepper` (lives inside `BookingDialog`).

---

## 9. Frontend testing hooks

| Rule | Detail |
|---|---|
| Query priority | `getByRole` (with `name`) → `getByLabelText` → `getByText`. This mirrors how users and assistive technology find things, so tests double as accessibility checks |
| `data-testid` | Avoided. Allowed only where no role or label identifies an element uniquely and adding one would be wrong for users, for example the card grid container. Each use gets a comment saying why |
| Scoping | `within(getByRole('article', { name: 'Arijit Live' }))` to find a specific card's Book button; cards are `<article aria-labelledby>` |
| Time | Pure functions take `now`; components accept an optional `now` prop for tests; otherwise `vi.useFakeTimers()` / `vi.setSystemTime` |
| Network | Component tests render with `renderWithProviders` (fresh `QueryClient` with `retry: false`) and stub `fetch` with `vi.stubGlobal('fetch', vi.fn(...))` returning envelope-shaped responses; no MSW (DEC-061) |
| Dialog | `src/test/setup.ts` polyfills `HTMLDialogElement.prototype.showModal`/`close` (toggling `open`) when jsdom lacks them (DEC-061) |
| Time zone | Vitest runs with `TZ=Asia/Kolkata`; Playwright sets `locale: 'en-IN'`, `timezoneId: 'Asia/Kolkata'` |
| E2E | Playwright flows (DEC-045) use the same role/label queries against the real backend and the test database, reset and seeded in global setup (DEC-060); each route and open dialog is scanned with `@axe-core/playwright` (DEC-061) |

Details and the test case list: [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md), [TEST-CASE-MATRIX.md](../05-quality/TEST-CASE-MATRIX.md).

---

## 10. Environment variables and Vite dev proxy

| Variable | Where | Dev value | Deployed value | Notes |
|---|---|---|---|---|
| `VITE_API_URL` (DEC-060; not `VITE_API_BASE_URL`) | `frontend/.env` (git-ignored), `.env.example` committed | empty | API origin, e.g. the backend's public URL, no trailing slash, no `/api` | Read at build time; public by nature, never put secrets in `VITE_*` |

Dev setup (ports: Vite 5173, API 4000, DEC-060): the browser talks only to the Vite dev server; `/api` is proxied to the backend, so requests are same-origin and CORS is not involved in development (DEC-032).

```ts
// vite.config.ts (sketch)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } }, // API port 4000 (DEC-060)
  },
});
```

In a deployed build, `VITE_API_URL` points to the API and the backend's `FRONTEND_ORIGIN` must equal the frontend's origin for the CORS allowlist ([AUTHENTICATION-AND-SECURITY.md](../03-backend/AUTHENTICATION-AND-SECURITY.md)). Deployment itself is deferred (DEC-066).

---

## Open points

1. **Backend default `PORT`.** Resolved by DEC-060 (API 4000, Vite 5173; `FRONTEND_ORIGIN=http://localhost:5173`).
2. **Fetch stubbing vs. MSW.** Resolved by DEC-061 (`vi.stubGlobal` fetch stubs, no MSW).
3. **Clearing optional event fields on PUT.** Resolved by DEC-058 (full replacement; `EventFormDialog` always sends `description` and `imageUrl`).
4. **Product name.** Resolved by DEC-068: "Box Office".
5. **Error copy source and dialog focus return.** Resolved by DEC-063 (UI copy mapped from `error.code`, server `message` as fallback; focus explicitly restored to the trigger after `dialog.close()`).
