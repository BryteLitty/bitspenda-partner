// Stablecoin balance (USDT / USDC) on /wallet and in the payout sheet, against the local mock
// API (fictional data). The mock answers 403 on every stablecoin endpoint unless a test turns
// stablecoins on, as the real API does until the platform enables them.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

type Logged = { method: string; path: string; body?: Record<string, unknown> };

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function enableStablecoins(request: APIRequestContext) {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true } });
}

async function requestsTo(request: APIRequestContext, method: string, path: string): Promise<Logged[]> {
  const all: Logged[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return all.filter((r) => r.method === method && r.path === path);
}

async function fillWithdrawal(page: Page, amount: string) {
  await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Address').fill('TMockRecipient00000000000000000009');
  await dialog.getByLabel('Amount (USDT)').fill(amount);
  await dialog.getByRole('button', { name: 'Review' }).click();
  return dialog;
}

test('not enabled (403): the wallet shows no stablecoin section and no error', async ({ page }) => {
  const forbidden = page.waitForResponse((r) => r.url().endsWith('/tenant/wallet/stablecoin-balances') && r.status() === 403);
  await page.goto('/wallet');
  await forbidden;
  await expect(page.getByRole('button', { name: 'Receive' })).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Stablecoins' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);

  // The payout sheet offers Lightning only.
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send payout', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Get Quote' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Pay with' })).toHaveCount(0);
});

test('balances, deposits and withdrawals are listed', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  const section = page.getByRole('region', { name: 'Stablecoins' });
  await expect(section.getByText('120.50 USDT', { exact: true })).toBeVisible();
  await expect(section.getByText('Reserved: 4.00 USDT')).toBeVisible();
  await expect(section.getByText('0.00 USDC', { exact: true })).toBeVisible();

  const deposits = section.getByRole('table', { name: 'Stablecoin deposits' });
  await expect(deposits.getByRole('row')).toHaveCount(3);
  await expect(deposits.getByText('99.50')).toBeVisible();

  await section.getByRole('tab', { name: 'Withdrawals' }).click();
  const withdrawals = section.getByRole('table', { name: 'Stablecoin withdrawals' });
  await expect(withdrawals.getByText('Succeeded')).toBeVisible();
  await withdrawals.getByRole('button', { name: /TMockRecipient/ }).click();
  await expect(page.getByRole('dialog').getByText('11.00 USDT')).toBeVisible();
});

test('deposit: shows the address with the assets it accepts, and issues one for a new network', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Deposit', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('deposit-address')).toHaveText('TMockTronAddress0000000000000000001');
  await expect(dialog.getByText('Accepts: USDT')).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'Deposit address QR code' })).toBeVisible();
  await expect(dialog.getByRole('note')).toContainText('Send only USDT on Tron (TRC-20)');
  await expect(dialog.getByRole('note')).toContainText('is lost');

  await dialog.getByRole('radio', { name: 'BNB Smart Chain (BEP-20)' }).click();
  await dialog.getByRole('button', { name: 'Get deposit address' }).click();
  await expect(dialog.getByTestId('deposit-address')).toHaveText('0xMockbep20Address000000000000000000000001');
  await expect(dialog.getByText('Accepts: USDC, USDT')).toBeVisible();
  expect((await requestsTo(request, 'POST', '/tenant/wallet/deposit-addresses')).map((r) => r.body)).toEqual([{ chain: 'bep20' }]);
});

test('withdraw: network limited to the asset, confirm step, then fee, total and status', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  const networks = page.getByRole('dialog').getByRole('radiogroup', { name: 'Network' }).getByRole('radio');
  await expect(networks).toHaveText(['Tron (TRC-20)', 'BNB Smart Chain (BEP-20)']);
  await page.getByRole('dialog').getByRole('radio', { name: 'USDC' }).click();
  await expect(networks).toHaveText(['BNB Smart Chain (BEP-20)', 'Base']);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

  const dialog = await fillWithdrawal(page, '10.5');
  // Nothing is sent until the confirm step.
  await expect(dialog.getByRole('heading', { name: 'Confirm withdrawal' })).toBeVisible();
  expect(await requestsTo(request, 'POST', '/tenant/wallet/stablecoin-withdrawals')).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();

  await expect(dialog.getByRole('heading', { name: 'Withdrawal submitted' })).toBeVisible();
  await expect(dialog.getByText('Processing')).toBeVisible();
  await expect(dialog.getByText('1.00 USDT')).toBeVisible();
  await expect(dialog.getByText('11.50 USDT')).toBeVisible();

  const [sent] = await requestsTo(request, 'POST', '/tenant/wallet/stablecoin-withdrawals');
  expect(sent.body).toMatchObject({ asset: 'USDT', chain: 'trc20', address: 'TMockRecipient00000000000000000009', amount: '10.5' });
  expect(String(sent.body?.reference)).toMatch(/^wd-/);
});

