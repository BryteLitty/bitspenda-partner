// On-ramp orders on /onramp, against the local mock API (fictional data). The mock answers
// 403 on the on-ramp routes unless a test turns on-ramp on, as the real API does until the
// platform enables the tenant's "on_ramp" service.
import { test, expect } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

test('the On-ramp link is hidden while on-ramp is not enabled', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('link', { name: 'Wallet' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'On-ramp' })).toHaveCount(0);

  await page.goto('/onramp');
  await expect(page.getByText('On-ramp is not enabled')).toBeVisible();
});

test('an enabled tenant sees its orders and their details', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { onramp: true } });
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'On-ramp' }).first().click();
  await expect(page).toHaveURL(/\/onramp$/);

  const table = page.getByRole('table');
  await expect(table.getByText('ONR-MOCK-0001')).toBeVisible();
  await expect(table.getByText('ONR-MOCK-0002')).toBeVisible();
  await expect(table.getByText('Completed')).toBeVisible();
  await expect(table.getByText('Payment failed')).toBeVisible();
  // A Kenyan order shows its own currency, not GHS.
  await expect(table.getByText(/KES\s*520/)).toBeVisible();

  await page.getByLabel('Filter by status').selectOption('completed');
  await expect(table.getByText('ONR-MOCK-0002')).toHaveCount(0);
  await expect(table.getByText('ONR-MOCK-0001')).toBeVisible();

  await table.getByRole('button', { name: 'ONR-MOCK-0001' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('customer@mock.invalid').first()).toBeVisible();
  await expect(dialog.getByText('Order ONR-MOCK-0001')).toBeVisible();
});
