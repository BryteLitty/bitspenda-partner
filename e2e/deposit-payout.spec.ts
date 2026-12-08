// "Pay on-chain": a payout funded by a USDT / USDC deposit to an address the API hands out, and how
// deposit-funded payouts read in the payout list (expired badge, credit back to the balance).
// Runs against the local mock API (fictional data); payout status moves are driven by the test
// through POST /__mock/payouts/:id.
import { type APIRequestContext, type Page } from '@playwright/test';
import { test, expect } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

type Logged = { method: string; path: string; body?: Record<string, unknown> };

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function requestsTo(request: APIRequestContext, method: string, path: string): Promise<Logged[]> {
  const all: Logged[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return all.filter((r) => r.method === method && r.path === path);
}

async function setPayout(request: APIRequestContext, id: string, data: Record<string, unknown>) {
  const response = await request.post(`${MOCK_API_URL}/__mock/payouts/${id}`, { data });
  expect(response.ok()).toBe(true);
}

async function openPayout(page: Page) {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Bank or mobile money/ }).click();
}

/** Fills a Ghana payout paid on-chain with USDT on TRON and gets to the deposit screen. */
async function startDepositPayout(page: Page) {
  await openPayout(page);
  await page.getByRole('radiogroup', { name: 'Pay from' }).getByRole('radio', { name: /^Pay on-chain/ }).click();
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Get deposit address' }).click();
  await expect(page.getByTestId('payout-deposit-address')).toBeVisible();
}

test('pay on-chain: quote with funding "deposit", exact amount, deposit address, then live status to completed', async ({ page, request }) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && consoleErrors.push(msg.text()));
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true } });
  await openPayout(page);

  const payFrom = page.getByRole('radiogroup', { name: 'Pay from' });
  await payFrom.getByRole('radio', { name: /^Pay on-chain/ }).click();
  await expect(payFrom.getByRole('radio', { name: /^Pay on-chain/ })).toHaveAttribute('aria-checked', 'true');

  // USDC is not on TRON: picking it moves the network to BSC and TRON can't be chosen.
  const coin = page.getByRole('radiogroup', { name: 'Coin to send' });
  const network = page.getByRole('radiogroup', { name: 'Deposit network' });
  await expect(network.getByRole('radio', { name: 'TRON (TRC-20)' })).toHaveAttribute('aria-checked', 'true');
  await coin.getByRole('radio', { name: 'USDC' }).click();
  await expect(network.getByRole('radio', { name: 'TRON (TRC-20)' })).toBeDisabled();
  await expect(network.getByRole('radio', { name: 'BSC (BEP-20)' })).toHaveAttribute('aria-checked', 'true');
  await coin.getByRole('radio', { name: 'USDT' }).click();
  await network.getByRole('radio', { name: 'TRON (TRC-20)' }).click();

  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();

  // Confirm: the amount to send exactly as quoted (6 decimals), the fee, the rate and the network.
  await expect(page.getByTestId('quote-amount-to-send')).toHaveText('8.123457');
  await expect(page.getByRole('button', { name: 'Copy amount to send' })).toBeVisible();
  await expect(page.getByText('0.08043 USDT')).toBeVisible();
  await expect(page.getByText('1 USDT = 12.31 GHS')).toBeVisible();
  await expect(page.getByText('TRON (TRC-20)')).toBeVisible();
  await expect(page.getByText('0241234567')).toBeVisible();
  await page.getByRole('button', { name: 'Get deposit address' }).click();

  // The deposit screen: address with copy and QR, the network warning, the exact amount, a countdown.
  await expect(page.getByTestId('payout-deposit-address')).toHaveText('TMockPayoutDeposit00000000000000009');
  await expect(page.getByRole('button', { name: 'Copy deposit address' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Deposit address QR code' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Send only USDT on TRON (TRC-20) to this address');
  await expect(page.getByTestId('payout-amount-to-send')).toHaveText('8.123457');
  await expect(page.getByTestId('deposit-countdown')).toHaveText(/^1[45]:\d\d$/);
  const status = page.getByRole('status', { name: 'Payout status' });
  await expect(status).toContainText('Awaiting deposit');

  const [quote] = await requestsTo(request, 'POST', '/tenant/payouts/quotes');
  expect(quote.body).toMatchObject({ from_asset: 'USDT', funding: 'deposit', chain: 'TRON', source: 'onchain', settlement_amount: '100', settlement_currency: 'GHS', country: 'GH' });
  const [initialized] = await requestsTo(request, 'POST', '/tenant/payouts/qt_new/initialize');
  expect(initialized.body).toMatchObject({ beneficiary: { type: 'mobile_money', account_number: '0241234567', country: 'GH' } });
  expect(await requestsTo(request, 'POST', '/tenant/payouts/qt_new/pay-from-balance')).toHaveLength(0);

  // The deposit arrives, then the payout goes out: polled, no reload.
  await setPayout(request, 'po_dep_1', { status: 'processing' });
  await expect(status).toContainText('Processing', { timeout: 10_000 });
  await expect(page.getByTestId('payout-deposit-address')).toHaveCount(0);
  await setPayout(request, 'po_dep_1', { status: 'completed', completed_at: new Date().toISOString() });
  await expect(page.getByText('Payout Complete!')).toBeVisible({ timeout: 10_000 });
  await expect(status).toContainText('Completed');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { name: 'Receipt' })).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
});

