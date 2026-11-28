import { test, expect } from '@playwright/test';
import { MOCK_API_URL, MOCK_CREDENTIALS } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

test('header shows the admin on a first load of a non-dashboard page (R19)', async ({ page }) => {
  await page.goto('/payouts');
  await expect(page.getByTestId('header-identity')).toHaveText(MOCK_CREDENTIALS.email);
});

test('KPIs use formatted money and "View all" goes to a real route (R17)', async ({ page }) => {
  await page.goto('/dashboard');
  const kpis = page.getByRole('region', { name: 'Key figures' });
  await expect(kpis.getByText(/^\$\d{1,3}(,\d{3})*\.\d{2}$/).first()).toBeVisible();
  await expect(kpis.getByText(/sats$/).first()).toBeVisible();
  await page.getByRole('link', { name: 'View all' }).click();
  await expect(page).toHaveURL(/\/payouts$/);
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
});

test('a failing API shows an error with retry instead of a blank page', async ({ page }) => {
  await page.route('**/tenant/payouts/stats', (route) => route.fulfill({ status: 500, json: { error: { message: 'Mock outage' } } }));
  await page.goto('/dashboard');
  await expect(page.getByRole('alert').getByText('Mock outage')).toBeVisible();
  await page.unroute('**/tenant/payouts/stats');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('region', { name: 'Key figures' }).getByText(/^\$\d/).first()).toBeVisible();
});

test('empty account shows empty states', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { scenario: 'empty' } });
  await page.goto('/dashboard');
  await expect(page.getByText('No activity yet')).toBeVisible();
  await page.goto('/payouts');
  await expect(page.getByText('No transactions yet')).toBeVisible();
});

test('an unknown banner type renders instead of crashing the layout (R13)', async ({ page }) => {
  await page.route('**/tenant/banners', (route) =>
    route.fulfill({ json: { data: [{ id: 'b1', type: 'brand_new_type', title: 'Fresh banner', content: 'Hello', created_at: new Date().toISOString() }] } }),
  );
  await page.goto('/dashboard');
  await expect(page.getByText('Fresh banner')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('dark theme toggle persists across reloads', async ({ page }) => {
  await page.goto('/dashboard');
  await page.evaluate(() => localStorage.setItem('theme', 'light'));
  await page.reload();
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('charts can be read as a table', async ({ page }) => {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Show Payout volume, last 7 days as table' }).click();
  await expect(page.getByRole('table', { name: 'Payout volume, last 7 days' })).toBeVisible();
});
