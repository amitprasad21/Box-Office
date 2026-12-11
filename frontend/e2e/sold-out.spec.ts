import { expect, test } from '@playwright/test';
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
