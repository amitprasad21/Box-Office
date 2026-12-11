# Responsive Design and Accessibility

How each screen adapts across viewport widths, and the WCAG 2.2 AA checklist for this app with a verification method per item. This document merges the former RESPONSIVE-DESIGN and ACCESSIBILITY documents.

| Related document | What it owns |
|---|---|
| [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md) | Screen content, wireframes, states, copy |
| [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | Colour tokens (and their contrast ratios), type scale, spacing, focus ring, motion tokens |
| [FRONTEND-ARCHITECTURE.md](./FRONTEND-ARCHITECTURE.md) | Components, routing, testing hooks |
| [TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md) | Test levels and tools |

Requirements: REQ-23 (responsive, great UX), REQ-20 (disabled Book button), REQ-21 (Cancel only on eligible bookings). Decisions: DEC-034 (light only), DEC-036, DEC-037, DEC-039, DEC-061, DEC-062.

Target: **WCAG 2.2 Level AA** on all four routes, at 360–1440 px, in the latest two versions of evergreen browsers (DEC-062).

---

## 1. Breakpoints

Tailwind's default breakpoints are used, mobile first (base styles target the smallest screen). The four reference widths below are the ones every screen is checked at.

| Reference width | Device class | Tailwind range in effect |
|---|---|---|
| 360 px | Small phone | base (< `sm` 640) |
| 768 px | Tablet portrait | `md` |
| 1024 px | Small laptop / tablet landscape | `lg` |
| 1440 px | Desktop | `xl` (≥ 1280) |

Additionally, every screen must reflow without horizontal scrolling at **320 CSS px** (WCAG 1.4.10, equivalent to 1280 px at 400 % zoom), except the admin data table at `md`+ which is a permitted two-dimensional exception and is replaced by stacked rows below `md` anyway.

The content container's maximum width and gutters are tokens in [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md).

---

## 2. Behaviour per screen

### 2.1 App shell

| Width | Behaviour |
|---|---|
| 360 | Wordmark + `Menu` button; links and Log out in a disclosed vertical list; user name shown inside the menu |
| 768 | Same as 360 (three links + name + Log out do not fit comfortably beside the wordmark) |
| 1024 | Inline nav links; name and Log out on the right |
| 1440 | Same as 1024 |

The header is not sticky. This avoids a sticky bar covering the focused element (WCAG 2.4.11 Focus Not Obscured) and avoids losing vertical space on phones.

### 2.2 `/login`

| Width | Behaviour |
|---|---|
| 360 | Single column: short poster band (wordmark + one line) above the form; plain edge between them (no perforation: the ticket motif is not used on `/login`); form full width |
| 768 | Single column, form constrained to a readable width and centred; poster band taller |
| 1024 | Two columns: poster panel left, form right (≈ half each) |
| 1440 | Two columns; the form column keeps its max width; the poster panel absorbs extra space |

### 2.3 `/events`

| Width | Filter bar | Card grid | Booking dialog |
|---|---|---|---|
| 360 | Collapsed behind `Filters (n active)` disclosure; fields stacked one per row; Search and Clear filters full width | 1 column | Nearly full width (side margin from tokens), body scrolls, actions stay visible at the bottom |
| 768 | Expanded by default; 2 fields per row | 2 columns | Centred, fixed max width |
| 1024 | 3–4 fields per row | 3 columns | Same |
| 1440 | Name, Venue, Category on row one; dates and prices on row two | 4 columns (from `xl` 1280) | Same |

`pageSize` 12 divides evenly into 1, 2, 3 and 4 columns, so every loaded page fills complete rows.

### 2.4 Admin table on mobile

| Width | Behaviour |
|---|---|
| 360 / below `md` | **Stacked rows**: each event is a block; each cell shows its column label on the left and value on the right; action buttons wrap below, each at least 44 px high |
| 768 | Full table; Category column hidden (category also shown as a badge under the name); actions may wrap to two lines |
| 1024 / 1440 | Full table with all columns; actions in one line |

Technique (one DOM structure, so tests and assistive technology see the same thing at every width):

- A real `<table>` with `<th scope="col">` headers. Because CSS `display: block` on table elements makes some browsers drop table semantics, the elements also carry explicit roles (`role="table"`, `role="rowgroup"`, `role="row"`, `role="columnheader"`, `role="cell"`) so the semantics survive the stacked layout.
- Below `md`, the header row is visually hidden (the `sr-only` pattern, not `display:none`), rows become blocks, and each cell shows its label via `td::before { content: attr(data-label) / ""; }`. The empty alternative text (`/ ""`) stops screen readers reading the label twice, since the cell is already associated with its column header.
- The Name/Code cell is rendered as `<th scope="row">` (with `role="rowheader"`), so a screen reader announces the event name as the row header when moving across a row. It is the first column at every width, so the stacked block also starts with the event name without any CSS reordering (WCAG 1.3.2).

### 2.5 `/bookings`

| Width | Behaviour |
|---|---|
| 360 | Single column; ticket stub (total + Cancel) sits **below** the booking details, separated by a horizontal perforation; Cancel full width |
| 768 | Single column; stub moves to the **right** of the details with a vertical perforation |
| 1024 / 1440 | Same as 768, list constrained to a readable max width and centred |

### 2.6 Dialogs (all)

- Width: `min(100% − 2 × gutter, dialog max width)`; max height `100dvh − 2 × gutter` with the body scrolling, so long forms (event form) work on a 360 × 640 screen and with the on-screen keyboard open.
- Action buttons are in a footer that stays visible; on 360 px they stack full width with the primary action **last** (closest to the thumb) and the safe action first in DOM order.

### 2.7 Touch targets

| Element | Minimum size |
|---|---|
| All buttons, links in nav, menu button, dialog close button | 44 × 44 CSS px (exceeds WCAG 2.5.8's 24 px; matches platform guidance for touch) |
| Ticket − / + buttons | 44 × 44 px, with at least 8 px between them and the input |
| Row actions in stacked admin rows | 44 px high, 8 px gap |
| Inline text links inside sentences (for example "Log in instead") | Exempt under 2.5.8 (inline), but given at least 24 px line height |

Verification: Playwright at 360 px reads `boundingBox()` of every `button` and `a` in the main flows and asserts height ≥ 44 (inline links excluded).

---

## 3. Reduced motion and zoom

| Item | Rule |
|---|---|
| Reduced motion | Under `prefers-reduced-motion: reduce`: dialog and toast open/close instantly (durations set to 0ms); skeleton pulse becomes static bars; content reveal is instant; error shake is removed (the error text and its announcement remain); the booking success check appears fully drawn. Full inventory and fallbacks: [ANIMATION-AND-INTERACTION-GUIDELINES.md](./ANIMATION-AND-INTERACTION-GUIDELINES.md) §2 and §5 (DEC-037) |
| No essential motion | No information is conveyed only through animation |
| Text resize | Layout holds at 200 % browser zoom; sizes in `rem` |
| Text spacing | No fixed-height containers around text, so WCAG 1.4.12 overrides do not clip text |
| Orientation | No orientation lock (WCAG 1.3.4) |

---

## 4. WCAG 2.2 AA checklist for these screens

Verification methods used in the "Verify" column:

- **RTL**: React Testing Library component test (role/label queries; see [FRONTEND-ARCHITECTURE.md §9](./FRONTEND-ARCHITECTURE.md#9-frontend-testing-hooks)).
- **PW-kbd**: Playwright test driven by keyboard only (`page.keyboard.press('Tab')`, `Enter`, `Space`, `Escape`) asserting `document.activeElement`/`toBeFocused()`.
- **axe**: `@axe-core/playwright` scan per route and with each dialog open in the E2E suite, failing on `serious`/`critical` violations (DEC-061).
- **Manual**: checklist pass with a screen reader (NVDA + Firefox or Chrome on Windows) and browser zoom before submission.

### 4.1 Landmarks and page structure

| Item | Requirement | WCAG | Verify |
|---|---|---|---|
| Skip link | First focusable element "Skip to main content" → `#main` | 2.4.1 | PW-kbd: first Tab focuses it; Enter moves focus to `main` |
| Landmarks | `<header>` (banner) with `<nav aria-label="Main">`; one `<main id="main">`; filter form is `<search>` or `<form role="search" aria-label="Filter events">` | 1.3.1, 2.4.1 | RTL: `getByRole('navigation', { name: 'Main' })`, `getByRole('main')`, `getByRole('search')` |
| Page title | Unique `document.title` per route | 2.4.2 | RTL/PW: title per route |
| Language | `<html lang="en">` | 3.1.1 | axe |
| Current page | Active nav link has `aria-current="page"` | 1.3.1 | RTL |

### 4.2 Headings

| Screen | `h1` | `h2` | Verify |
|---|---|---|---|
| `/login` | "Log in" / "Create an account" | — (poster line is a paragraph) | RTL: `getByRole('heading', { level: 1, name })` |
| `/events` | "Upcoming events" | Each event name (card); dialog title | RTL |
| `/bookings` | "My bookings" | Each booking's event name | RTL |
| `/admin/events` | "Manage events" | Dialog titles | RTL |

No heading levels are skipped; dialog titles are `h2` and referenced by the dialog's `aria-labelledby`.

### 4.3 Labels and instructions

| Item | Requirement | WCAG | Verify |
|---|---|---|---|
| Visible labels | Every input and select has a visible `<label for>`; placeholders are never the only label | 1.3.1, 3.3.2, 4.1.2 | RTL: `getByLabelText` for each field |
| Hints | Format hints (password length, code format, time zone) are visible and linked with `aria-describedby` | 3.3.2 | RTL: `toHaveAccessibleDescription` |
| Required | Required fields marked with text "(required)" or an asterisk explained at the top of the form; `required` attribute set | 3.3.2 | RTL |
| Input purpose | `autocomplete` = `name`, `email`, `current-password`, `new-password` | 1.3.5 | RTL: attribute check |
| Accessible authentication | Paste allowed, password managers work, no cognitive test | 3.3.8 | Manual |
| Icon-only buttons | Dialog close "X", ticket −/+ have accessible names ("Close", "Decrease tickets", "Increase tickets") | 4.1.2, 2.5.3 | RTL: `getByRole('button', { name: 'Increase tickets' })` |
| Repeated action names | Row actions include the event name in their accessible name ("Edit Arijit Live") while the visible text starts with the same word | 2.4.6, 2.5.3 | RTL |

### 4.4 Error identification and announcement

| Item | Requirement | WCAG | Verify |
|---|---|---|---|
| Field errors | Error text under the field; input gets `aria-invalid="true"` and `aria-describedby` pointing at the error (and hint) | 3.3.1, 4.1.2 | RTL: `toHaveAccessibleDescription(/already in use/)`, `toBeInvalid()` |
| Focus on failed submit | Focus moves to the first invalid field, which announces its label and error | 3.3.1 | RTL: `toHaveFocus()` |
| Form/dialog alerts | Server errors that are not field-specific render in a container with `role="alert"` that exists in the DOM before the message is inserted | 4.1.3 | RTL: `getByRole('alert')` has the mapped copy |
| Suggestions | Messages say how to fix (see [SCREEN-SPECIFICATIONS.md §3.3](./SCREEN-SPECIFICATIONS.md#33-canonical-error-code--message-map)) | 3.3.3 | Review |
| Errors persist | Errors are never only in a toast; they stay until the field changes or the form is resubmitted | 3.3.1, 2.2.1 | RTL |
| Error prevention | Cancel booking and Delete event require confirmation | 3.3.4 | RTL + E2E flows (1) and (2) |

### 4.5 Status messages

| Message | Mechanism | Verify |
|---|---|---|
| Success toasts ("Booking cancelled…", "Event created.", "Welcome, {name}…") | `role="status"` (polite) region mounted at app start; toasts are success-only and have no interactive content, so auto-dismiss is not a timing barrier | RTL: `getByRole('status')` |
| Session notice on `/login` after a global 401 | Info alert "Your session has ended. Log in again to continue." (`role="status"`) above the form; the login form's own 401 never triggers it (DEC-060) | RTL |
| Live total in booking dialog | `aria-live="polite"` on the total line | RTL: text updates after clicking "Increase tickets" |
| Load more result | Polite region: "{n} more events loaded." | RTL |
| Loading regions | Container `aria-busy="true"` while loading; skeletons `aria-hidden="true"`; visually hidden "Loading events…" | RTL |
| Result count | "Showing 12 of 30 events" in a polite region, updated after Search | RTL |

### 4.6 Focus management for `<dialog>`

Native `<dialog>` with `showModal()` provides the focus trap, inert background, `Escape` to close and `::backdrop` (DEC-039). The `Dialog` component adds:

| Dialog | Initial focus | On close, focus returns to |
|---|---|---|
| Booking (form) | Tickets input | The card's Book button |
| Booking (success) | "You're booked" heading (`tabindex="-1"`) | The card's Book button; if it is now disabled ("Sold out" or "Started") and so cannot take focus, the card heading (`tabindex="-1"`) |
| Cancel booking | "Keep booking" (safe action) | Success: the booking card heading (`tabindex="-1"`); dismissed: the card's "Cancel booking" button |
| Create event | Code input | "New event" button |
| Edit event | Code input | The row's Edit button |
| Add seats | Seats input | The row's Add seats button |
| Delete event | "Keep event" (safe action) | Success: page `h1` (row removed); dismissed: the Delete button |

Rules:

- `Dialog` stores `document.activeElement` when opening and, after `dialog.close()`, explicitly calls `focus()` on it if the element is still connected and focusable; otherwise it focuses the fallback listed above. Browser support for automatic focus restoration varies, so it is never relied on (DEC-063).
- The dialog is labelled by its title (`aria-labelledby`) and described by its first paragraph where one exists (`aria-describedby`).
- While a mutation is pending, `Escape` (the `cancel` event) is prevented and the close buttons are `aria-disabled` (still focusable), so a request cannot be orphaned.
- Background content is inert while open (native behaviour of `showModal()`).

Verify: RTL for initial focus (`toHaveFocus()` after open); PW-kbd for return focus and Escape.

### 4.7 Keyboard flows

All flows are fully operable with keyboard alone; no keyboard trap other than the intended modal trap (2.1.1, 2.1.2). Focus order follows visual order (2.4.3). Every focusable element shows the focus ring defined in [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md), at least 2 px and 3:1 against adjacent colours (2.4.7, 2.4.13 as good practice).

| Flow | Key sequence (abridged) | Verify |
|---|---|---|
| Log in | Tab to Email → type → Tab → Password → Enter submits | PW-kbd (part of E2E flow 1) |
| Switch to register | Tab to "New here? Create an account" → Enter; focus moves to the new `h1` | PW-kbd |
| Filter | Tab into filter fields → type → Enter submits Search; result count announced | PW-kbd |
| Book | Tab to a card's Book → Enter → focus in Tickets → ArrowUp or Tab to "Increase tickets" + Space → Tab to Confirm → Enter → success heading focused → Tab to Done → Enter → focus back on Book | PW-kbd (E2E flow 1) |
| Cancel | Tab to Cancel booking → Enter → focus on Keep booking → Tab → Cancel booking → Enter → toast, focus on card heading | PW-kbd (E2E flow 1) |
| Admin create / add seats / delete | New event → Enter → fill fields with Tab → Enter submits; row actions likewise; Delete confirmation starts on Keep event | PW-kbd (E2E flow 2) |
| Escape | Closes any dialog (unless pending) and the mobile menu | PW-kbd |
| Load more | Enter on "Load more events"; focus stays on the button while more pages remain, new cards are announced; on the last page the button is replaced by end-of-list text and focus moves to the first new card | PW-kbd |

### 4.8 Disabled Book button with visible reason

| Item | Requirement | WCAG | Verify |
|---|---|---|---|
| Reason in text | The disabled button's own label is the reason: "Sold out" or "Started"; the card's seat line also reads "Sold out". Opacity or colour change is supplementary | 1.4.1, 1.3.3 | RTL: `getByRole('button', { name: 'Sold out' })` `toBeDisabled()`; Playwright E2E flow (3) |
| Context | The button is inside `<article aria-labelledby="{event name id}">`, so assistive technology can relate it to the event | 1.3.1, 2.4.6 | RTL: `within(getByRole('article', { name }))` |
| Native `disabled` | Used deliberately: the button is removed from tab order, but its text is still read in browse mode and visible on screen, so the reason is perceivable without focusing it | 4.1.2 | Manual (NVDA browse mode) |
| Contrast of disabled state | Disabled text remains legible; disabled controls are exempt from 1.4.3, but the "Sold out"/"Started" text is information, so it still meets 4.5:1 per [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | 1.4.3 (by choice) | axe + token review |

The same pattern applies to admin rows for started events ("Started events can't be edited.") and to bookings that can no longer be cancelled (§6.1 of [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md#61-status-display)): the reason is text, not a greyed-out control.

### 4.9 Colour not used alone

| Element | Text carrier | Verify |
|---|---|---|
| Booking status badges | "Confirmed", "Cancelled", plus "Event removed" when the event was deleted (DEC-057) | RTL: text present |
| Admin row status | "Upcoming", "Started", "Sold out" | RTL |
| Category badges | Category name | RTL |
| Field errors | Error message text + `aria-invalid`, not only a red border | RTL |
| Destructive buttons | Label says the action ("Delete event", "Cancel booking") | Review |
| Links in body text | Underlined (not colour only) | Manual |

Contrast: all text and its background pairs, focus ring and input borders meet 4.5:1 (text) / 3:1 (large text, UI components, 1.4.3, 1.4.11). Ratios are recorded with the tokens in [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md); light theme only (DEC-034) means one set to verify. Verify: axe colour-contrast rule per route.

### 4.10 Image alternative text

`imageUrl` is an optional, admin-supplied external URL with no accompanying description field (DEC-004).

| Case | Treatment | Reason |
|---|---|---|
| Event has `imageUrl` | `<img alt="" loading="lazy" decoding="async">` | The image is decorative relative to the adjacent event name heading, and no alt text is stored; a generated alt such as "Image of Arijit Live" would only repeat the heading. WCAG 1.1.1 allows `alt=""` for decorative images |
| Image fails to load | `onError` swaps to the category placeholder | Avoids a broken-image icon and a meaningless filename being announced |
| No `imageUrl` | Category placeholder: CSS/SVG, `aria-hidden="true"` | Purely decorative; category is already a text badge |
| Wordmark | Text "Box Office" (DEC-068), not an image | Meaningful |
| Success check icon | `aria-hidden="true"`; the heading "You're booked" carries the meaning | Decorative |

Images have fixed aspect-ratio boxes so loading does not shift layout. Verify: RTL asserts `img` has `alt=""` and that the placeholder appears after firing `error` on the image; axe `image-alt` rule.

### 4.11 Other AA criteria relevant here

| Criterion | How this app meets it | Verify |
|---|---|---|
| 1.3.2 Meaningful sequence | DOM order = visual order; stacked mobile layouts reorder only with source order, not CSS `order` | Manual |
| 1.4.4 Resize text / 1.4.10 Reflow | §1, §3 | Playwright at 320 px width: no horizontal scroll (`scrollWidth <= clientWidth`) on each route |
| 1.4.13 Content on hover or focus | No tooltips; reasons are always visible text | Review |
| 2.4.11 Focus not obscured | Non-sticky header; dialogs are modal | PW-kbd |
| 2.5.7 Dragging movements | None used | Review |
| 3.2.1 / 3.2.2 On focus / on input | Changing a filter does not trigger search; only Search does. Selecting a category does not navigate | RTL |
| 3.2.3 Consistent navigation | Same nav order on every authenticated route | RTL on `AppLayout` |
| 3.3.7 Redundant entry | Switching from Register to Log in keeps the typed email | RTL |
| 4.1.2 Name, role, value | Native elements first; ARIA only for disclosure (`aria-expanded`), live regions and the table roles in §2.4 | axe |

---

## 5. Verification summary

| Level | What it covers | When |
|---|---|---|
| RTL (Vitest) | Labels, roles, names, `aria-invalid`/`aria-describedby`, alerts/status, dialog initial focus, Book button states, cancel eligibility, image alt | Every commit (`npm test`) |
| Playwright keyboard checks | Skip link, dialog return focus and Escape, full keyboard booking and cancel, 44 px targets at 360 px, no horizontal scroll at 320 px | With the E2E suite (DEC-045) |
| axe in Playwright | Contrast, landmarks, ARIA validity, image alt, per route and with each dialog open | With the E2E suite (DEC-061) |
| Manual | NVDA pass over the four routes, 200 % zoom, `prefers-reduced-motion` emulation | Before submission; results recorded honestly in the README, not invented |

---

## Open points

1. **axe adoption.** Resolved by DEC-061 (`@axe-core/playwright` in E2E).
2. **Contrast ratios.** Resolved: ratios are computed in [DESIGN-SYSTEM.md §2.6](./DESIGN-SYSTEM.md#26-contrast-ratios-wcag-2x-relative-luminance-computed) (white on `accent` 5.11:1; accent-coloured text uses `accent-ink`).
