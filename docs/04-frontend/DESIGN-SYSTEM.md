# Design System: "Box Office Editorial"

Implementation-ready visual system for the Event Ticket Booking System frontend (React + Vite + TypeScript + Tailwind CSS v4).

| Item | Value |
|---|---|
| Direction | "Box Office Editorial" ([DEC-033](../discovery/DECISION-LOG.md)) |
| Theme | Light only ([DEC-034](../discovery/DECISION-LOG.md)) |
| References | None; design-extract not used ([DEC-035](../discovery/DECISION-LOG.md)) |
| Screens served | `/login`, `/events`, `/bookings`, `/admin/events` ([DEC-036](../discovery/DECISION-LOG.md)) |
| Motion | See [ANIMATION-AND-INTERACTION-GUIDELINES.md](./ANIMATION-AND-INTERACTION-GUIDELINES.md) ([DEC-037](../discovery/DECISION-LOG.md)) |
| UI primitives | `components/ui`: Button, Input, Select, Dialog, Badge, Toast, Skeleton ([DEC-038](../discovery/DECISION-LOG.md)); feature compositions in section 13.17 |
| Icons and fonts | `lucide-react`; Fontsource Besley, Schibsted Grotesk, Red Hat Mono ([DEC-061](../discovery/DECISION-LOG.md)) |
| Wordmark | "Box Office" (DEC-068) |
| Requirement served | REQ-23 (visually appealing, responsive, great UX), plus REQ-17 to REQ-22 for component behaviour |
| Accessibility target | WCAG 2.2 AA (NFR-04 in [PRODUCT-REQUIREMENTS.md](../01-product/PRODUCT-REQUIREMENTS.md)) |

The physical scene that sets the theme: people browse and book on a laptop or phone, at a desk or on the move, in ordinary daylight or office light. An admin manages events at a desk. Nobody uses this in a dark theatre, so a light theme is the right single theme ([DEC-034](../discovery/DECISION-LOG.md)).

---

## 1. Design principles

1. **The ticket is the hero; the chrome is the box office window.** Event and booking data look like printed ticket stock: a display serif for the event name, monospace for anything printed by machine (price, event code, ticket count, totals). Navigation, forms and tables stay plain and familiar so the tickets carry the identity.
2. **One accent, spent only on the next action.** Vermilion marks the primary action on a screen, the active navigation item and the login poster field. It never decorates, never marks status, and never appears twice in competing buttons in the same view.
3. **The perforation is a detail, not wallpaper.** The ticket-stub motif (notched edges, perforated line, stub) appears only where something *is* a ticket: event cards, booking cards and the booking success state. Everything else is flat paper ([DEC-033](../discovery/DECISION-LOG.md) risk note).
4. **Every state tells the truth in words.** A disabled control always shows why ("Sold out", "Started"); errors name the problem and the next step; colour is never the only carrier of meaning (status badges have text and an icon).
5. **Money and time are exact and aligned.** Prices are integer paise formatted with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` ([DEC-015](../discovery/DECISION-LOG.md)); times display in the browser's local time zone with a time-zone abbreviation ([DEC-017](../discovery/DECISION-LOG.md)); numerals in money, counts and table columns use tabular figures so they line up; dates are prose and use proportional figures (tabular figures widened the commas in Schibsted Grotesk, found in the P8 polish pass).

---

## 2. Colour

Strategy: **Restrained** (tinted warm neutrals + one accent) on all task screens; the `/login` poster is the one place where the accent owns a region. Values are defined in sRGB hex (source of truth) with the OKLCH equivalent for reference.

### 2.1 Neutrals and surfaces

| Token | Hex | OKLCH | Role |
|---|---|---|---|
| `paper` | `#F7F4EE` | `oklch(96.8% 0.009 84.6)` | Page background (warm paper-white, deliberately pale, not cream) |
| `surface` | `#FFFFFF` | `oklch(100% 0 0)` | Ticket cards, dialogs, inputs, table body |
| `sunken` | `#EFEBE3` | `oklch(94.1% 0.012 84.6)` | Filter bar, table header row, table row hover, stepper well |
| `ink` | `#1C1915` | `oklch(21.5% 0.009 75.1)` | Primary text, focus ring, icons |
| `ink-muted` | `#57504A` | `oklch(43.6% 0.013 63.1)` | Secondary text: venue, date line, helper text, disabled label |
| `ink-subtle` | `#6E665D` | `oklch(51.5% 0.017 70.7)` | Placeholder text, tertiary metadata (never on `sunken` below 14px, see 2.5) |
| `line` | `#DCD5C9` | `oklch(87.5% 0.018 81.3)` | Decorative hairlines: dividers, table row rules, perforation dots |
| `line-strong` | `#8C8378` | `oklch(61.5% 0.020 73.0)` | Input, select and stepper borders (meets 3:1 UI contrast) |
| `skeleton` | `#E6E1D7` | `oklch(91.1% 0.014 84.6)` | Skeleton bars |
| `inverse` | `#1C1915` | `oklch(21.5% 0.009 75.1)` | Toast background, "Sold out" stamp |
| `inverse-hover` | `#3A3530` | `oklch(33.2% 0.011 67.4)` | Hover fill for icon buttons on `inverse` |
| `on-inverse` | `#F7F4EE` | `oklch(96.8% 0.009 84.6)` | Text on `inverse` and on the vermilion poster field |

### 2.2 Accent (vermilion)

| Token | Hex | OKLCH | Role |
|---|---|---|---|
| `accent` | `#C93A1E` | `oklch(55.9% 0.184 33.0)` | Primary button fill, active nav underline, poster field |
| `accent-hover` | `#AD2F17` | `oklch(49.8% 0.166 32.8)` | Primary button hover |
| `accent-pressed` | `#8F2612` | `oklch(43.4% 0.144 32.8)` | Primary button active (pressed) |
| `accent-ink` | `#AD2F17` | `oklch(49.8% 0.166 32.8)` | Accent-coloured *text* (inline links); same value as `accent-hover`, separate role |
| `accent-tint` | `#FBE6E0` | `oklch(94.0% 0.024 36.5)` | Text selection background only |
| `on-accent` | `#FFFFFF` | `oklch(100% 0 0)` | Text and icons on `accent` fills |

### 2.3 Focus

| Token | Value | Role |
|---|---|---|
| `focus` | `#1C1915` (= `ink`) | 2px solid outline, 2px offset, on paper/surface. Ink, not vermilion, so focus is never confused with the primary action or with an error. |
| `focus-on-dark` | `#F7F4EE` (= `on-inverse`) | Outline for focusable elements inside toasts and on the poster field |

### 2.4 Semantic status

Semantic colours are used for status and feedback only. Danger is a deep crimson (hue ≈ 19°) so it reads differently from the orange-leaning vermilion (hue ≈ 33°); in addition, every danger use carries an icon or explicit wording.

| Token | Hex | OKLCH | Role |
|---|---|---|---|
| `success` | `#1F6A43` | `oklch(46.8% 0.097 156.4)` | CONFIRMED badge text/icon, success check stroke |
| `success-bg` | `#E2EFE6` | `oklch(94.0% 0.018 155.8)` | CONFIRMED badge fill |
| `warning` | `#86570A` | `oklch(49.7% 0.103 71.7)` | Low-seats text ("Only 3 seats left"), "Event removed" badge text |
| `warning-bg` | `#F6EBD3` | `oklch(94.2% 0.034 86.3)` | "Event removed" badge fill |
| `danger` | `#A3172F` | `oklch(46.3% 0.172 19.4)` | Field errors, error state icon, danger button fill |
| `danger-hover` | `#86112A` | `oklch(40.2% 0.149 16.8)` | Danger button hover |
| `danger-pressed` | `#6E0C21` | `oklch(34.9% 0.129 16.8)` | Danger button active |
| `danger-bg` | `#F8E1E4` | `oklch(92.9% 0.026 8.6)` | Form-level error alert fill |
| `info` | `#22507A` | `oklch(42.0% 0.086 248.8)` | Neutral notices (e.g. "Prices shown are per ticket") |
| `info-bg` | `#E0EAF3` | `oklch(93.2% 0.016 245.1)` | Info notice fill |
| `toast-success` | `#86CFA4` | `oklch(79.5% 0.096 157.5)` | Success icon on `inverse` toast |
| `toast-danger` | `#F4A09A` | `oklch(78.8% 0.101 24.1)` | Error icon on `inverse` toast |
| `toast-info` | `#9CC3E8` | `oklch(80.2% 0.067 247.3)` | Info icon on `inverse` toast |

### 2.5 Category colours ("ticket stock")

Each `Category` enum value ([DEC-016](../discovery/DECISION-LOG.md)) gets a pale **stock** colour (like coloured ticket card stock) and a deep **ink** colour. They are used in exactly two places: the category badge and the poster placeholder shown when an event has no `imageUrl` or the image fails to load ([DEC-004](../discovery/DECISION-LOG.md)). They are never used for buttons, borders, text links or status.

