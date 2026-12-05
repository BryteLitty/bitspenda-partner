// Every password field can be shown and hidden. Runs against the local mock API (fictional data).
import { test, expect } from '@playwright/test';

test('reset password: each password field has its own show/hide button', async ({ page }) => {
  await page.route('**/tenant/auth/**', (route) => route.fulfill({ json: { valid: true, email: 'admin@example.test' } }));
  await page.goto('/reset-password/mock-token');
  const password = page.getByLabel('New Password', { exact: true });
  const confirm = page.getByLabel(/Confirm/);
  await password.fill('mock-only-password');
  await confirm.fill('mock-only-password');
  await expect(password).toHaveAttribute('type', 'password');

  const toggles = page.getByRole('button', { name: 'Show password' });
  await expect(toggles).toHaveCount(2);
  await toggles.first().click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('mock-only-password');
  // The other field stays hidden.
  await expect(confirm).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
});

test('profile: the change-password fields can be shown', async ({ page }) => {
  await page.goto('/account');
  const current = page.getByLabel('Current Password', { exact: true });
  await current.fill('mock-only-password');
  await current.locator('..').getByRole('button', { name: 'Show password' }).click();
  await expect(current).toHaveAttribute('type', 'text');
});