test('pay on-chain: an expired payout explains the credit back, shows it once made, and starts again', async ({ page, request }) => {
  test.setTimeout(60_000);
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true } });
  await startDepositPayout(page);

  await setPayout(request, 'po_dep_1', { status: 'expired' });
  const status = page.getByRole('status', { name: 'Payout status' });
  await expect(status).toContainText('Expired', { timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'Payout expired' })).toBeVisible();
  await expect(page.getByText(/credited back to your USDT balance automatically after a check/)).toBeVisible();
  await expect(page.getByText(/up to about an hour/)).toBeVisible();
  // Calm, not an error.
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByTestId('payout-deposit-address')).toHaveCount(0);

  // Start again keeps the details for a fresh quote.
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByLabel(/Amount \(GHS\)/)).toHaveValue('100');
  await expect(page.getByLabel('Phone Number')).toHaveValue('0241234567');
  await expect(page.getByRole('radiogroup', { name: 'Pay from' }).getByRole('radio', { name: /^Pay on-chain/ })).toHaveAttribute('aria-checked', 'true');
});

test('pay on-chain: a credit already made shows on the expired screen', async ({ page, request }) => {
  test.setTimeout(60_000);
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true } });
  await startDepositPayout(page);
  await setPayout(request, 'po_dep_1', {
    status: 'expired',
    deposit_credit: { status: 'credited', kind: 'expired', asset: 'USDT', amount: '5.000000', created_at: new Date().toISOString() },
  });
  const credit = page.getByTestId('deposit-credit');
  await expect(credit).toContainText('Credited from expired payout', { timeout: 10_000 });
  await expect(credit).toContainText('5.00 USDT');
});

test('pay on-chain: not switched on for the account (403) is explained and the option turns off', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, depositPayouts: false } });
  await openPayout(page);
  const option = page.getByRole('radiogroup', { name: 'Pay from' }).getByRole('radio', { name: /^Pay on-chain/ });
  await option.click();
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByRole('alert')).toContainText("Paying on-chain isn't switched on for your account yet");
  await expect(option).toBeDisabled();
  await expect(option).toContainText('Not enabled for your account');
  await expect(page.getByRole('radiogroup', { name: 'Pay from' }).getByRole('radio', { name: /^Bitcoin/ })).toHaveAttribute('aria-checked', 'true');
});

test('pay on-chain is not offered when stablecoins are off', async ({ page }) => {
  await openPayout(page);
  await expect(page.getByRole('button', { name: 'Get Quote' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Pay on-chain/ })).toHaveCount(0);
});

test('pay on-chain is not offered when the platform has not switched it on for any coin', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, depositPayoutDisabled: ['USDT', 'USDC'] } });
  await openPayout(page);
  const payFrom = page.getByRole('radiogroup', { name: 'Pay from' });
  await expect(payFrom.getByRole('radio', { name: /^Bitcoin/ })).toBeVisible();
  await expect(payFrom.getByRole('radio', { name: /^Pay on-chain/ })).toHaveCount(0);
});