test('withdraw: more than the balance is refused before anything is sent', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  const dialog = await fillWithdrawal(page, '120.500001');
  await expect(dialog.getByRole('alert')).toContainText('more than your available balance of 120.50 USDT');
  expect(await requestsTo(request, 'POST', '/tenant/wallet/stablecoin-withdrawals')).toHaveLength(0);
});

test('withdraw: an API refusal shows its message, and a retry reuses the reference', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  // The fee comes on top, so the full balance is refused by the API (400).
  let dialog = await fillWithdrawal(page, '120.5');
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect(dialog.getByRole('alert')).toContainText('the balance does not cover the amount and the fee');
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect.poll(async () => (await requestsTo(request, 'POST', '/tenant/wallet/stablecoin-withdrawals')).length).toBe(2);
  const [first, retry] = await requestsTo(request, 'POST', '/tenant/wallet/stablecoin-withdrawals');
  expect(retry.body?.reference).toBe(first.body?.reference);

  // Changed details are a different withdrawal: new reference.
  await dialog.getByRole('button', { name: 'Back' }).click();
  await dialog.getByLabel('Amount (USDT)').fill('5');
  await dialog.getByRole('button', { name: 'Review' }).click();
  await dialog.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect(dialog.getByRole('heading', { name: 'Withdrawal submitted' })).toBeVisible();
  const third = (await requestsTo(request, 'POST', '/tenant/wallet/stablecoin-withdrawals'))[2];
  expect(third.body?.reference).not.toBe(first.body?.reference);
  expect(third.body?.amount).toBe('5');
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Done' }).click();
});

test('payout: paying from the USDT balance quotes with funding "balance" and submits pay-from-balance', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send payout', exact: true }).first().click();
  const payWith = page.getByRole('radiogroup', { name: 'Pay with' });
  // Only balances with funds are offered (USDC is empty in the fixtures).
  await expect(payWith.getByRole('radio')).toHaveCount(2);
  await expect(payWith.getByRole('radio', { name: /Bitcoin \(Lightning\)/ })).toHaveAttribute('aria-checked', 'true');
  await payWith.getByRole('radio', { name: /USDT balance/ }).click();
  await expect(payWith.getByText('Available: 120.50 USDT')).toBeVisible();

  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByText('USDT balance', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pay from balance' }).click();

  await expect(page.getByText('Processing Payout')).toBeVisible();
  await expect(page.getByText('Pay Lightning Invoice')).toHaveCount(0);
  await expect(page.getByText('No Invoice Generated')).toHaveCount(0);

  const [quote] = await requestsTo(request, 'POST', '/tenant/payouts/quotes');
  expect(quote.body).toMatchObject({ from_asset: 'USDT', funding: 'balance', settlement_amount: '100', settlement_currency: 'GHS', country: 'GH' });
  const [paid] = await requestsTo(request, 'POST', '/tenant/payouts/qt_new/pay-from-balance');
  expect(paid.body).toMatchObject({ beneficiary: { type: 'mobile_money', account_number: '0241234567', country: 'GH' } });
  expect(await requestsTo(request, 'POST', '/tenant/payouts/qt_new/initialize')).toHaveLength(0);
});

test('payout: Lightning stays the default and is unchanged when a balance exists', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send payout', exact: true }).first().click();
  await expect(page.getByRole('radiogroup', { name: 'Pay with' })).toBeVisible();
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();
  const [quote] = await requestsTo(request, 'POST', '/tenant/payouts/quotes');
  expect(quote.body).toEqual({ from_asset: 'BTC', to_currency: 'GHS', country: 'GH', source: 'onchain', chain: 'lightning', settlement_amount: '100', settlement_currency: 'GHS' });
  expect(await requestsTo(request, 'POST', '/tenant/payouts/qt_new/pay-from-balance')).toHaveLength(0);
});