| Category | Stock token / hex | Ink token / hex | Ink on stock |
|---|---|---|---|
| `CONCERT` | `cat-concert-bg` `#E7E0F0` (lilac) | `cat-concert` `#5E3F8A` | 6.39:1 |
| `CONFERENCE` | `cat-conference-bg` `#DCE5EE` (slate) | `cat-conference` `#2D5274` | 6.41:1 |
| `SPORTS` | `cat-sports-bg` `#DFEAD8` (sage) | `cat-sports` `#3B6230` | 5.68:1 |
| `THEATRE` | `cat-theatre-bg` `#F2E5C6` (ochre) | `cat-theatre` `#74560F` | 5.45:1 |
| `COMEDY` | `cat-comedy-bg` `#D6EBE7` (mint) | `cat-comedy` `#1D6560` | 5.48:1 |
| `OTHER` | `cat-other-bg` `#E8E4DC` (warm grey) | `cat-other` `#57504A` | 6.25:1 |

Category is always written out as text in the badge ("Concert"), so colour is never the only cue.

### 2.6 Contrast ratios (WCAG 2.x relative luminance, computed)

Every text/background pair the system uses. Threshold: 4.5:1 normal text, 3:1 large text (≥ 24px, or ≥ 18.66px bold) and UI components/focus indicators.

| Foreground | Background | Ratio | Used for | Passes |
|---|---|---|---|---|
| `ink` | `paper` | 15.95 | Body text, headings | AA body |
| `ink` | `surface` | 17.51 | Card and dialog text | AA body |
| `ink` | `sunken` | 14.73 | Filter labels, table header | AA body |
| `ink` | `skeleton` | 13.44 | (never text; listed for completeness) | n/a |
| `ink-muted` | `paper` | 7.21 | Secondary text | AA body |
| `ink-muted` | `surface` | 7.92 | Venue/date on cards | AA body |
| `ink-muted` | `sunken` | 6.66 | Helper text in filter bar | AA body |
| `ink-muted` | category stock (lowest: `cat-concert-bg`) | 6.15 | Placeholder poster caption | AA body |
| `ink-subtle` | `paper` | 5.14 | Placeholder text | AA body |
| `ink-subtle` | `surface` | 5.64 | Input placeholder | AA body |
| `ink-subtle` | `sunken` | 4.75 | Placeholder in filter bar inputs (inputs are `surface`, so this occurs only for loose text) | AA body |
| `line-strong` | `surface` | 3.73 | Input border | AA UI (3:1) |
| `line-strong` | `paper` | 3.40 | Input border on paper | AA UI |
| `line-strong` | `sunken` | 3.14 | Input border in filter bar | AA UI |
| `line` | `paper` | 1.33 | Decorative dividers only (not a component boundary that conveys state) | Exempt (decorative) |
| `on-accent` | `accent` | 5.11 | Primary button label | AA body |
| `on-accent` | `accent-hover` | 6.57 | Primary hover | AA body |
| `on-accent` | `accent-pressed` | 8.56 | Primary pressed | AA body |
| `on-inverse` | `accent` | 4.66 | Poster headline and copy on vermilion field | AA body |
| `accent` | `surface` | 5.11 | Accent as UI (nav underline on surface) | AA UI |
| `accent` | `paper` | 4.66 | Active nav underline on paper | AA UI |
| `accent-ink` | `paper` | 5.99 | Inline links | AA body |
| `accent-ink` | `surface` | 6.57 | Inline links in dialogs | AA body |
| `accent-ink` | `sunken` | 5.53 | Links in filter bar ("Clear filters" text button) | AA body |
| `ink` | `accent-tint` | 14.59 | Selected text | AA body |
| `success` | `success-bg` | 5.54 | CONFIRMED badge | AA body |
| `success` | `surface` | 6.56 | Success check stroke, success text | AA body |
| `warning` | `warning-bg` | 5.25 | "Event removed" badge | AA body |
| `warning` | `surface` | 6.21 | "Only N seats left" on cards | AA body |
| `danger` | `surface` | 7.72 | Field error text, error icon | AA body |
| `danger` | `paper` | 7.03 | Section error state text | AA body |
| `danger` | `danger-bg` | 6.20 | Form-level alert | AA body |
| `ink` | `danger-bg` | 14.08 | Form-level alert body copy | AA body |
| `surface` | `danger` | 7.72 | Danger button label | AA body |
| `surface` | `danger-hover` | 9.87 | Danger hover | AA body |
| `surface` | `danger-pressed` | 12.09 | Danger pressed | AA body |
| `info` | `info-bg` | 6.90 | Info notice | AA body |
| `on-inverse` | `inverse` | 15.95 | Toast text, "Sold out" stamp | AA body |
| `on-inverse` | `inverse-hover` | 11.05 | Toast close button hover | AA body |
| `toast-success` | `inverse` | 9.57 | Toast success icon | AA UI |
| `toast-danger` | `inverse` | 8.62 | Toast error icon | AA UI |
| `toast-info` | `inverse` | 9.49 | Toast info icon | AA UI |
| `ink-muted` | `sunken`-like disabled fill `#E9E5DD` | 6.30 | Disabled button label ("Sold out", "Started") | AA body (exceeds; disabled text is exempt but carries the reason, so it must stay readable) |
| category inks | category stocks | 5.45 to 6.41 | Category badges, placeholder poster word | AA body |
| `focus` (`ink`) | `paper` / `surface` | 15.95 / 17.51 | Focus outline | AA UI |
| `focus-on-dark` | `inverse` / `accent` | 15.95 / 4.66 | Focus outline in toasts / on poster | AA UI |

**Pairs that are not allowed** (fail or are too close): `accent` text on `accent-tint` (4.26), `accent` text on `sunken` (4.30), `accent` on `inverse` (3.43, below body), any text on `line` or `skeleton`. Use `accent-ink` for accent-coloured text.

---

## 3. Typography

### 3.1 Families

| Role | Family (Google Fonts) | Weights loaded | Why this face |
|---|---|---|---|
| Display serif | **Besley** (variable, `wght` 400–900, with italics) | 600, 700, 800 | A Clarendon revival. Clarendon-style slab serifs are the type of wood-type playbills and printed admission tickets, so it belongs to the box office world rather than to "a book" (avoids Playfair/Fraunces/Lora, the defaults Impeccable flags). Heavy weights stay legible at card-title size. |
| Body / UI sans | **Schibsted Grotesk** (variable, `wght` 400–900) | 400, 500, 600, 700 | A grotesque drawn for a news publisher's editorial products: neutral enough for forms and tables (Operate mode), with a slightly condensed newsroom character that fits "editorial" without being Inter or DM Sans. |
| Monospace (data) | **Red Hat Mono** (variable, `wght` 300–700) | 400, 500, 600 | Low-contrast, humanist mono that reads like a serial number printed on a ticket rather than a code terminal (avoids Space Mono, IBM Plex Mono, DM Mono). Used only for data: prices, totals, event codes, ticket counts, seat counts. |

Loading: self-host with the `@fontsource-variable/besley`, `@fontsource-variable/schibsted-grotesk` and `@fontsource-variable/red-hat-mono` packages imported in `src/main.tsx` (no third-party font request at runtime) ([DEC-061](../discovery/DECISION-LOG.md)). `font-display: swap` (Fontsource default). Fallback stacks are in the `@theme` block (section 10).

Rupee sign (U+20B9): verify at implementation that Red Hat Mono and Schibsted Grotesk render ₹. If a face lacks the glyph, the browser falls back per glyph to the system font in the stack; this fallback is accepted ([DEC-061](../discovery/DECISION-LOG.md)).

### 3.2 Type scale

Fixed rem scale (Operate surfaces do not use fluid type). Only `display-xl` changes at a breakpoint.

| Token | Family | Size / line-height | Weight | Tracking | Usage |
|---|---|---|---|---|---|
| `display-xl` | Besley | 3rem / 1 (mobile) → 4.5rem / 0.95 (`lg`) | 800 | -0.02em | `/login` poster headline only |
| `display-lg` | Besley | 2.25rem / 1.1 | 700 | -0.015em | Page titles: "Upcoming events", "My bookings", "Manage events" |
| `display-md` | Besley | 1.75rem / 1.15 | 700 | -0.01em | Dialog titles (event name in booking dialog), success headline, poster placeholder category word |
| `title` | Besley | 1.375rem / 1.2 | 700 | -0.005em | Event name on event card (max 2 lines, `line-clamp-2`) |
| `title-sm` | Besley | 1.125rem / 1.3 | 600 | 0 | Event name on booking card, empty/error state headline |
| `body-lg` | Schibsted Grotesk | 1.125rem / 1.6 | 400 | 0 | Poster supporting copy |
| `body` | Schibsted Grotesk | 1rem / 1.5 | 400 | 0 | Default text, inputs, table cells |
| `body-sm` | Schibsted Grotesk | 0.875rem / 1.45 | 400 | 0 | Venue, date/time lines, helper text, field errors |
| `label` | Schibsted Grotesk | 0.875rem / 1.25 | 600 | 0 | Form labels, button labels (md/sm), table header |
| `caption` | Schibsted Grotesk | 0.75rem / 1.35 | 600 | 0.02em | Badges |
| `data-lg` | Red Hat Mono | 1.5rem / 1.2 | 600 | 0 | Booking total in dialog and success stub |
| `data` | Red Hat Mono | 1rem / 1.4 | 500 | 0 | Price on card, totals on booking card, table prices |
| `data-sm` | Red Hat Mono | 0.8125rem / 1.3 | 500 | 0.04em | Event code (uppercase as stored), seat counts, "×2" ticket counts |