test('pay on-chain with only USDC switched on: USDT cannot be picked and the network is BSC', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, depositPayoutDisabled: ['USDT'] } });
  await openPayout(page);
  const option = page.getByRole('radiogroup', { name: 'Pay from' }).getByRole('radio', { name: /^Pay on-chain/ });
  await expect(option).toContainText('USDC from any wallet');
  await option.click();
  const coin = page.getByRole('radiogroup', { name: 'Coin to send' });
  await expect(coin.getByRole('radio', { name: 'USDT' })).toBeDisabled();
  await expect(coin.getByRole('radio', { name: 'USDC' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radiogroup', { name: 'Deposit network' }).getByRole('radio', { name: 'BSC (BEP-20)' })).toHaveAttribute('aria-checked', 'true');

  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByRole('button', { name: 'Get deposit address' })).toBeVisible();
  const quotes = await requestsTo(request, 'POST', '/tenant/payouts/quotes');
  expect(quotes.at(-1)?.body).toMatchObject({ funding: 'deposit', from_asset: 'USDC', chain: 'BSC' });
});

test('payout list: expired badge, and the credit back to the balance with its amount and time', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { seedDepositPayouts: true } });
  await page.goto('/payouts');

  const expired = page.getByRole('row').filter({ hasText: 'ORD-DEP-EXPIRED' });
  await expect(expired.getByText('Expired', { exact: true })).toBeVisible();
  await expect(expired).toContainText('Credited from expired payout: 5.00 USDT');
  const reversed = page.getByRole('row').filter({ hasText: 'ORD-DEP-REVERSED' });
  await expect(reversed.getByText('Completed', { exact: true })).toBeVisible();
  await expect(reversed).toContainText('Refund reversed — payout completed');

  await expired.getByRole('button', { name: /ORD-DEP-EXPIRED/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Payout details' });
  await expect(dialog.getByText('Expired', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('note')).toContainText('credited back to your USDT balance automatically');
  await expect(dialog.getByText('8.123457 USDT')).toBeVisible();
  await expect(dialog.getByText('TMockPayoutDeposit00000000000000001')).toBeVisible();
  await expect(dialog.getByText('Credited from expired payout')).toBeVisible();
  await expect(dialog.getByText('5.00 USDT')).toBeVisible();
  await expect(dialog.getByText('Credited', { exact: true })).toBeVisible();
});

test('cancel on the form closes the sheet, sends nothing, and the next payout starts empty', async ({ page, request }) => {
  await openPayout(page);
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Get Quote' })).toHaveCount(0);
  expect(await requestsTo(request, 'POST', '/tenant/payouts/quotes')).toHaveLength(0);

  await openPayout(page);
  await expect(page.getByLabel(/Amount \(GHS\)/)).toHaveValue('');
});

test('cancel on the confirm step closes without paying: no invoice, no deposit address', async ({ page, request }) => {
  await openPayout(page);
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByRole('button', { name: 'Generate Invoice' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel payout' }).click();
  await expect(page.getByRole('button', { name: 'Generate Invoice' })).toHaveCount(0);
  const all: { method: string; path: string }[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  expect(all.filter((r) => r.method === 'POST' && /\/initialize$|\/pay-from-balance$/.test(r.path))).toHaveLength(0);

  await openPayout(page);
  await expect(page.getByRole('button', { name: 'Get Quote' })).toBeVisible();
  await expect(page.getByLabel(/Amount \(GHS\)/)).toHaveValue('');
});

test('cancel while awaiting the deposit asks first, says what happens to a deposit already sent, then closes', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true } });
  await startDepositPayout(page);
  await page.getByRole('button', { name: 'Cancel payment' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText("Don't send anything to this address");
  await expect(confirm).toContainText('credited back to your USDT balance');
  await confirm.getByRole('button', { name: 'Keep waiting' }).click();
  await expect(page.getByTestId('payout-deposit-address')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel payment' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(page.getByTestId('payout-deposit-address')).toHaveCount(0);

  await openPayout(page);
  await expect(page.getByRole('button', { name: 'Get Quote' })).toBeVisible();
});
