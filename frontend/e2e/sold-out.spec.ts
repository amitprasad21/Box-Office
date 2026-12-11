import { expect, test, type Locator, type Page } from '@playwright/test';
import { registerNewUser } from './helpers/auth';

// TC-E2E-BOOK-02 (flow 3, DEC-045, BR-02): the seeded sold-out event cannot be booked.
test('a sold-out event shows a disabled "Sold out" button that opens no dialog', async ({
  page,
}) => {
  await registerNewUser(page);

  const card = page.getByRole('article', { name: 'Acoustic Evening (Sold Out)' });
  await expect(card).toBeVisible();
  const button = card.getByRole('button', { name: 'Sold out' });
  await expect(button).toBeDisabled();
  await expect(card.getByRole('button', { name: 'Book' })).toHaveCount(0);

  await button.click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

/**
 * Buttons and nav or in-page links whose hit area is under 44 px tall (RESPONSIVE-AND-
 * ACCESSIBILITY ง2.7). The hit area includes the transparent ::after inset that small buttons
 * use (DESIGN-SYSTEM). Inline links inside text and visually hidden elements are exempt.
 */
async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, nav a[href], main a[href]')]
      .filter((el) => el.offsetParent !== null && !el.closest('p'))
      .map((el) => {
        const box = el.getBoundingClientRect();
        const after = getComputedStyle(el, '::after');
        const expand =
          after.position === 'absolute'
            ? -Math.min(0, parseFloat(after.top) || 0) - Math.min(0, parseFloat(after.bottom) || 0)
            : 0;
        return { el, height: box.height + expand, hidden: box.height <= 1 };
      })
      .filter(({ height, hidden }) => !hidden && height < 44)
      .map(
        ({ el, height }) =>
          `${el.textContent?.trim() || el.getAttribute('aria-label')} (${Math.round(height)} px)`,
      ),
  );
}

/** Presses Tab until `target` has focus (at most `max` times). */
async function tabTo(page: Page, target: Locator, max = 6) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

// RESPONSIVE-AND-ACCESSIBILITY ยง5: keyboard checks (TC-UI-NFR) that jsdom cannot prove.
test('the skip link, booking and cancelling all work from the keyboard', async ({ page }) => {
  await registerNewUser(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#main')).toBeFocused();

  const card = page.getByRole('article', { name: 'Stand-up Saturday' });
  const book = card.getByRole('button', { name: 'Book' });
  await book.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Stand-up Saturday' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(book).toBeFocused();

  await page.keyboard.press('Enter');
  const tickets = dialog.getByRole('spinbutton', { name: 'Tickets' });
  await expect(tickets).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(tickets).toHaveValue('2');
  await page.keyboard.press('Enter');
  const success = page.getByRole('dialog', { name: "You're booked" });
  await expect(success).toBeVisible();
  await tabTo(page, success.getByRole('button', { name: 'View my bookings' }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/bookings$/);

  const booking = page.getByRole('article', { name: 'Stand-up Saturday' });
  await booking.getByRole('button', { name: 'Cancel booking' }).focus();
  await page.keyboard.press('Enter');
  const confirm = page.getByRole('dialog', { name: 'Cancel this booking?' });
  await expect(confirm).toBeVisible();
  const confirmCancel = confirm.getByRole('button', { name: 'Cancel booking' });
  await tabTo(page, confirmCancel);
  await page.keyboard.press('Enter');
  await expect(confirm).toBeHidden();
  await expect(booking.getByText('Cancelled').first()).toBeVisible();
});

test('targets are at least 44 px at 360 px and nothing scrolls sideways at 320 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/login');
  expect(await smallTargets(page)).toEqual([]);
  await registerNewUser(page);
  const hamletBook = page
    .getByRole('article', { name: 'Hamlet', exact: true })
    .getByRole('button', { name: 'Book' });
  await expect(hamletBook).toBeVisible();
  expect(await smallTargets(page)).toEqual([]);

  await hamletBook.click();
  await expect(page.getByRole('dialog', { name: 'Hamlet' })).toBeVisible();
  expect(await smallTargets(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/events');
  await expect(hamletBook).toBeVisible();
  expect(await hasHorizontalScroll(page), '/events').toBe(false);
  await page.goto('/bookings');
  await expect(page.getByText("You haven't booked anything yet.")).toBeVisible();
  expect(await hasHorizontalScroll(page), '/bookings').toBe(false);
});
