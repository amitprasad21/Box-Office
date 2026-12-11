import { expect, test } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from './env';
import { expectNoSeriousA11yViolations } from './helpers/axe';
import { logIn } from './helpers/auth';

/** A datetime-local value three days ahead (the browser runs in Asia/Kolkata). */
function inThreeDays() {
  const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:30`;
}

// TC-E2E-ADM-01 (flow 2, DEC-045) and TC-E2E-NFR-01 for /admin/events and its dialogs.
test('the seeded admin creates an event, adds seats and deletes it', async ({ page }) => {
  const code = `E2E-${Date.now().toString(36).toUpperCase()}`;
  const name = `E2E Lifecycle ${code}`;

  await logIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.goto('/admin/events');
  await expect(page.getByRole('heading', { level: 1, name: 'Manage events' })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole('button', { name: 'New event' }).click();
  const form = page.getByRole('dialog', { name: 'New event' });
  await expect(form).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await form.getByLabel('Code').fill(code);
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Venue').fill('Test Hall, Pune');
  await form.getByLabel('Category').selectOption({ label: 'Comedy' });
  await form.getByLabel('Starts at').fill(inThreeDays());
  await form.getByLabel('Ticket price (₹)').fill('250');
  await form.getByLabel('Capacity').fill('2');
  await form.getByRole('button', { name: 'Create event' }).click();
  await expect(form).toBeHidden();

  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toBeVisible();
  await expect(row.getByText('2 / 2')).toBeVisible();

  await page.getByRole('link', { name: 'Events' }).first().click();
  await expect(page.getByRole('article', { name })).toBeVisible();
  await page.goto('/admin/events');

  await row.getByRole('button', { name: `Add seats ${name}` }).click();
  const addSeats = page.getByRole('dialog', { name: 'Add seats' });
  await expect(addSeats).toBeVisible();
  await addSeats.getByLabel('Seats to add').fill('3');
  await expect(addSeats.getByText('New totals: 5 of 5')).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await addSeats.getByRole('button', { name: 'Add seats' }).click();
  await expect(addSeats).toBeHidden();
  await expect(row.getByText('5 / 5')).toBeVisible();

  await row.getByRole('button', { name: `Delete ${name}` }).click();
  const confirm = page.getByRole('dialog', { name: `Delete "${name}"?` });
  await expect(confirm).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await confirm.getByRole('button', { name: 'Delete event' }).click();
  await expect(confirm).toBeHidden();
  await expect(row).toHaveCount(0);

  await page.getByRole('link', { name: 'Events' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Hamlet', exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name })).toHaveCount(0);
});