### 3.3 Usage rules

- Besley is for **event names and page/dialog titles only**. Never for buttons, labels, inputs, table cells or badges.
- Red Hat Mono is for **values printed by the system**: money, codes, counts. Never for labels or prose. All mono text and every table numeric column use `font-variant-numeric: tabular-nums`.
- No eyebrow/kicker labels above headings (Impeccable ban). Metadata (date, venue, code) goes *below* the name or in the stub.
- Headings use `text-wrap: balance`; body copy uses `text-wrap: pretty`. Prose measure max `65ch` (poster copy, dialog body, empty-state text).
- Body text never below 16px; `body-sm` (14px) is for secondary metadata only; `caption` (12px) only inside badges.
- Money: always `formatPrice(paise)` from `lib/format.ts` (`Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` on `paise / 100`; `0` renders "Free"); right-aligned in tables. Definition in [SCREEN-SPECIFICATIONS.md §8.2](./SCREEN-SPECIFICATIONS.md#82-money-inr).
- Dates: `formatDateTime(iso)` from `lib/format.ts` (`Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })`) in browser local time ([DEC-017](../discovery/DECISION-LOG.md)); definition in [SCREEN-SPECIFICATIONS.md §8.3](./SCREEN-SPECIFICATIONS.md#83-dates-and-times).
- Case: sentence case everywhere ("My bookings", "Add seats"). Uppercase only for event codes (data) and the "Sold out" stamp.

---

## 4. Spacing

Tailwind's default 4px base (`--spacing: 0.25rem`), so `p-4` = 16px. Only the steps below are used.

| Step | px | Tailwind | Typical use |
|---|---|---|---|
| 1 | 4 | `1` | Icon-to-text gap in badges |
| 2 | 8 | `2` | Icon-to-label gap in buttons, label-to-input gap |
| 3 | 12 | `3` | Between stacked metadata lines, stepper gap |
| 4 | 16 | `4` | Card inner padding (mobile), field-to-field gap, page gutter (mobile) |
| 5 | 20 | `5` | Card inner padding (`sm`+) |
| 6 | 24 | `6` | Grid gap, dialog padding, page gutter (`md`+) |
| 8 | 32 | `8` | Space below page title, between filter bar and grid |
| 12 | 48 | `12` | Section separation, empty/error state vertical padding |
| 16 | 64 | `16` | Top padding of page content on `lg` |

Rule: more space above a heading than below it; related items grouped tight (4–12px), groups separated generously (24–48px).

## 5. Radius

Small radii: tickets are die-cut card, not pills.

| Token | Value | Use |
|---|---|---|
| `radius-xs` | 2px | Badges, skeleton bars |
| `radius-sm` | 4px | Buttons, inputs, selects, stepper |
| `radius-md` | 8px | Event/booking cards, toasts, alerts |
| `radius-lg` | 12px | Dialogs |

`radius-full` is intentionally not part of the system (no pill buttons, no avatar circles).

## 6. Borders

| Token | Value | Use |
|---|---|---|
| `border-hairline` | `1px solid var(--color-line)` | Nav bottom rule, table row rules, dialog header/footer dividers |
| `border-control` | `1px solid var(--color-line-strong)` | Input, select, stepper, secondary button |
| `border-error` | `1px solid var(--color-danger)` plus `box-shadow: inset 0 0 0 1px var(--color-danger)` | Invalid control (2px visual weight without changing box size) |
| `focus-outline` | `outline: 2px solid var(--color-focus); outline-offset: 2px` | All focusable elements, via `:focus-visible` |
| `perforation` | dotted rule, see section 12 | Ticket stub divider only |

No coloured side borders (`border-left` accents) on cards, alerts or list items.

## 7. Shadows

Two shadows only. Both have a real offset and soft blur.

| Token | Value | Use |
|---|---|---|
| `shadow-card` | `0 1px 2px rgb(28 25 21 / 0.06), 0 4px 12px -4px rgb(28 25 21 / 0.08)` | Ticket cards; applied as `filter: drop-shadow(...)` on the card's wrapper so it follows the notched mask (section 12) |
| `shadow-overlay` | `0 2px 6px rgb(28 25 21 / 0.08), 0 16px 40px -12px rgb(28 25 21 / 0.28)` | Dialogs, toasts |

Dialog backdrop (`::backdrop`): `rgb(28 25 21 / 0.45)`. No blur on the backdrop.

## 8. Layout: containers and breakpoints

### 8.1 Breakpoints

Tailwind v4 defaults, unchanged: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px. No custom breakpoints are needed: the grid changes at `sm`, `lg` and `xl`; the booking card switches orientation and the admin table switches from stacked rows to a table at `md`; the nav switches from the `Menu` disclosure to inline links and the poster splits at `lg`. Per-width behaviour: [RESPONSIVE-AND-ACCESSIBILITY.md §2](./RESPONSIVE-AND-ACCESSIBILITY.md#2-behaviour-per-screen).

### 8.2 Containers

| Token | Value | Use |
|---|---|---|
| `container-page` | 72rem (1152px) | `/events`, `/bookings` content width (`mx-auto px-4 md:px-6`) |
| `container-admin` | 80rem (1280px) | `/admin/events` (wide table) |
| `container-dialog-sm` | 26rem | Confirm dialogs (cancel booking, delete event) |
| `container-dialog-md` | 30rem | Booking dialog, add-seats dialog |
| `container-dialog-lg` | 40rem | Create/edit event dialog |
| `container-form` | 24rem | Login/register form column |

### 8.3 Grids

| Screen | Mobile (< 640) | `sm` 640+ / `md` 768+ | `lg` 1024+ | `xl` 1280+ |
|---|---|---|---|---|
| `/events` card grid | 1 column | 2 columns | 3 columns | 4 columns; `gap-6` throughout (`pageSize` 12 fills whole rows) |
| `/bookings` list | 1 column, vertical tickets | `md`+: horizontal tickets (stub on the right), one per row | same | same |
| `/admin/events` table | Stacked rows below `md` (one block per event, `data-label` per cell) | `md`: full table, Category column hidden | All columns | All columns |
| `/login` | Poster band (auto height) above form | same | 7/12 poster field + 5/12 form column, full viewport height | same |

---

## 9. Iconography

**One library: `lucide-react`.** Consistent 24-unit outline icons, tree-shakable per-icon imports, MIT licensed. Rendered with `strokeWidth={1.75}`, `aria-hidden="true"` when next to a text label; icon-only buttons get an `aria-label`.

| Size | px | Use |
|---|---|---|
| sm | 14 | Inside badges |
| md | 16 | Inside buttons (sm/md), metadata lines, field errors |
| lg | 20 | Dialog close, nav, mobile `Menu` button, empty/error states, toasts |

Icon set (no others without a reason): `Search`, `CalendarDays`, `Clock`, `MapPin`, `Ticket`, `Minus`, `Plus`, `X`, `Check`, `CircleAlert`, `TriangleAlert`, `Info`, `LoaderCircle`, `RefreshCw`, `ChevronDown` (selects, Filters disclosure), `Menu` (mobile nav disclosure), `LogOut`, `Pencil`, `Trash2`, `Armchair` (add seats), `CirclePlus` ("New event"). No emoji or Unicode symbols as icons.

---

## 10. Tailwind v4 token mapping

Place in `frontend/src/index.css`. Colour, font, type, radius, shadow, container and easing tokens go in `@theme` (they generate utilities such as `bg-paper`, `text-ink-muted`, `font-display`, `text-title`, `rounded-sm`, `shadow-overlay`, `max-w-page`, `ease-smooth-out`). Motion durations and transitions.dev pattern variables are plain custom properties in `:root` (Tailwind v4 has no duration theme namespace); use them as `duration-(--duration-fast)`.

```css
@import "tailwindcss";

@theme {
  /* Fonts */
  --font-display: "Besley Variable", "Besley", Georgia, "Times New Roman", serif;
  --font-sans: "Schibsted Grotesk Variable", "Schibsted Grotesk", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: "Red Hat Mono Variable", "Red Hat Mono", ui-monospace, "Cascadia Mono", Consolas, "Liberation Mono", monospace;

  /* Neutrals */
  --color-paper: #F7F4EE;
  --color-surface: #FFFFFF;
  --color-sunken: #EFEBE3;
  --color-ink: #1C1915;
  --color-ink-muted: #57504A;
  --color-ink-subtle: #6E665D;
  --color-line: #DCD5C9;
  --color-line-strong: #8C8378;
  --color-skeleton: #E6E1D7;
  --color-disabled: #E9E5DD;
  --color-inverse: #1C1915;
  --color-inverse-hover: #3A3530;
  --color-on-inverse: #F7F4EE;

  /* Accent */
  --color-accent: #C93A1E;
  --color-accent-hover: #AD2F17;
  --color-accent-pressed: #8F2612;
  --color-accent-ink: #AD2F17;
  --color-accent-tint: #FBE6E0;
  --color-on-accent: #FFFFFF;

  /* Focus */
  --color-focus: #1C1915;
  --color-focus-on-dark: #F7F4EE;

  /* Semantic */
  --color-success: #1F6A43;
  --color-success-bg: #E2EFE6;
  --color-warning: #86570A;
  --color-warning-bg: #F6EBD3;
  --color-danger: #A3172F;
  --color-danger-hover: #86112A;
  --color-danger-pressed: #6E0C21;
  --color-danger-bg: #F8E1E4;
  --color-info: #22507A;
  --color-info-bg: #E0EAF3;
  --color-toast-success: #86CFA4;
  --color-toast-danger: #F4A09A;
  --color-toast-info: #9CC3E8;

  /* Category ticket stock */
  --color-cat-concert: #5E3F8A;     --color-cat-concert-bg: #E7E0F0;
  --color-cat-conference: #2D5274;  --color-cat-conference-bg: #DCE5EE;
  --color-cat-sports: #3B6230;      --color-cat-sports-bg: #DFEAD8;
  --color-cat-theatre: #74560F;     --color-cat-theatre-bg: #F2E5C6;
  --color-cat-comedy: #1D6560;      --color-cat-comedy-bg: #D6EBE7;
  --color-cat-other: #57504A;       --color-cat-other-bg: #E8E4DC;

  /* Type scale (font-size + line-height + tracking + weight) */
  --text-display-xl: 3rem;
  --text-display-xl--line-height: 1;
  --text-display-xl--letter-spacing: -0.02em;
  --text-display-xl--font-weight: 800;
  --text-display-lg: 2.25rem;
  --text-display-lg--line-height: 1.1;
  --text-display-lg--letter-spacing: -0.015em;
  --text-display-lg--font-weight: 700;
  --text-display-md: 1.75rem;
  --text-display-md--line-height: 1.15;
  --text-display-md--letter-spacing: -0.01em;
  --text-display-md--font-weight: 700;
  --text-title: 1.375rem;
  --text-title--line-height: 1.2;
  --text-title--letter-spacing: -0.005em;
  --text-title--font-weight: 700;
  --text-title-sm: 1.125rem;
  --text-title-sm--line-height: 1.3;
  --text-title-sm--font-weight: 600;
  --text-body-lg: 1.125rem;
  --text-body-lg--line-height: 1.6;
  --text-body: 1rem;
  --text-body--line-height: 1.5;
  --text-body-sm: 0.875rem;
  --text-body-sm--line-height: 1.45;
  --text-label: 0.875rem;
  --text-label--line-height: 1.25;
  --text-label--font-weight: 600;
  --text-caption: 0.75rem;
  --text-caption--line-height: 1.35;
  --text-caption--letter-spacing: 0.02em;
  --text-caption--font-weight: 600;
  --text-data-lg: 1.5rem;
  --text-data-lg--line-height: 1.2;
  --text-data-lg--font-weight: 600;
  --text-data: 1rem;
  --text-data--line-height: 1.4;
  --text-data--font-weight: 500;
  --text-data-sm: 0.8125rem;
  --text-data-sm--line-height: 1.3;
  --text-data-sm--letter-spacing: 0.04em;
  --text-data-sm--font-weight: 500;

  /* Radius */
  --radius-xs: 2px;
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;

  /* Shadows */
  --shadow-card: 0 1px 2px rgb(28 25 21 / 0.06), 0 4px 12px -4px rgb(28 25 21 / 0.08);
  --shadow-overlay: 0 2px 6px rgb(28 25 21 / 0.08), 0 16px 40px -12px rgb(28 25 21 / 0.28);

  /* Containers */
  --container-page: 72rem;
  --container-admin: 80rem;
  --container-dialog-sm: 26rem;
  --container-dialog-md: 30rem;
  --container-dialog-lg: 40rem;
  --container-form: 24rem;

  /* Easings (transitions.dev motion tokens; note: these intentionally
     override Tailwind's default ease-out / ease-in-out values) */
  --ease-smooth-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in-out: ease-in-out;
  --ease-out: ease-out;
  --ease-linear: linear;
  --ease-bounce: cubic-bezier(0.34, 1.36, 0.64, 1);

  /* Skeleton pulse */
  --animate-skeleton-pulse: t-skel-pulse var(--pulse-dur) ease-in-out infinite;
  @keyframes t-skel-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: var(--pulse-min); }
  }
}

:root {
  /* transitions.dev duration scale */
  --duration-stagger: 40ms;
  --duration-micro: 80ms;
  --duration-quick: 150ms;
  --duration-fast: 250ms;
  --duration-medium: 350ms;
  --duration-slow: 400ms;
  --duration-very-slow: 500ms;
  /* distances, scales, blur */
  --distance-micro: 4px;
  --distance-small: 6px;
  --distance-base: 8px;
  --scale-large: 0.96;
  --blur-small: 2px;
  --blur-large: 8px;
  /* pattern variables (values from transitions.dev _root.css) */
  --modal-open-dur: 250ms;  --modal-close-dur: 150ms;
  --modal-scale: 0.96;      --modal-scale-close: 0.96;
  --modal-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --toast-open: 350ms;      --toast-close: 250ms;
  --toast-distance: 16px;   --toast-blur: 2px;   --toast-scale: 0.97;
  --toast-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --pulse-dur: 1000ms;      --pulse-min: 0.5;
  --reveal-dur: 400ms;      --reveal-blur: 2px;  --reveal-ease: ease-in-out;
  --shake-distance: 6px;    --shake-overshoot: 4px;
  --shake-dur-a: 80ms;      --shake-dur-b: 60ms;
  --shake-ease: cubic-bezier(0.22, 1, 0.36, 1);
  /* success check: see ANIMATION-AND-INTERACTION-GUIDELINES.md §2.5 */

  color-scheme: light;
}

@media (min-width: 64rem) {
  :root { --text-display-xl: 4.5rem; --text-display-xl--line-height: 0.95; }
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --modal-open-dur: 0ms; --modal-close-dur: 0ms;
    --toast-open: 0ms; --toast-close: 0ms;
    --reveal-dur: 0ms;
  }
}

/* Browser surfaces themed from the palette */
@layer base {
  html { background: var(--color-paper); color: var(--color-ink); font-family: var(--font-sans); -webkit-font-smoothing: antialiased; }
  ::selection { background: var(--color-accent-tint); color: var(--color-ink); }
  input, textarea { caret-color: var(--color-accent); }
  :focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  a { text-underline-offset: 0.2em; text-decoration-thickness: 1px; }
  html { scrollbar-color: var(--color-line-strong) transparent; }
  html:has(dialog[open]) { overflow: hidden; } /* scroll lock behind modals */
  .tabular { font-variant-numeric: tabular-nums; }
}
```

The `@media (min-width: 64rem)` override of `--text-display-xl` is the only breakpoint-dependent type token. Tailwind v4 resolves `text-display-xl` through the variable, so the override applies; if the build inlines the value, use `text-display-xl lg:text-[4.5rem] lg:leading-[0.95]` on the poster headline instead (one element).

---

## 11. Motion tokens (summary)

Adopted unchanged from transitions.dev (`_root.css`). Full inventory, triggers and reduced-motion fallbacks are in [ANIMATION-AND-INTERACTION-GUIDELINES.md](./ANIMATION-AND-INTERACTION-GUIDELINES.md).

| Token | Value | Used here for |
|---|---|---|
| `--duration-micro` | 80ms | Button press feedback; shake segment |
| `--duration-quick` | 150ms | Hover colour changes, dialog close, results dimming while refetching |
| `--duration-fast` | 250ms | Dialog open, success panel fade-in |
| `--duration-medium` | 350ms | Toast open (`--toast-open`) |
| (no token) | 280ms | Error shake total and field error reveal (`--shake-dur-*`, `--revert-dur`) |
| `--duration-slow` | 400ms | Skeleton → content reveal |
| `--duration-very-slow` | 500ms | Success check |
| `--ease-smooth-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Dialog, toast, shake, success check |
| `--ease-in-out` | `ease-in-out` | Skeleton reveal, skeleton pulse |
| `--ease-out` | `ease-out` | Hover colour, border colour, error message reveal |
| `--ease-linear` | `linear` | Spinner rotation |

---

## 12. Ticket-stub motif

### 12.1 Where it is used (and only here)

| Surface | Orientation | Stub contents |
|---|---|---|
| Event card (`/events`) | Vertical: stub at the bottom, notches on left and right edges | Price, event code, seats line, Book button |
| Booking card (`/bookings`) | Vertical below `md`; horizontal (stub on the right, notches on top and bottom edges) from `md` | Total, "Cancel booking" button or reason text (status badges sit next to the name) |
| Booking success state (booking dialog) | Vertical, inside the dialog body | Check mark, ticket count, total, event code, booked-at time |

### 12.2 Where it is not used

Navigation bar, filter bar, admin table, all forms and dialogs other than the success state, toasts, badges, skeletons (skeleton cards use the plain card rectangle with a hairline where the stub begins), empty and error states, and the `/login` poster (including the boundary between the poster band and the form). Never as a background pattern, divider elsewhere, or decorative border.

### 12.3 Anatomy

- **Body**: `surface` fill, `radius-md`, no border.
- **Notches**: two semicircular cut-outs, radius `--notch: 10px`, at the stub line on opposite edges, made with a CSS `mask` of two radial gradients (cut-outs show the `paper` page through them).
- **Perforation**: a row of 2px dots in `line` colour, 8px apart, running between the notches, inset by `--notch` from each edge.
- **Stub**: fixed size (`--stub-size`: 7.5rem tall on vertical event cards, 11rem wide on horizontal booking cards).
- **Elevation**: the mask also clips `box-shadow`, so the shadow is applied with `filter: drop-shadow()` on a wrapper element, which follows the masked shape.

### 12.4 CSS

```css
/* Wrapper carries the shadow so it follows the notched silhouette. */
.ticket-wrap { filter: drop-shadow(0 1px 2px rgb(28 25 21 / 0.06)) drop-shadow(0 4px 8px rgb(28 25 21 / 0.06)); }

.ticket {
  --notch: 10px;
  --stub-size: 7.5rem;
  position: relative;
  background: var(--color-surface);
  border-radius: var(--radius-md);
}

/* Vertical ticket: stub at the bottom, notches on left/right edges. */
.ticket--v {
  --cut-y: calc(100% - var(--stub-size));
  -webkit-mask:
    radial-gradient(circle var(--notch) at 0 var(--cut-y), #0000 calc(100% - 0.5px), #000) left / 51% 100% no-repeat,
    radial-gradient(circle var(--notch) at 100% var(--cut-y), #0000 calc(100% - 0.5px), #000) right / 51% 100% no-repeat;
          mask:
    radial-gradient(circle var(--notch) at 0 var(--cut-y), #0000 calc(100% - 0.5px), #000) left / 51% 100% no-repeat,
    radial-gradient(circle var(--notch) at 100% var(--cut-y), #0000 calc(100% - 0.5px), #000) right / 51% 100% no-repeat;
}
.ticket--v .ticket__perforation {
  position: absolute;
  inset-inline: var(--notch);
  top: calc(100% - var(--stub-size) - 1px);
  height: 2px;
  background: radial-gradient(circle, var(--color-line) 1px, transparent 1.25px) 0 50% / 8px 2px repeat-x;
}

/* Horizontal ticket: stub on the right, notches on top/bottom edges. */
.ticket--h {
  --stub-size: 11rem;
  --cut-x: calc(100% - var(--stub-size));
  -webkit-mask:
    radial-gradient(circle var(--notch) at var(--cut-x) 0, #0000 calc(100% - 0.5px), #000) top / 100% 51% no-repeat,
    radial-gradient(circle var(--notch) at var(--cut-x) 100%, #0000 calc(100% - 0.5px), #000) bottom / 100% 51% no-repeat;
          mask:
    radial-gradient(circle var(--notch) at var(--cut-x) 0, #0000 calc(100% - 0.5px), #000) top / 100% 51% no-repeat,
    radial-gradient(circle var(--notch) at var(--cut-x) 100%, #0000 calc(100% - 0.5px), #000) bottom / 100% 51% no-repeat;
}
.ticket--h .ticket__perforation {
  position: absolute;
  block-size: auto;
  inset-block: var(--notch);
  left: calc(100% - var(--stub-size) - 1px);
  width: 2px;
  background: radial-gradient(circle, var(--color-line) 1px, transparent 1.25px) 50% 0 / 2px 8px repeat-y;
}
```

Notes:
- Each gradient covers 51% of the box so the two halves overlap by 2% and leave no seam.
- The perforation element is `aria-hidden="true"`; the ticket's semantics come from its content (`<article>` with a heading).
- The stub must have a fixed size (`--stub-size`) because the notch position is computed from it. A unit price is at most "₹1,00,000.00" (10,000,000 paise) and always fits. A booking total can in theory reach 19 characters (₹1,00,000.00 × 100,000 tickets), which is wider than the 11rem horizontal stub: the total uses `overflow-wrap: anywhere` and the stub content is top-aligned so a wrapped total grows the card height, never overflows it.
- Mask support: all current evergreen browsers support unprefixed `mask`; the `-webkit-` duplicate covers older Safari. If masks are unsupported the card renders as a plain rounded rectangle, which is an acceptable degradation.

---

## 13. Component specifications

State vocabulary used in every table: **default, hover, focus-visible, active, disabled, loading, error**. "n/a" is stated with a reason. Hover styles apply only under `@media (hover: hover)` so touch devices do not get stuck hover states. Transitions referenced below use tokens from section 11.

### 13.1 Button (`components/ui/Button`)

Variants and sizes:

| Variant | Fill / text | Use |
|---|---|---|
| `primary` | `accent` / `on-accent` | The one main action per view: "Book", "Confirm booking", "Log in", "Create account", "New event", "Create event", "Save changes", "Add seats", "Done", "Browse events", "Search" |
| `secondary` | `surface` / `ink`, `border-control` | Alternatives: "Cancel" (dialog footers), "Keep booking", "Keep event", "Close", "View my bookings", "Try again", "Load more events", "Clear filters", "Cancel booking" (booking card, opens confirm) |
| `ghost` | transparent / `ink` | Low-emphasis and icon buttons: dialog close, "Log out", `Menu`, "Filters" disclosure, table row actions |
| `danger` | `danger` / `surface` | Final destructive confirmation only: "Cancel booking" in the confirm dialog, "Delete event" in the delete confirmation |

| Size | Height | Padding x | Text | Icon |
|---|---|---|---|---|
| `sm` | 32px | 12px | `label` | 16 |
| `md` (default) | 40px | 16px | `label` | 16 |
| `lg` | 48px | 20px | `body` weight 600 | 20 |

Touch target: `sm` buttons get a 44×44px hit area via a transparent `::after` inset (or are only used on pointer-fine layouts such as the admin table on `lg`).

States:

| State | primary | secondary | ghost | danger |
|---|---|---|---|---|
| default | `bg-accent text-on-accent` | `bg-surface border-line-strong text-ink` | `text-ink` | `bg-danger text-surface` |
| hover | `bg-accent-hover` | `bg-sunken` | `bg-sunken` | `bg-danger-hover` |
| focus-visible | 2px `focus` outline, 2px offset (all variants) | same | same | same |
| active | `bg-accent-pressed`, `translate-y-px` | `bg-skeleton`, `translate-y-px` | `bg-skeleton` | `bg-danger-pressed`, `translate-y-px` |
| disabled | `bg-disabled text-ink-muted`, no border, `cursor-not-allowed`; label states the reason | same | `text-ink-subtle` | same as primary disabled |
| loading | Label swaps to progress wording ("Booking…", "Saving…", "Logging in…", "Creating account…", "Cancelling…", "Deleting…"), `LoaderCircle` icon spins to the left of the label, `aria-busy="true"`, `aria-disabled="true"` (stays focusable), clicks ignored; width locked with `min-width` equal to the idle width to avoid layout shift | same | same | same |
| error | Buttons have no error state of their own; the error is shown on the field, the form alert or a toast. After a failed mutation the button returns to default so the user can retry. | | | |

Disabled rules:
1. **The label is the reason** when the action is permanently unavailable: the event card's `BookButton` renders `disabled` with the label "Sold out" (`seatsAvailable === 0`) or "Started" (`startsAt <= now` on the client) (REQ-20, FR-75). If both apply, "Started" wins ([DEC-061](../discovery/DECISION-LOG.md)).
2. **Unavailable actions with a longer reason are not rendered; the reason is shown as text instead.** Admin rows for started events show only Delete plus the text "Started events can't be edited." ([DEC-020](../discovery/DECISION-LOG.md), FR-78); bookings that cannot be cancelled show their reason text instead of a Cancel button ([SCREEN-SPECIFICATIONS.md §6.1](./SCREEN-SPECIFICATIONS.md#61-status-display)). `aria-disabled="true"` (focusable) is used only for temporarily blocked controls such as the dialog close button while a request is pending.
3. **Never disable a submit button for validation.** Submit stays enabled; submitting shows field errors. Submit is only `aria-disabled` while the request is pending (loading state).

Transitions: `background-color`, `border-color`, `color` over `--duration-quick` `--ease-out`; `transform` (press) over `--duration-micro`. Never `transition: all`.

### 13.2 Input (`components/ui/Input`)

Anatomy: `<label>` (`label` style, `ink`) above; control (40px high, `px-3`, `bg-surface`, `border-control`, `radius-sm`, `body`); optional helper text below (`body-sm`, `ink-muted`); inline field error below (13.15). Optional leading adornment (icon `Search` in the filter bar Name field, "₹" text prefix for price inputs, `inputmode="decimal"`).

| State | Style / behaviour |
|---|---|
| default | `border-line-strong`, placeholder `ink-subtle` |
| hover | `border-ink-muted` |
| focus-visible | 2px `focus` outline, 2px offset; border stays (no colour change, so focus never reads as error) |
| active | n/a (text fields have no pressed state; typing is the active state) |
| disabled | `bg-disabled`, `text-ink-muted`, `cursor-not-allowed`; reason shown in helper text. Used only for fields locked by state (none in current screens; `capacity` is shown read-only as text on edit, not as a disabled input, per [DEC-013](../discovery/DECISION-LOG.md)) |
| loading | n/a for the field; while the form submits, fields become `readOnly` (not disabled) so values stay readable and focusable |
| error | `aria-invalid="true"`, `border-error` (border + 1px inset shadow in `danger`), message below via `aria-describedby`; shake once on submit (see animation guidelines §2.4) |

Types used: `text`, `email` (`autocomplete="email"`), `password` (`autocomplete="current-password"` / `new-password`, 8–72 chars, [DEC-022](../discovery/DECISION-LOG.md)), `number` (`seats`: `min=1`, `max` = 100,000 − current `capacity` ([DEC-055](../discovery/DECISION-LOG.md)); `capacity`: `min=1`, `max=100000`; both `inputmode="numeric"`, `step="1"`), `url` (`imageUrl`), `<textarea>` (`description`, max 2000, with a live "n / 2000" counter in `data-sm`).

### 13.3 Select (`components/ui/Select`)

Native `<select>` (keyboard and screen-reader behaviour for free), `appearance: none`, same box as Input, `ChevronDown` 16px at right (`pointer-events: none`), `pr-9`.

Options: category filter starts with "All categories" (empty value) followed by the six categories in enum order with display labels Concert, Conference, Sports, Theatre, Comedy, Other. Admin form category select has no empty option (required).

| State | Style / behaviour |
|---|---|
| default | As Input default; chevron `ink-muted` |
| hover | `border-ink-muted`; chevron `ink` |
| focus-visible | 2px `focus` outline |
| active | Native option list opens (browser-styled) |
| disabled | As Input disabled |
| loading | n/a (options are static enum values) |
| error | As Input error |

### 13.4 Date input

Native controls, styled like Input, `color-scheme: light`, `::-webkit-calendar-picker-indicator` tinted to `ink-muted` (opacity), 40px high.

| Use | Control | Conversion to API |
|---|---|---|
| Filter "From" / "To" (`/events`) | `<input type="date">` | `from` = local start of day → `toISOString()`; `to` = local 23:59:59.999 of that day → `toISOString()` (API ranges are inclusive; [DEC-061](../discovery/DECISION-LOG.md)) |
| Admin `startsAt` | `<input type="datetime-local">`, `min` = now (local, minute precision) | `new Date(value).toISOString()` (UTC, [DEC-017](../discovery/DECISION-LOG.md)) |

| State | Style / behaviour |
|---|---|
| default / hover / focus-visible | As Input |
| active | Native picker opens |
| disabled | As Input disabled |
| loading | n/a |
| error | As Input error; client check "End date must be on or after the start date." mirrors the API's 400 for `from > to`; admin "Choose a date and time in the future." mirrors [DEC-020](../discovery/DECISION-LOG.md) |

### 13.5 Number stepper (booking dialog `tickets`)

Anatomy: label "Tickets"; a 48px-high group on `sunken` well: `[ − ]` ghost icon button (aria-label "Decrease tickets"), centre `<input type="number" inputmode="numeric" min="1" max={seatsAvailable} step="1">` in `data-lg` mono, centred, 4rem wide, `[ + ]` ghost icon button (aria-label "Increase tickets"); helper text below: "{n} seats left" (`body-sm`, `ink-muted`; `warning` when ≤ 10). Range 1 to `seatsAvailable`, no other cap ([DEC-019](../discovery/DECISION-LOG.md)). The live total line below uses `data-lg` and updates instantly.

| State | Style / behaviour |
|---|---|
| default | Value 1 on open; group `border-control`, `radius-sm` |
| hover | Buttons: `bg-skeleton`; input: `border-ink-muted` |
| focus-visible | Focus outline on the focused part (button or input), not on the whole group |
| active | Buttons `bg-line`, `translate-y-px` |
| disabled | `−` disabled at 1; `+` disabled at `seatsAvailable`; the helper text ("{n} seats left") is the visible reason. Whole stepper read-only while the booking request is pending |
| loading | Stepper `readOnly`, buttons `aria-disabled` during the booking request |
| error | `aria-invalid` and the copy from [SCREEN-SPECIFICATIONS.md §5.4](./SCREEN-SPECIFICATIONS.md#54-booking-dialog): non-integer or < 1 → "Enter a whole number of tickets, 1 or more."; above max → "Only {seatsAvailable} seats are left." (no silent clamping); after a 409 `INSUFFICIENT_SEATS` the max updates from refetched data |

Keyboard: native number input arrows; `+`/`−` buttons are in tab order.

### 13.6 Card: event card (`features/events/EventCard`)

Semantics: `<article aria-labelledby="event-{id}-name">` inside a `<ul role="list">` grid (`EventCard`, containing `BookButton`). Ticket motif vertical (section 12).

Anatomy (top to bottom):

| # | Part | Spec |
|---|---|---|
| 1 | Poster | Aspect 16:10, top corners `radius-md`. `imageUrl` → `<img alt="" loading="lazy" decoding="async">` `object-fit: cover` (decorative; the name is the heading). Missing `imageUrl` or image `error` → category placeholder: category stock fill, category word in `display-md` Besley, category ink colour, bottom-left with 16px inset. |
| 2 | Badges on poster | Top-left: category badge. Top-right: "Sold out" stamp when `seatsAvailable === 0`. |
| 3 | Name | `<h2>` `title` (Besley 700), `line-clamp-2`, `ink` (page `h1` is the only heading above it) |
| 4 | When | `CalendarDays` 16 + `formatDateTime(startsAt)`, `body-sm`, `ink-muted`, proportional figures |
| 5 | Where | `MapPin` 16 + venue, `body-sm`, `ink-muted`, single line `truncate` with `title` attribute holding the full venue |
| 6 | Perforation | Section 12 |
| 7 | Stub row 1 | Price `data` (`formatPrice(ticketPriceCents)`) left; event code `data-sm` `ink-muted` right |
| 8 | Stub row 2 | Seats line `data-sm` `ink-muted`: "{seatsAvailable} of {capacity} seats left"; ≤ 10 left → "Only {n} seats left" in `warning`; sold out → "Sold out". `BookButton` (`primary`, `md`) right-aligned; full width below `sm` |

`description` is not shown on the card (keeps cards scannable); it appears in the booking dialog, clamped to 4 lines (`line-clamp-4`, body scrolls).

| State | Style / behaviour |
|---|---|
| default | `ticket-wrap` drop shadow on `paper` |
| hover | None on the card (the card is not a link; only the Book button is interactive). Book button has its own hover. |
| focus-visible | On the Book button only |
| active | On the Book button only |
| disabled | Book button disabled with label "Sold out" / "Started" (13.1 rule 1); card content stays full contrast |
| loading | Skeleton card (13.12) in the same grid slot |
| error | Image load failure → placeholder poster (no error message). Data errors are handled at the grid level (13.14) |

Booking card (`features/bookings/BookingCard`) uses the same parts with: name `<h2>` `title-sm` (`tabindex="-1"` so focus can land on it after a cancel); when/where lines; "{tickets} × {unit price}" and event code in `data-sm`; "Booked {formatDateTime(createdAt)}" `body-sm`; stub: total `data` (`formatPrice(totalPriceCents)`), and the "Cancel booking" button (`secondary`, `sm`) only when `canCancel(booking, now)` (`status === 'CONFIRMED'`, `event.startsAt > now`, `!event.isDeleted`; FR-77). Status badge next to the name. Secondary reason text (`body-sm`, `ink-muted`) and badges follow [SCREEN-SPECIFICATIONS.md §6.1](./SCREEN-SPECIFICATIONS.md#61-status-display): cancelled bookings show "Cancelled {cancelledAt}"; whenever `event.isDeleted` the "Event removed" badge is added. Deleting an upcoming event cancels its bookings (Cancelled + Event removed); deleting a started event leaves them CONFIRMED but not cancellable (Confirmed + Event removed + "Event has started") ([DEC-057](../discovery/DECISION-LOG.md)).

### 13.7 Dialog (`components/ui/Dialog`)

Native `<dialog>` opened with `showModal()` ([DEC-039](../discovery/DECISION-LOG.md)): built-in focus trap, `Escape`, top layer, `::backdrop`.

Anatomy: `bg-surface`, `radius-lg`, `shadow-overlay`, width per variant (`dialog-sm` / `md` / `lg`), `max-height: calc(100dvh - 2rem)`, margin 16px on mobile. Header (24px padding): title `<h2>` `display-md` (event name in booking dialog) or `title-sm` (confirm dialogs), `X` ghost icon button top-right (aria-label "Close"). Body: 24px horizontal padding, scrolls internally. Footer: hairline top border, actions right-aligned (`secondary` then `primary`/`danger`) on `sm`+; below `sm` stacked full-width in the same DOM order (safe action first, primary action last, closest to the thumb; [RESPONSIVE-AND-ACCESSIBILITY.md §2.6](./RESPONSIVE-AND-ACCESSIBILITY.md#26-dialogs-all)). `aria-labelledby` → title, `aria-describedby` → first body paragraph for confirm dialogs.

Variants in use: `BookingDialog` (form → success state), `CancelBookingDialog`, `EventFormDialog` (create/edit), `AddSeatsDialog`, `DeleteEventDialog` (for an upcoming event states that confirmed bookings will be cancelled; for a started event states that bookings are kept, FR-78, [DEC-057](../discovery/DECISION-LOG.md)). The dialog title `<h2>` is the event name in the booking dialog.

| State | Style / behaviour |
|---|---|
| default (open) | Modal open transition (06-modal); initial focus: first form field, or the least destructive button ("Keep booking", "Keep event") in confirm dialogs |
| hover | n/a for the container; controls have their own |
| focus-visible | On contained controls; focus is trapped by the browser |
| active | n/a |
| disabled | n/a for the container; while a request is pending, `Escape`/close are blocked (the `cancel` event is `preventDefault`ed and the close button is `aria-disabled`) so the outcome is never hidden |
| loading | Primary button loading state; fields `readOnly` |
| error | Form-level alert (13.16) in the dialog's alert area (above the footer) for non-field errors (`INSUFFICIENT_SEATS`, `EVENT_STARTED`, `NOT_FOUND`, `ALREADY_CANCELLED`, `FORBIDDEN`, network/`INTERNAL_ERROR`); `EVENT_CODE_TAKEN` is mapped to the `code` field instead; field errors inline |

On close, the component explicitly focuses the invoking control (for example the Book button, NFR-04, [DEC-063](../discovery/DECISION-LOG.md)); it does not rely on browser focus restoration. If the invoking control no longer exists or is disabled, focus moves to the fallback listed in [RESPONSIVE-AND-ACCESSIBILITY.md §4.6](./RESPONSIVE-AND-ACCESSIBILITY.md#46-focus-management-for-dialog) (booking card heading after a cancel, page `<h1>` after a delete).

### 13.8 Table (`features/admin/AdminEventTable`)

`<table>` with `<caption class="sr-only">Events, including past events</caption>` and explicit table roles so semantics survive the stacked layout ([RESPONSIVE-AND-ACCESSIBILITY.md §2.4](./RESPONSIVE-AND-ACCESSIBILITY.md#24-admin-table-on-mobile)). Below `md` rows render as stacked blocks (label left, value right via `data-label`); from `md` it is a normal table (Category column hidden at `md`).

Columns: Name / Code (`<th scope="row">`; name `body` weight 600, code beneath in `data-sm`), Starts (`formatDateTime`, proportional figures), Category (badge), Price (`data`, right-aligned), Seats ("{seatsAvailable} / {capacity}", `data-sm`, right-aligned), Status (badge: "Started", "Sold out" or "Upcoming", 13.9), Actions (ghost `sm` buttons with icon + visible text: `Pencil` Edit, `Armchair` Add seats, `Trash2` Delete; accessible names include the event name, e.g. "Edit Arijit Live"). Header row: `bg-sunken`, `label` style, `ink`. Rows: 52px min height, `border-hairline` bottom. Sort fixed `startsAt` ascending (API).

| State | Style / behaviour |
|---|---|
| default | `bg-surface` rows |
| hover | Row `bg-sunken` (instant, no transition): aids tracking across a wide row; rows themselves are not clickable |
| focus-visible | On action buttons; the scroll region shows the focus outline when focused |
| active | On action buttons |
| disabled | Started events: Edit and Add seats are not rendered; the Actions cell shows the text "Started events can't be edited." (`body-sm`, `ink-muted`) and Delete ([DEC-020](../discovery/DECISION-LOG.md), 13.1 rule 2) |
| loading | Header + 6 skeleton rows with bars sized to each column |
| error | Section error state (13.14) replaces the table body; header remains |

Pagination: the admin list uses the same `page`/`pageSize` API (`pageSize=50`, the maximum allowed, [DEC-058](../discovery/DECISION-LOG.md)) with a "Load more events" secondary button below the table ([DEC-024](../discovery/DECISION-LOG.md)).

### 13.9 Badge (`components/ui/Badge`)

Static, non-interactive `<span>`: `caption` style, 22px high, `px-2`, `radius-xs`, optional 14px icon left. Badges never receive focus, so hover, focus-visible, active, disabled and loading are **n/a**; the "error" meaning is carried by its variant text.

| Variant | Fill / text | Icon | Label |
|---|---|---|---|
| category (×6) | category stock / category ink | none | "Concert", "Conference", "Sports", "Theatre", "Comedy", "Other" |
| `CONFIRMED` | `success-bg` / `success` | `Check` | "Confirmed" |
| `CANCELLED` | `cat-other-bg` / `ink-muted` | `X` | "Cancelled" |
| sold out (stamp) | `inverse` / `on-inverse`, `data-sm` uppercase mono, letter-spacing 0.06em | none | "SOLD OUT" (`aria-label="Sold out"`) |
| started | transparent, `border-control` / `ink-muted` | `Clock` | "Started" |
| upcoming (admin Status column) | transparent, `border-control` / `ink-muted` | `CalendarDays` | "Upcoming" |
| event removed | `warning-bg` / `warning` | `TriangleAlert` | "Event removed" |

### 13.10 Navigation bar (header in `AppLayout`)

Not sticky (avoids obscuring focused elements, WCAG 2.4.11), solid `bg-paper`, `border-hairline` bottom, 64px high on `lg`+, 56px below. First focusable element: "Skip to main content" link (visually hidden until focused).

Layout from `lg`: wordmark left (Besley 700, 1.25rem, `ink`; product name "Box Office" (DEC-068)) linking to `/events`; primary links: "Events" (`/events`), "My bookings" (`/bookings`), "Manage events" (`/admin/events`, rendered only when `user.role === 'ADMIN'`, [DEC-041](../discovery/DECISION-LOG.md)); right: user name (`body-sm`, `ink-muted`) with an "Admin" neutral text label for admins, and "Log out" ghost button with `LogOut` icon. Below `lg` (360 and 768 px): wordmark + a `Menu` ghost button (`aria-expanded`, `aria-controls`) that discloses the links, user name and Log out in a vertical list on `bg-paper` below the header; it closes on navigation and on `Escape`, returning focus to the button (no animation). `<nav aria-label="Main">`. Not rendered on `/login`.

| State | Link style |
|---|---|
| default | `label` style, `ink-muted`, 44px tall hit area |
| hover | `ink`, 2px underline in `line-strong` (offset 6px) |
| focus-visible | 2px `focus` outline |
| active (current route) | `ink`, 2px underline in `accent`, `aria-current="page"` |
| active (pressed) | Same as hover; no transform |
| disabled | n/a (links are either rendered or not) |
| loading | n/a; route data loading is shown by the page skeleton |
| error | n/a; a 401 on any request except the login/register forms logs out and redirects to `/login` ([DEC-041](../discovery/DECISION-LOG.md), [DEC-060](../discovery/DECISION-LOG.md)) |

### 13.11 Toast (`components/ui/Toast`)

Region: one `role="status"` (polite) region mounted at app start; fixed, bottom-right with 24px inset on `sm`+, bottom-centre full-width minus 16px below `sm`; stacks up to 3 (newest at the bottom, oldest removed when a fourth arrives). Toast: `bg-inverse`, `text-on-inverse`, `radius-md`, `shadow-overlay`, max-width 24rem, padding 12px 16px, icon (20px, `toast-success` or `toast-info`) + message (`body-sm`, 1–2 lines). No buttons or links inside, so auto-dismiss is not a timing barrier ([RESPONSIVE-AND-ACCESSIBILITY.md §4.5](./RESPONSIVE-AND-ACCESSIBILITY.md#45-status-messages)).

Used only for success outcomes of actions whose surface has gone; exact copy is owned by [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md): "Welcome, {name}. Your account is ready.", "Booking cancelled. {n} tickets released.", "Event created.", "Changes saved.", "Added {seats} seats to {name}.", "Event deleted. Its confirmed bookings were cancelled." (upcoming event) / "Event deleted. Its bookings are kept as history." (started event, [DEC-057](../discovery/DECISION-LOG.md)). Never used for errors (errors stay inline or in a dialog/form alert, SCREEN-SPECIFICATIONS P7), for booking success (the dialog success state shows it) or for session expiry (a notice on `/login`, 13.16). `toast-danger` is therefore not used by any current toast; it is kept only for the contrast table.

| State | Style / behaviour |
|---|---|
| default | Toast open transition (22-toast); announced through the polite `role="status"` region; auto-dismiss after 5 s (toast close transition) |
| hover | Auto-dismiss timer pauses while the pointer is over the toast region |
| focus-visible / active / disabled | n/a (no interactive content) |
| loading | n/a (toasts report finished outcomes; in-progress feedback lives on the button) |
| error | n/a (errors are never toasts) |

### 13.12 Skeleton (`components/ui/Skeleton`)

Bars of `bg-skeleton`, `radius-xs`, pulsing (`animate-skeleton-pulse`). Composite skeletons mirror real layouts exactly so the reveal is layout-free: event card skeleton (poster block 16:10, name bar 70% × 22px, two meta bars 50%/40% × 14px, hairline, stub bars), booking card skeleton, table row skeleton. Container gets `aria-busy="true"` and a visually hidden live text "Loading events…" / "Loading your bookings…".

| State | Behaviour |
|---|---|
| default | Pulsing bars (reduced motion: static bars) |
| hover / focus-visible / active / disabled | n/a (not interactive, `aria-hidden` bars) |
| loading | This *is* the loading state: shown only when a query has no cached data (`isPending`); background refetches keep current content (dimmed) instead |
| error | Replaced by the Error state (13.14) |

Counts: `/events` shows 6 card skeletons (3 appended on "Load more events"); `/bookings` 3; admin table header + 6 rows.

### 13.13 Empty state

`EmptyState` (`components/EmptyState`). Centered block in the content area, max-width 28rem, `py-12`: `title-sm` heading (Besley), one `body` line (`ink-muted`) that explains what to do, at most one action. No illustrations. Copy is owned by [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md) (§5.5, §6.4, §7.4):

| Where | Heading | Action |
|---|---|---|
| `/events`, no events at all | "No upcoming events yet." | none for users; admins: inline link "Create an event" → `/admin/events` |
| `/events`, filters match nothing | "No events match these filters." | "Clear filters" (`secondary`) |
| `/bookings`, none | "You haven't booked anything yet." | "Browse events" (`primary`) |
| `/admin/events`, none | "No events yet." | "New event" (`primary`, `CirclePlus`) |

States: the action button follows 13.1; the block itself has no interactive states (hover, focus-visible, active, disabled, loading, error: n/a). It is announced through the region's live text when results change ("0 events found").

### 13.14 Error state (section-level)

`ErrorState` (`components/ErrorState`). Replaces a list/table when its query fails. Block layout like Empty state: `CircleAlert` 20px `danger`, `title-sm` heading "We couldn't load events." / "We couldn't load your bookings.", `body` reason line from the [SCREEN-SPECIFICATIONS.md §3.2](./SCREEN-SPECIFICATIONS.md#32-global-feedback) map (network: "Can't reach the server. Check your connection and try again."; `INTERNAL_ERROR`: "Something went wrong on our side. Try again in a moment."; `FORBIDDEN`: the permission copy); "Try again" `secondary` button with `RefreshCw` calls `refetch()`. Container `role="alert"`. A failed "Load more" shows a compact inline version under the loaded items ("Couldn't load more events." + "Try again").

| State | Behaviour |
|---|---|
| default | As above |
| hover / focus-visible / active | On the "Try again" button (13.1) |
| disabled | n/a |
| loading | "Try again" shows its loading state while refetching; the block stays until data arrives |
| error | A repeated failure keeps the block and shakes it once (12-error-state-shake) so the user sees the retry happened |

401 is never shown here: it logs out globally ([DEC-041](../discovery/DECISION-LOG.md)). 403 on `/admin/events` cannot occur for non-admins because `RequireAdmin` redirects first.

### 13.15 Inline field error

Below the control: `CircleAlert` 16px + message, `body-sm`, `danger`, `id="{field}-error"`, referenced by the control's `aria-describedby`; control gets `aria-invalid="true"` and `border-error`. Messages come from the client check or from the server `details[{ field, message }]` mapped by `field` name ([DEC-040](../discovery/DECISION-LOG.md)); `EVENT_CODE_TAKEN` maps to `code`, `EMAIL_TAKEN` maps to `email`. On a failed submit, focus moves to the first invalid field and invalid fields shake once.

| State | Behaviour |
|---|---|
| default | Hidden (no reserved space; the error pushes content down by one line, accepted) |
| hover / focus-visible / active / disabled | n/a (text, not interactive) |
| loading | Kept visible while a resubmit is pending; cleared only when the new response arrives |
| error | Visible. Cleared for that field as soon as its value changes. Does **not** auto-revert on a timer (the transitions.dev default hold-and-revert is switched off; see animation guidelines §2.4) |

Copy rules: name the problem and the fix ("Enter a valid email address.", "Use 8 to 72 characters.", "This event code is already in use. Choose another."). The exact copy for every field and error code is owned by [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md); the UI shows its own copy mapped from `error.code` and uses the server `message` only as a fallback ([DEC-063](../discovery/DECISION-LOG.md)).

### 13.16 Form-level alert (supporting)

Used in dialogs and on `/login` for errors not tied to a field (e.g. "Invalid email or password." on the login form's 401, which never triggers global logout ([DEC-060](../discovery/DECISION-LOG.md)); `RATE_LIMITED`: "Too many attempts. Wait a minute, then try again."): `bg-danger-bg`, `text-ink` body with `danger` `CircleAlert` icon and bold first sentence, `radius-md`, padding 12px, `role="alert"`. Info variant (`info-bg`/`info`, `Info` icon, `role="status"`) for neutral notices, e.g. the `/login` session notice "Your session has ended. Log in again to continue." after a global 401 logout. Also used for non-blocking dialog notices such as "This event just sold out." No coloured side border.

### 13.17 Feature compositions (screen component → spec)

Every component named in [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md) and [FRONTEND-ARCHITECTURE.md §8](./FRONTEND-ARCHITECTURE.md#8-component-inventory) is built from the parts above:

| Component | Built from | Notes |
|---|---|---|
| `AppLayout` | 13.10 nav, skip link, `<main id="main">` | |
| `LoginPage`, `AuthForm` | Section 14, Input (13.2), Button, form-level alert (13.16) | |
| `EventFilters` | `<form role="search" aria-label="Filter events">` on `bg-sunken`, `radius-md`, padding 16px; Input (Name with `Search` adornment, Venue, Min/Max price with "₹" prefix), Select (13.3), date inputs (13.4); `primary` "Search" and `secondary` "Clear filters" (only when a filter is applied) | Below `sm`: collapsed behind a `ghost` "Filters ({n} active)" disclosure button with `ChevronDown` (`aria-expanded`, `aria-controls`); no animation |
| `EventCard`, `BookButton` | 13.6, ticket motif (12), Badge (13.9), Button rule 1 (13.1) | |
| `BookingDialog` | Dialog (13.7), stepper (13.5), live total line `data-lg` (`aria-live="polite"`), success stub (12.1) with check (animation guidelines §2.5) | |
| `BookingCard`, `CancelBookingDialog` | 13.6 booking card, Badge, Dialog `dialog-sm`, `danger` "Cancel booking" | |
| `AdminEventTable` | Table (13.8), Badge, ghost `sm` buttons | |
| `EventFormDialog` | Dialog `dialog-lg`, Input, Select, date input, `<textarea>` with counter | Capacity shown as read-only text on edit |
| `AddSeatsDialog` | Dialog `dialog-md`, number Input, preview line `data` (`aria-live="polite"`) | `max` = 100,000 − capacity ([DEC-055](../discovery/DECISION-LOG.md)) |
| `DeleteEventDialog` | Dialog `dialog-sm`, `danger` "Delete event" | |
| `EmptyState`, `ErrorState` | 13.13, 13.14 | |
| "Load more events" | `secondary` `md` Button centred below the grid/table; end-of-list text `body-sm` `ink-muted` | |

---

## 14. `/login` poster (summary)

`LoginPage` + `AuthForm`. `lg`+: left 7/12 is a full-height **vermilion field** (`bg-accent`) with the wordmark as headline in `display-xl` Besley 800 ("Box Office", working name pending owner confirmation), `on-inverse` colour (4.66:1), and one `body-lg` supporting line (max 36ch): "Book seats for concerts, talks, matches and shows."; right 5/12 on `paper` holds the form (`container-form`): `h1` ("Log in" / "Create an account", `display-lg`), optional session notice (13.16 info), fields, a full-width `primary` `lg` submit ("Log in" / "Create account"), and the mode-switch text link below it ("New here? Create an account" / "Already have an account? Log in", `accent-ink`). Below `lg`: the poster becomes a band at the top (padding 32px, headline `display-xl` at 3rem) above the form. No ticket perforation anywhere on this page, no animation on load ([DEC-037](../discovery/DECISION-LOG.md)). Focus outlines inside the field use `focus-on-dark`. Copy: [SCREEN-SPECIFICATIONS.md §4](./SCREEN-SPECIFICATIONS.md#4-login--login-and-register).

---

## Open points

1. **Product name.** Resolved by DEC-068: "Box Office".
2. **Rupee sign coverage.** Resolved by DEC-061 (verify ₹ at implementation; system-font fallback per glyph accepted).
3. **New dependencies to record.** Resolved by DEC-061 (`lucide-react`, Fontsource fonts, `@axe-core/playwright`).
4. **"Started" vs "Sold out" precedence.** Resolved by DEC-061 ("Started" wins).
5. **Date filter conversion.** Resolved by DEC-061 (local start/end of day → ISO UTC).
