# Animation and Interaction Guidelines

Motion and feedback rules for the Event Ticket Booking System frontend. Companion to [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) (tokens in its sections 10 and 11).

| Item | Value |
|---|---|
| Decision | [DEC-037](../discovery/DECISION-LOG.md): CSS only, transitions.dev patterns and motion tokens, `prefers-reduced-motion` honoured, no GSAP, no React Bits |
| Patterns adopted | 06 Modal, 22 Toast, 14 Skeleton reveal, 12 Error state shake, 10 Success check (transitions.dev) |
| Requirements served | REQ-20, REQ-21, REQ-22 (feedback on book, cancel, admin actions), REQ-23 (UX quality), NFR-04 (reduced motion, focus handling) in [PRODUCT-REQUIREMENTS.md](../01-product/PRODUCT-REQUIREMENTS.md) |
| Animation dependencies | None. Plain CSS transitions/keyframes plus a few lines of class toggling in React components |

Snippets are copied from the installed transitions.dev skill into `frontend/src/styles/transitions.css` for the five patterns used (the skill's licence permits use in projects; it forbids redistributing the library itself, so only the five snippets are copied, not the whole library). Selectors, enumerated properties and `prefers-reduced-motion` guards stay as shipped; the adaptations below are the only changes.

---

## 1. Principles

1. **Motion reports state; it never decorates.** Every animation answers "what just changed?": a surface opened, content arrived, an input was rejected, a booking succeeded. If it answers nothing, it does not ship.
2. **Fast in, faster out.** Opening uses the open clock, closing the shorter close clock (dialog 250ms / 150ms; toast 350ms / 250ms). Nothing in the task flow exceeds 500ms, and nothing blocks input while it plays.
3. **One authored moment.** The booking success check is the only celebratory motion in the product. Everything else is functional and brief.
4. **Only `transform`, `opacity` and `filter` animate** (plus colour properties for hover). Never width, height, top/left, margin or layout.
5. **Reduced motion means no movement.** Under `prefers-reduced-motion: reduce`, every pattern below becomes an instant state change; the information is still conveyed by content, text and focus.

---

## 2. Motion inventory

Every animation in the product is listed here. Anything not listed must not animate (section 6).

| # | Transition | Trigger | Element | Tokens | transitions.dev ref | Reduced-motion fallback |
|---|---|---|---|---|---|---|
| M1 | Dialog open | `Dialog` `open` becomes true (Book click; Create/Edit/Add seats/Delete click; Cancel click on booking card) | `<dialog class="t-modal">` and its `::backdrop` | `--modal-open-dur` 250ms, `--modal-scale` 0.96, `--modal-ease` (= `--ease-smooth-out`) | 06-modal | Instant: durations set to 0ms in `:root`; dialog appears at full scale/opacity |
| M2 | Dialog close | Close button, `Escape` (`cancel` event), backdrop click is **not** a close trigger, Done/Keep booking, successful admin submit | Same | `--modal-close-dur` 150ms, `--modal-scale-close` 0.96 | 06-modal | Instant; `dialog.close()` runs without the timeout delay (reads 0ms) |
| M3 | Toast open | A success toast is pushed (register welcome, cancel success, admin create/edit/add seats/delete success); toasts never carry errors | `.t-toast` | `--toast-open` 350ms, `--toast-distance` 16px, `--toast-scale` 0.97, `--toast-blur` 2px, `--toast-ease` | 22-toast | Instant appear |
| M4 | Toast close | Auto-dismiss timer (5 s, paused while hovered), overflow beyond 3 toasts (toasts have no buttons) | `.t-toast` | `--toast-close` 250ms | 22-toast | Instant removal |
| M5 | Skeleton pulse | List/table query `isPending` with no cached data | Skeleton bars | `--pulse-dur` 1000ms, `--pulse-min` 0.5, `ease-in-out`, infinite | 14-skeleton-reveal | Static bars, no pulse |
| M6 | Content reveal | Data arrives after a skeleton was visible (first load, "Load more" batch) | Newly rendered event cards / booking cards / table rows | `--reveal-dur` 400ms, `--reveal-blur` 2px, `--reveal-ease` (`ease-in-out`) | 14-skeleton-reveal (adapted, see 3.3) | Instant |
| M7 | Error shake | Submit with invalid fields (client or server `details`); form-level alert on `/login` (login 401 and other non-field errors except `RATE_LIMITED`); repeated failure of a section "Try again" | `.t-input` on each invalid field's bordered box; the form-level alert; the section error block | `--shake-distance` 6px, `--shake-overshoot` 4px, `--shake-dur-a` 80ms, `--shake-dur-b` 60ms (280ms total), `--shake-ease` | 12-error-state-shake (adapted, see 3.4) | No shake; red border, icon and message appear instantly; focus moves to the first invalid field |
| M8 | Error message reveal | Same as M7 | `.t-error-msg` (inline field error) | opacity over `--revert-dur` 280ms `--ease-out` (reveal only; `--revert-dur` is added to `:root` with the copied snippet) | 12-error-state-shake | Instant |
| M9 | Success check | `POST /api/events/:id/book` returns 201 | Check icon in the booking dialog success stub | `--check-*` defaults: 500ms (`--duration-very-slow`), rotate from 80deg, Y-bob 40px, blur from 10px (`--blur-large` family), path draw 500ms after 80ms delay | 10-success-check | Check shown fully drawn, static |
| M10 | Success panel fade | Same as M9 (form body replaced by the success stub) | Success stub container | opacity 0 → 1, `--duration-fast` 250ms, `--ease-smooth-out` | (token-only; no pattern) | Instant |
| M11 | Refetch dim | A query refetches while previous data is still shown (filters changed, refetch after book/cancel) | Results grid / bookings list / table body | opacity 1 → 0.6 over `--duration-quick` 150ms `--ease-out`, with a 150ms `transition-delay` so fast responses never flash | (token-only) | Instant dim (no fade) after the same 150ms delay; `aria-busy="true"` either way |
| M12 | Hover colour | Pointer enters/leaves an interactive control | Buttons, links, nav links, inputs (border), stepper buttons | `--duration-quick` 150ms, `--ease-out`; properties: `background-color`, `border-color`, `color`, `text-decoration-color` | (token-only) | Kept: colour change without movement is not motion; it may stay at 150ms |
| M13 | Press feedback | `:active` on buttons and stepper buttons | Same | `transform: translateY(1px)` over `--duration-micro` 80ms | (token-only) | No translate; the pressed colour still applies |
| M14 | Spinner | Button in loading state | `LoaderCircle` icon | Tailwind `animate-spin` (1s, `linear`) | (token-only; `--ease-linear` usage) | `motion-reduce:animate-none`; the loading label ("Booking…") carries the state |

### 2.1 Dialog (M1, M2): native `<dialog>` wiring

The transitions.dev modal toggles `.is-open` / `.is-closing`. With a native `<dialog>` ([DEC-039](../discovery/DECISION-LOG.md)) the element is `display: none` until `showModal()`, so the open class must be added after a reflow:

```ts
// components/ui/Dialog.tsx (sketch)
const ms = (name: string, fallback: number) => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(v) ? v : fallback;
};

function openDialog(el: HTMLDialogElement) {
  el.classList.remove("is-closing");
  el.showModal();
  void el.offsetWidth;            // reflow so the transition starts from the pre-open scale
  el.classList.add("is-open");
}

function closeDialog(el: HTMLDialogElement, onClosed: () => void) {
  el.classList.remove("is-open");
  el.classList.add("is-closing");
  window.setTimeout(() => {
    el.classList.remove("is-closing");
    el.close();
    onClosed();                   // the Dialog component then explicitly focuses the trigger or its fallback (DEC-063)
  }, ms("--modal-close-dur", 150)); // reads 0ms under reduced motion
}

// Escape fires `cancel`, which would close instantly: intercept it.
el.addEventListener("cancel", (e) => {
  e.preventDefault();
  if (!isPending) closeDialog(el, onClose); // blocked while a request is in flight
});
```

Backdrop (added next to the copied snippet):

```css
.t-modal::backdrop {
  background: rgb(28 25 21 / 0.45);
  opacity: 0;
  transition: opacity var(--modal-open-dur, 250ms) var(--modal-ease, cubic-bezier(0.22, 1, 0.36, 1));
}
.t-modal.is-open::backdrop { opacity: 1; }
.t-modal.is-closing::backdrop {
  opacity: 0;
  transition-duration: var(--modal-close-dur, 150ms);
}
@media (prefers-reduced-motion: reduce) { .t-modal::backdrop { transition: none; } }
```

The literal fallbacks inside `var()` matter: older engines do not let `::backdrop` inherit custom properties from the dialog.

Backdrop clicks do not close dialogs (a stray click must not discard a half-filled event form or hide a pending booking). Close via the `X`, `Escape` or the footer buttons.

### 2.2 Toast (M3, M4)

Pure CSS per 22-toast. React mounts the toast without `.is-open`, adds it on the next animation frame, and on dismiss removes `.is-open` and unmounts after `--toast-close`. Other toasts in the stack move to their new position instantly (no layout animation). Timers pause on hover. Toasts are success-only and contain no buttons ([DESIGN-SYSTEM.md 13.11](./DESIGN-SYSTEM.md#1311-toast-componentsuitoast)); errors use inline, form-level or dialog alerts.

### 2.3 Skeleton reveal (M5, M6): adaptation

The 14-skeleton-reveal snippet stacks skeleton and content absolutely in one slot, which requires the content height to be known in advance. Event cards, booking cards and table rows have variable heights, so the adaptation is:

- The pulse keyframes (`t-skel-pulse`) and tokens are used unchanged, with `--pulse-count` replaced by `infinite` (network time is unknown).
- When data arrives, skeletons unmount and real items mount with a one-shot entry animation using the same tokens:

```css
.reveal-enter {
  animation: reveal-in var(--reveal-dur) var(--reveal-ease) both;
}
@keyframes reveal-in {
  from { opacity: 0; filter: blur(var(--reveal-blur)); }
  to   { opacity: 1; filter: blur(0); }
}
@media (prefers-reduced-motion: reduce) { .reveal-enter { animation: none; } }
```

- `.reveal-enter` is applied only to items that replace a visible skeleton. Items served from the TanStack Query cache, and items already on screen when a refetch completes, render without animation.
- No stagger: the batch reveals together (an orchestrated sequence would delay the task).

### 2.4 Error shake (M7, M8): adaptation

12-error-state-shake ships an auto-revert: after `--revert-hold` (3 s) the error border and message fade away. **Auto-revert is disabled** in this product: an error message that disappears on a timer fails users who read slowly or use a screen reader. Errors stay until the field's value changes or the form is resubmitted successfully. The shake keyframes, `.is-error` / `.is-shaking` separation and the reflow-replay technique are kept:

```ts
function shake(el: HTMLElement) {
  el.classList.remove("is-shaking");
  void el.offsetWidth;            // replay from a clean baseline
  el.classList.add("is-shaking");
}
```

Rules: shake only in response to a submit (never per keystroke or on blur); all invalid fields shake together once; focus moves to the first invalid field; the `/login` form-level alert shakes for login 401 ("Invalid email or password.") because that error has no single field, but not for `RATE_LIMITED` (the input is not wrong). Dialog alerts (409/404 after a mutation) do not shake: they report a changed server state, not a user mistake.

### 2.5 Success check (M9, M10)

Wrap the `lucide-react` `Check` icon (48px, `strokeWidth={2}`, `success` colour) in `.t-success-check`. The Check path is `M20 6 9 17l-5-5`; its length is about 22.6 user units, so set `stroke-dasharray` and `stroke-dashoffset` to `24` (verify once with `path.getTotalLength()` and round up). Variables, unchanged from transitions.dev:

```css
:root {
  --check-opacity-dur: 500ms;  --check-rotate-dur: 500ms;  --check-rotate-from: 80deg;
  --check-bob-dur: 500ms;      --check-y-amount: 40px;
  --check-blur-dur: 500ms;     --check-blur-from: 10px;
  --check-path-dur: 500ms;     --check-path-delay: 80ms;
  --check-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --check-ease-opacity: cubic-bezier(0.22, 1, 0.36, 1);
  --check-ease-rotate: cubic-bezier(0.22, 1, 0.36, 1);
  --check-ease-bob: cubic-bezier(0.34, 1.35, 0.64, 1);
  --check-ease-path: cubic-bezier(0.22, 1, 0.36, 1);
}
```

Sequence on 201: the dialog body swaps from the form to the success ticket stub (M10 fade, 250ms) and the check flips `data-state="out"` → `"in"` in the same frame (M9, 500ms). The heading "You're booked" (`tabindex="-1"`) receives focus so screen readers announce it; the stub shows tickets, total (`formatPrice(totalPriceCents)`), event code and booking time. Primary "Done" closes the dialog (M2); secondary "View my bookings" closes and navigates to `/bookings`.

---

## 3. Hover and press feedback rules

| Element | Hover (pointer devices only, `@media (hover: hover)`) | Press (`:active`) | Notes |
|---|---|---|---|
| Primary button | `accent` → `accent-hover` (M12) | `accent-pressed` + 1px down (M13) | No scale, no shadow change |
| Secondary button | `surface` → `sunken` | `skeleton` fill + 1px down | |
| Ghost / icon button | transparent → `sunken` | `skeleton` fill | Icon colour unchanged |
| Danger button | `danger` → `danger-hover` | `danger-pressed` + 1px down | |
| Nav link | `ink-muted` → `ink`, `line-strong` underline | none | Current page keeps the `accent` underline |
| Inline link | underline thickness 1px → 2px | none | Colour stays `accent-ink` |
| Input / select / date | border `line-strong` → `ink-muted` | n/a | Focus uses the outline, not a border colour |
| Stepper `−` / `+` | `skeleton` fill | `line` fill + 1px down | |
| Table row | `sunken` fill, **instant** (no transition) | n/a | Helps track wide rows; rows are not clickable |
| Event card, booking card | **none** | **none** | Cards are not links; only their buttons respond |
| Badges, skeletons, empty/error blocks | none | none | Not interactive |
| Disabled controls | none (no hover change, `cursor: not-allowed`) | none | The disabled label/reason is the feedback |

Focus-visible never animates: the 2px `focus` outline appears instantly. Hover-in and hover-out use the same 150ms; there is no delayed hover intent anywhere (there are no tooltips or hover menus in this product).

---

## 4. Loading, success and error feedback patterns

### 4.1 Loading

| Situation | Pattern | Accessibility |
|---|---|---|
| First load of `/events`, `/bookings`, `/admin/events` (no cache) | Skeletons mirroring the real layout (M5), then reveal (M6) | Container `aria-busy="true"`; visually hidden "Loading events…" |
| Filter change, refetch after a mutation (previous data shown) | Keep current results, dim after 150 ms (M11) | `aria-busy="true"` on the results region; result count announced in a polite live region when it settles ("12 events found") |
| "Load more events" | Button loading state ("Loading…"); 3 skeleton cards appended at the end of the grid; new cards reveal (M6) | Focus stays on the button; polite announcement "{n} more events loaded."; if no further page remains it is replaced by the end-of-list text and focus moves to the first newly added card |
| Mutation (book, cancel, create, edit, add seats, delete, login, register) | Submitting button enters loading state (spinner M14 + progress label), fields `readOnly`, dialog close blocked while pending | `aria-busy` on the button; the label change is read by screen readers |

No full-screen spinners and no spinner in the middle of content (Impeccable Operate rule).

### 4.2 Success

| Action | Feedback | Data refresh ([DEC-041](../discovery/DECISION-LOG.md) query keys) |
|---|---|---|
Toast copy is owned by [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md); it is repeated here only to show which motion plays.

| Action | Feedback | Data refresh ([DEC-041](../discovery/DECISION-LOG.md), [DEC-061](../discovery/DECISION-LOG.md) query keys) |
|---|---|---|
| Book (201) | Dialog switches to the success ticket stub with the check (M9, M10) | Invalidate `['events']` and `['bookings','me']` |
| Cancel booking (200) | Confirm dialog closes (M2); card's badge changes to "Cancelled" on refetch (no animation); toast "Booking cancelled. {n} tickets released." (M3, plural-correct) | Invalidate both keys |
| Login | Navigate to `/events`; no toast | n/a |
| Register | Navigate to `/events`; toast "Welcome, {name}. Your account is ready." (M3) | n/a |
| Admin create / edit / add seats | Dialog closes (M2); toast "Event created." / "Changes saved." / "Added {seats} seats to {name}." | Invalidate `['events']` |
| Admin delete | Confirmation closes (M2); toast "Event deleted. Its confirmed bookings were cancelled." (upcoming event) or "Event deleted. Its bookings are kept as history." (started event, [DEC-057](../discovery/DECISION-LOG.md)) | Invalidate `['events']` and `['bookings','me']` ([DEC-061](../discovery/DECISION-LOG.md)) |

### 4.3 Errors

Error envelope `{ error: { code, message, details? } }` ([DEC-023](../discovery/DECISION-LOG.md)) parsed by `lib/api.ts`.

| Code | Where it can occur | Feedback |
|---|---|---|
| `VALIDATION_ERROR` 400 | Any form (incl. add seats beyond the 100,000 capacity ceiling, [DEC-055](../discovery/DECISION-LOG.md)) | `details[]` mapped to inline field errors (M8) + shake (M7); focus first invalid field. Without `details`, form-level alert "Some fields need attention." |
| `UNAUTHENTICATED` 401 on login | `/login` | Form-level alert "Invalid email or password." + alert shake; no global logout ([DEC-060](../discovery/DECISION-LOG.md)) |
| `UNAUTHENTICATED` 401 elsewhere | Any request | Global logout, redirect to `/login`, info notice above the form "Your session has ended. Log in again to continue." (no motion) |
| `FORBIDDEN` 403 | Non-owner cancel, admin routes | Alert in the open dialog, or section error state on page load |
| `NOT_FOUND` 404 | Book, cancel, admin edit/add seats/delete | Dialog alert "This event is no longer available." (or booking equivalent), then refetch |
| `INSUFFICIENT_SEATS` 409 | Book | Dialog alert (screen copy); events refetched; stepper max and "{n} seats left" update; if 0 the Confirm button is replaced by the text "This event just sold out." (no animation) |
| `EVENT_STARTED` 409 | Book, cancel, admin edit/add seats | Dialog alert; Confirm hidden or replaced by "Close"; Book/Cancel/Edit/Add seats become unavailable after refetch |
| `ALREADY_CANCELLED` 409 | Cancel | Dialog alert "This booking was already cancelled."; bookings refetched; confirm button becomes "Close" |
| `EVENT_CODE_TAKEN` 409 | Admin create/edit | Inline error on the `code` field + shake |
| `EMAIL_TAKEN` 409 | Register | Inline error on the `email` field + shake |
| `RATE_LIMITED` 429 | Login, register | Form-level alert "Too many attempts. Wait a minute, then try again." (no shake: it is not the user's input that is wrong) |
| `INTERNAL_ERROR` 500 / network failure | Queries | Section error state with "Try again" |
| `INTERNAL_ERROR` 500 / network failure | Mutations | Form-level or dialog alert (no shake); the form keeps the user's input and the submit button stays available to retry |

Typed input is never lost on error (PRODUCT-REQUIREMENTS frustrations list).

---

## 5. Reduced motion

Implementation (already in DESIGN-SYSTEM.md section 10, plus each snippet's own guard):

1. Each copied transitions.dev snippet keeps its `@media (prefers-reduced-motion: reduce)` block.
2. `:root` sets `--modal-open-dur`, `--modal-close-dur`, `--toast-open`, `--toast-close`, `--reveal-dur` to `0ms` under reduced motion, so JavaScript that reads these tokens (dialog close timeout, toast unmount) also stops waiting.
3. Spinners use `motion-reduce:animate-none`; the success check renders fully drawn; the shake is removed but the error styling remains.
4. Colour hover transitions (M12) remain: they involve no movement.

Testing: Playwright runs with `reducedMotion: 'reduce'` in the browser context options so E2E steps (including the `@axe-core/playwright` checks, [DEC-061](../discovery/DECISION-LOG.md)) never wait on animation timing ([TESTING-STRATEGY.md](../05-quality/TESTING-STRATEGY.md)). Component tests (React Testing Library on jsdom) must not assert on animation classes or timing; they assert on rendered state (dialog open, toast text, success heading). If jsdom lacks `HTMLDialogElement.showModal()`/`close()`, the Vitest setup file polyfills them by toggling the `open` attribute ([DEC-061](../discovery/DECISION-LOG.md)).

---

## 6. What must not animate

| Thing | Why |
|---|---|
| Route changes (`/events` ↔ `/bookings` ↔ `/admin/events`, redirect to `/login`) | Product screens load into a task; page transitions only delay it |
| The `/login` poster and headline | DEC-037 rules out hero animation |
| Prices, live booking total, seat counts, "{n} of {m} left" | Money and counts must be readable the instant they change; a rolling or popping number invites misreading |
| Status badge changes (Confirmed → Cancelled), Book button label changes (Book → Sold out / Started) | The toast or dialog alert carries the feedback; the badge simply reflects the new truth |
| Grid/list reflow when items are added or removed, toast stack reordering | Layout animation is costly and adds nothing to the task |
| Card hover (lift, tilt, shadow growth, image zoom) | Cards are not clickable; hover motion would suggest they are |
| Focus outlines | Must appear instantly for keyboard users |
| Ticket perforation, notches, category placeholder posters | Static print details |
| Skeleton shimmer sweeps | The pulse (M5) is the only loading motion; shimmer bands are a second, louder loading language |
| Scroll (smooth-scroll hijacking, parallax, scroll-triggered reveals) | No scroll-driven motion anywhere |
| Anything via `transition: all` | Every transition enumerates its properties |
| Width, height, margin, top/left | Layout properties are never animated |

---

## 7. Why GSAP and React Bits are excluded (DEC-037)

| Option | Why it was not chosen |
|---|---|
| **GSAP** (skills installed in the environment) | The five required motions are each a short CSS transition or keyframe; GSAP would add a JavaScript animation runtime, React integration code (`useGSAP`, cleanup) and a second motion vocabulary for no capability the product needs. Its strengths (timelines, scroll-driven animation, SVG morphing) map to things this product deliberately does not do (section 6). CSS animations also respect `prefers-reduced-motion` centrally through one media query and the token overrides, with nothing to unregister. |
| **React Bits** | Its components are copy-in source oriented towards decorative effects (animated text, backgrounds, cursor effects), which is the opposite of principle 1. The discovery log records its licence as MIT + Commons Clause, an extra licence condition to carry for components we do not need. It would also bring its own styling conventions alongside the Tailwind token system. |
| **Chosen: CSS + transitions.dev tokens** | Zero animation dependencies ([DEC-038](../discovery/DECISION-LOG.md) keeps `components/ui` self-built), one shared token scale, tuned open/close asymmetry, reduced-motion guards shipped with every snippet, and animations that tests can switch off with a single browser setting. |

Accepted consequence ([DEC-037](../discovery/DECISION-LOG.md)): no elaborate hero animation on `/login`.

---

## Open points

1. **Focus return after `dialog.close()`.** Resolved by DEC-063: focus is explicitly restored to the triggering control after `dialog.close()`, never left to the browser; fallbacks (for example when the Book button re-renders as a disabled "Sold out") are listed in [RESPONSIVE-AND-ACCESSIBILITY.md §4.6](./RESPONSIVE-AND-ACCESSIBILITY.md#46-focus-management-for-dialog).
2. **jsdom `<dialog>` support.** Resolved by DEC-061 (polyfill in test setup if missing).
3. **Toast copy.** Resolved: copy is owned by [SCREEN-SPECIFICATIONS.md](./SCREEN-SPECIFICATIONS.md) and section 4.2 now matches it.
