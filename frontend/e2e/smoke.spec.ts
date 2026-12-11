import { expect, test } from '@playwright/test';

test('servers start and the login page loads', async ({ page }) => {
  await page.goto('/login');
  await expect(page).toHaveTitle(/Log in/);
});
