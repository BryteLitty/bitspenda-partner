import { test, expect } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

test('parallel 401s share one token refresh and the page still loads (R1)', async ({ page }) => {
  let refreshCalls = 0;
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) {
      refreshCalls++;
      await new Promise((r) => setTimeout(r, 300));
      return route.fulfill({ json: { access_token: 'fresh-access', refresh_token: 'fresh-refresh' } });
    }
    if (req.headers().authorization === 'Bearer expired-access') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });
  await page.goto('/login');
  await page.evaluate(() => {
    localStorage.setItem('tenant_access_token', 'expired-access');
    localStorage.setItem('tenant_refresh_token', 'old-refresh');
  });
  await page.goto('/dashboard');
  // Wait for real figures (the region renders skeletons while loading).
  await expect(page.getByRole('region', { name: 'Key figures' }).getByText('Payout volume')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Key figures' }).getByText(/^\$\d/).first()).toBeVisible();
  expect(refreshCalls).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('tenant_refresh_token'))).toBe('fresh-refresh');
});

test('a network error during refresh does not sign the user out', async ({ page }) => {
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) return route.abort('internetdisconnected');
    if (req.headers().authorization === 'Bearer expired-access') return route.fulfill({ status: 401, json: {} });
    return route.fallback();
  });
  await page.goto('/login');
  await page.evaluate(() => {
    localStorage.setItem('tenant_access_token', 'expired-access');
    localStorage.setItem('tenant_refresh_token', 'old-refresh');
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await page.evaluate(() => localStorage.getItem('tenant_refresh_token'))).toBe('old-refresh');
});

test('a rejected refresh token ends the session', async ({ page }) => {
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) return route.fulfill({ status: 401, json: {} });
    if (req.headers().authorization === 'Bearer expired-access') return route.fulfill({ status: 401, json: {} });
    return route.fallback();
  });
  await page.goto('/login');
  await page.evaluate(() => {
    localStorage.setItem('tenant_access_token', 'expired-access');
    localStorage.setItem('tenant_refresh_token', 'revoked-refresh');
    sessionStorage.setItem('payout_draft', '{"step":"form"}');
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.waitForLoadState('load');
  const read = (key: string, store: 'local' | 'session') =>
    page.evaluate(([k, st]) => (st === 'local' ? localStorage : sessionStorage).getItem(k), [key, store] as const).catch(() => 'navigating');
  await expect.poll(() => read('tenant_refresh_token', 'local')).toBeNull();
  await expect.poll(() => read('payout_draft', 'session')).toBeNull();
});
