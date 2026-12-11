import { expect, test } from '@playwright/test';
import { expectNoSeriousA11yViolations } from './helpers/axe';
import { registerNewUser } from './helpers/auth';

// TC-E2E-BOOK-01 (flow 1, DEC-045) and TC-E2E-NFR-01 for /login, /events and /bookings.
test('register, book two tickets, see the booking, cancel it and get the seats back', async ({
  page,
}) => {
  await page.goto('/login');
  await expectNoSeriousA11yViolations(page);

  await registerNewUser(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  const card = page.getByRole('article', { name: 'Hamlet', exact: true });
  await expect(card.getByText('80 of 80 seats left')).toBeVisible();

  const book = card.getByRole('button', { name: 'Book' });
  await book.click();
  const dialog = page.getByRole('dialog', { name: 'Hamlet' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('spinbutton', { name: 'Tickets' })).toBeFocused();
  await expectNoSeriousA11yViolations(page);

  // Escape closes the dialog and focus returns to the Book button (real <dialog> behaviour).
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(book).toBeFocused();

  await book.click();
  await dialog.getByRole('button', { name: 'Increase tickets' }).click();
  await expect(dialog.getByText('₹1,200.00')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();

  const success = page.getByRole('dialog', { name: "You're booked" });
  await expect(success).toBeVisible();
  await expect(success.getByText('2 tickets · Hamlet')).toBeVisible();
  await expect(success.getByText('₹1,200.00')).toBeVisible();
  await success.getByRole('button', { name: 'Done' }).click();
  await expect(card.getByText('78 of 80 seats left')).toBeVisible();

  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page).toHaveURL(/\/bookings$/);
  const booking = page.getByRole('article', { name: 'Hamlet' });
  await expect(booking.getByText('Confirmed')).toBeVisible();
  await expect(booking.getByText('₹1,200.00')).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await booking.getByRole('button', { name: 'Cancel booking' }).click();
  const confirm = page.getByRole('dialog', { name: 'Cancel this booking?' });
  await expect(confirm).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await confirm.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(confirm).toBeHidden();
  await expect(booking.getByText('Cancelled', { exact: false }).first()).toBeVisible();
  await expect(booking.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Events' }).first().click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(card.getByText('80 of 80 seats left')).toBeVisible();
});