test('collect: sends the request once, shows rate, fee and credit, and polls until the customer pays', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Collect', exact: true }).click();
  const dialog = page.getByRole('dialog');
  // Ghana mobile money only: no country or currency to choose.
  await expect(dialog.getByLabel('Amount (GHS)')).toBeVisible();
  await expect(dialog.getByRole('radiogroup', { name: 'Mobile money network' }).getByRole('radio')).toHaveText(['MTN', 'Telecel', 'AirtelTigo']);

  await dialog.getByLabel('Amount (GHS)').fill('250');
  await dialog.getByLabel('Customer phone').fill('12345');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Enter a Ghana mobile number');
  expect(await requestsTo(request, 'POST', '/tenant/wallet/collections')).toHaveLength(0);

  await dialog.getByLabel('Customer phone').fill('024 123 4567');
  await dialog.getByRole('radio', { name: 'Telecel' }).click();
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();

  await expect(dialog.getByRole('heading', { name: 'Collection requested' })).toBeVisible();
  await expect(dialog.getByText('Pending')).toBeVisible();
  await expect(dialog.getByText('1 GHS = 0.079 USDT')).toBeVisible();
  await expect(dialog.getByText('0.1975 USDT')).toBeVisible();
  await expect(dialog.getByText('Credited when paid')).toBeVisible();
  await expect(dialog.getByText('19.5525 USDT')).toBeVisible();

  const [sent] = await requestsTo(request, 'POST', '/tenant/wallet/collections');
  expect(sent.body).toMatchObject({ asset: 'USDT', country: 'GH', currency: 'GHS', amount: '250', phone: '+233241234567', network: 'telecel' });
  const reference = String(sent.body?.reference);
  expect(reference).toMatch(/^col-/);

  // The mock settles the collection on its second status read.
  await expect(dialog.getByText('Succeeded')).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByText('Credited', { exact: true })).toBeVisible();
  // Polling stops once it is no longer pending.
  const polls = (await requestsTo(request, 'GET', `/tenant/wallet/collections/${reference}`)).length;
  await page.waitForTimeout(4000);
  expect((await requestsTo(request, 'GET', `/tenant/wallet/collections/${reference}`)).length).toBe(polls);

  await dialog.getByRole('button', { name: 'Done' }).click();
  const section = page.getByRole('region', { name: 'Stablecoins' });
  await section.getByRole('tab', { name: 'Collections' }).click();
  const table = section.getByRole('table', { name: 'Stablecoin collections' });
  await expect(table.getByRole('row')).toHaveCount(4);
  await table.getByRole('button', { name: '+233201112223' }).click();
  await expect(page.getByRole('dialog').getByText('the customer did not approve the payment')).toBeVisible();
});

test('collect: an API refusal shows its message, and a retry reuses the reference', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Collect', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Amount (GHS)').fill('0.5');
  await dialog.getByLabel('Customer phone').fill('+233241234567');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect(dialog.getByRole('alert')).toContainText('the amount is below the minimum');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect.poll(async () => (await requestsTo(request, 'POST', '/tenant/wallet/collections')).length).toBe(2);
  const [first, retry] = await requestsTo(request, 'POST', '/tenant/wallet/collections');
  expect(retry.body?.reference).toBe(first.body?.reference);
});

test('collections switched off (404): no Collect action, the rest of the section works', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, collections: false } });
  const notFound = page.waitForResponse((r) => new URL(r.url()).pathname === '/tenant/wallet/collections' && r.status() === 404);
  await page.goto('/wallet');
  await notFound;
  const section = page.getByRole('region', { name: 'Stablecoins' });
  await expect(section.getByRole('button', { name: 'Deposit', exact: true })).toBeVisible();
  await expect(section.getByRole('button', { name: 'Collect', exact: true })).toHaveCount(0);
  await expect(section.getByRole('tab', { name: 'Collections' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
});
