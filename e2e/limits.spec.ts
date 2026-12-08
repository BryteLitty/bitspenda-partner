// Daily limits: the dashboard card (GET /tenant/limits) and the API's 422 LIMIT_EXCEEDED shown in
// the payout, withdrawal and Lightning payment flows. Local mock API, fictional data.
import { type Page } from '@playwright/test';
import { test, expect } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

const LIMIT_MESSAGE = 'daily payout limit reached: 5,000.00 USD per 24 hours, 120.50 USD left';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function expectLimitAlert(scope: Page | ReturnType<Page['getByRole']>) {
  const alert = scope.getByRole('alert').filter({ hasText: 'Limit reached' });
  await expect(alert).toBeVisible();
  await expect(alert.getByTestId('limit-message')).toHaveText(LIMIT_MESSAGE);
}

test('dashboard: the limits card shows used and left in the last 24 hours', async ({ page }) => {
  await page.goto('/dashboard');
  const card = page.getByRole('region', { name: 'Daily limits' });
  await expect(card).toContainText('Last 24 hours');
  await expect(card.getByTestId('limit-amount')).toContainText('$4,879.50 used');
  await expect(card.getByTestId('limit-amount')).toContainText('$120.50 left of $5,000.00');
  await expect(card.getByTestId('limit-transactions')).toContainText('3 used');
  await expect(card.getByTestId('limit-transactions')).toContainText('117 left of 120');
  await expect(card.getByTestId('limit-per-transaction')).toHaveText(/Up to \$1,000\.00/);
});

test('dashboard: limits that are not set read "No limit"', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, {
    data: { limits: { limits: { daily_amount_usd: null, per_transaction_usd: null, daily_count: null }, used: { amount_usd: '250.00', count: 2 } } },
  });
  await page.goto('/dashboard');
  const card = page.getByRole('region', { name: 'Daily limits' });
  await expect(card.getByTestId('limit-amount')).toContainText('$250.00 used');
  await expect(card.getByTestId('limit-amount')).toContainText('No limit');
  await expect(card.getByTestId('limit-transactions')).toContainText('2 used');
  await expect(card.getByTestId('limit-transactions')).toContainText('No limit');
  await expect(card.getByTestId('limit-per-transaction')).toHaveText(/No limit/);
});

test('dashboard: an API without the limits endpoint shows no card and no error', async ({ page }) => {
  await page.route('**/tenant/limits', (route) => route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'not found' } } }));
  await page.goto('/dashboard');
  await expect(page.getByRole('region', { name: 'Key figures' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Daily limits' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('payout: LIMIT_EXCEEDED shows the API message on the confirm step', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { limitExceeded: true } });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Bank or mobile money/ }).click();
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expectLimitAlert(page);
  // Still on the confirm step, nothing was paid.
  await expect(page.getByRole('button', { name: 'Generate Invoice' })).toBeEnabled();
  await expect(page.getByText('Pay Lightning Invoice')).toHaveCount(0);
});

test('stablecoin withdrawal: LIMIT_EXCEEDED shows the API message', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, limitExceeded: true } });
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^USDT/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Address').fill('TMockRecipient00000000000000000009');
  await dialog.getByLabel('Amount (USDT)').fill('10');
  await dialog.getByRole('button', { name: 'Review' }).click();
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expectLimitAlert(dialog);
  await expect(dialog.getByRole('heading', { name: 'Confirm withdrawal' })).toBeVisible();
});

test('Lightning payment: LIMIT_EXCEEDED shows the API message', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { limitExceeded: true } });
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog', { name: 'Send' }).getByRole('button', { name: /^Bitcoin/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Send bitcoin' });
  await dialog.getByLabel('Lightning invoice').fill('lnbc1mockinvoice0000000000000000000000000000');
  await dialog.getByRole('button', { name: 'Send payment' }).click();
  await expectLimitAlert(dialog);
});
