// Sending to a bank or mobile money in local currency, from the Wallet page as well as the
// dashboard, to the countries the tenant's payout markets allow. Runs against the local mock API.
import { type APIRequestContext, type Page } from '@playwright/test';
import { test, expect } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function mockState(request: APIRequestContext, data: Record<string, unknown>) {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data });
}

async function openPayoutFrom(page: Page, path: string) {
  await page.goto(path);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Bank or mobile money/ }).click();
  await expect(page.getByRole('heading', { name: 'Send Money' })).toBeVisible();
}

async function destinations(page: Page) {
  const toggle = page.getByLabel('Destination');
  const options = page.locator('#payout-destination ~ div button');
  // Retry while the sheet is still sliding in.
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(options.first()).toBeVisible({ timeout: 1000 });
  }).toPass();
  const names = await options.locator('span:nth-child(2)').allInnerTexts();
  // Close the list by picking the first country again (the backdrop covers the toggle).
  await options.first().click();
  return names.map((n) => n.trim());
}

test('Wallet: Send offers bank or mobile money, from Bitcoin and every wallet allowed for payouts', async ({ page, request }) => {
  await mockState(request, { stablecoins: true, payoutDisabled: ['USDC'] });
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const chooser = page.getByRole('dialog', { name: 'Send' });
  await expect(chooser.getByRole('button', { name: /^Bank or mobile money/ })).toContainText('from Bitcoin or USDT');
  await chooser.getByRole('button', { name: /^Bank or mobile money/ }).click();
  await expect(page.getByRole('heading', { name: 'Send Money' })).toBeVisible();
});

test('Wallet: without stablecoins, Send still asks, offering bank or mobile money and Bitcoin', async ({ page }) => {
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const chooser = page.getByRole('dialog', { name: 'Send' });
  await expect(chooser.getByRole('button', { name: /^Bank or mobile money/ })).toContainText('from Bitcoin');
  await expect(chooser.getByRole('button', { name: /^Bitcoin/ })).toBeVisible();
});

test('the destinations are the tenant\'s payout markets, with the market\'s limits', async ({ page, request }) => {
  await mockState(request, { payoutCountries: ['KE', 'NG'] });
  await openPayoutFrom(page, '/wallet');
  // The first market offered is selected; Ghana (not in the markets) is not offered.
  await expect(page.getByLabel('Destination')).toContainText('Nigeria');
  expect(await destinations(page)).toEqual(['Nigeria', 'Kenya']);
  await expect(page.getByText(/Min .*1,000.* · Max .*2,000,000/)).toBeVisible();
});

test('a tenant with no payout markets sees why, and no form', async ({ page, request }) => {
  await mockState(request, { payoutCountries: [] });
  await openPayoutFrom(page, '/dashboard');
  await expect(page.getByText('No payout destinations yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get Quote' })).toHaveCount(0);
});

test('if the markets cannot be loaded, every built-in country is offered', async ({ page }) => {
  await page.route('**/tenant/markets', (route) => route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'not found' } } }));
  await openPayoutFrom(page, '/dashboard');
  expect(await destinations(page)).toEqual(['Ghana', 'Nigeria', 'Kenya', 'Uganda', 'Rwanda', 'Gambia', "Côte d'Ivoire", 'Cameroon']);
});
