// Stablecoin balance (USDT / USDC) on /wallet and in the payout sheet, against the local mock
// API (fictional data). The mock answers 403 on every stablecoin endpoint unless a test turns
// stablecoins on, as the real API does until the platform enables them.
import { type APIRequestContext, type Page } from '@playwright/test';
import { test, expect, answerStepUp } from './step-up';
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

/** Receive / Send first ask which coin or method; pick one. */
async function choose(page: Page, action: 'Receive' | 'Send', option: RegExp) {
  await page.getByRole('button', { name: action, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: option }).click();
}

/** The dashboard's one Send button asks where the money goes; bank or mobile money opens the payout form. */
async function openPayout(page: Page) {
  await choose(page, 'Send', /^Bank or mobile money/);
}

async function fillWithdrawal(page: Page, amount: string) {
  await choose(page, 'Send', /^USDT/);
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
  await expect(page.getByRole('tab', { name: /Stablecoin/ })).toHaveCount(0);
  await expect(page.getByText('Your wallets')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  // Receive and Send go straight to the Bitcoin dialogs, as before.
  await page.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Receive bitcoin' })).toBeVisible();

  // The payout sheet offers Lightning only.
  await page.goto('/dashboard');
  await openPayout(page);
  await expect(page.getByRole('button', { name: 'Get Quote' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Pay from' })).toHaveCount(0);
});

test('one wallet: Bitcoin, USDT and USDC balances side by side, and one activity card', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  const balances = page.getByRole('region', { name: 'Balances' });
  // Total first (Bitcoin at the current rate plus stablecoins at $1), then each wallet with
  // its USD value and its own amount.
  const money = (text: string | null) => Number((text ?? '').replace(/[^0-9.]/g, ''));
  const btcRow = balances.getByTestId('wallet-row-btc');
  await expect(btcRow).toContainText('4,823,117 sats');
  const btc = money(await btcRow.getByText(/^\$[\d,]+\.\d{2}$/).textContent());
  // The total is what can be spent: money held for sends in flight is not counted or shown.
  const total = money(await balances.getByTestId('wallet-total').textContent());
  expect(Math.abs(total - (btc + 120.5))).toBeLessThan(0.02);
  await expect(balances).not.toContainText('reserved');
  await expect(balances.getByTestId('wallet-row-usdt')).toContainText('$120.50');
  await expect(balances.getByTestId('wallet-row-usdt')).toContainText('120.50 USDT');
  await expect(balances.getByTestId('wallet-row-usdc')).toContainText('0.00 USDC');
  await expect(balances.getByRole('list', { name: 'Share of available balance' })).toContainText('USDT 2.5%');

  // The Bitcoin tabs are still there, next to the stablecoin ones.
  await expect(page.getByRole('tab', { name: /^Deposits/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Payments/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Stablecoin deposits' }).click();
  const deposits = page.getByRole('table', { name: 'Stablecoin deposits' });
  await expect(deposits.getByRole('row')).toHaveCount(3);
  await expect(deposits.getByText('99.50')).toBeVisible();

  await page.getByRole('tab', { name: 'Stablecoin withdrawals' }).click();
  const withdrawals = page.getByRole('table', { name: 'Stablecoin withdrawals' });
  await expect(withdrawals.getByText('Succeeded')).toBeVisible();
  await withdrawals.getByRole('button', { name: /TMockRecipient/ }).click();
  await expect(page.getByRole('dialog').getByText('11.00 USDT')).toBeVisible();
});

test('deposit: shows the address with the assets it accepts, and issues one for a new network', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await choose(page, 'Receive', /^USDT/);
  const dialog = page.getByRole('dialog');
  // The network is a dropdown, limited to the networks that carry the coin.
  await expect(dialog.getByLabel('Network').getByRole('option')).toHaveText(['Tron (TRC-20)', 'BNB Smart Chain (BEP-20)', 'Ethereum (ERC-20)', 'Polygon', 'Solana', 'Arbitrum', 'Optimism', 'Plasma']);
  await expect(dialog.getByTestId('deposit-address')).toHaveText('TMockTronAddress0000000000000000001');
  await expect(dialog.getByText('Accepts: USDT')).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'Deposit address QR code' })).toBeVisible();
  await expect(dialog.getByRole('note')).toContainText('Send only USDT on Tron (TRC-20)');
  await expect(dialog.getByRole('note')).toContainText('is lost');

  await dialog.getByLabel('Network').selectOption('bep20');
  await dialog.getByRole('button', { name: 'Get deposit address' }).click();
  await expect(dialog.getByTestId('deposit-address')).toHaveText('0xMockbep20Address000000000000000000000001');
  await expect(dialog.getByText('Accepts: USDC, USDT')).toBeVisible();
  expect((await requestsTo(request, 'POST', '/tenant/wallet/deposit-addresses')).map((r) => r.body)).toEqual([{ chain: 'bep20' }]);

  // A network the API does not support yet can be picked; its refusal is shown, no address appears.
  await dialog.getByLabel('Network').selectOption('polygon');
  await dialog.getByRole('button', { name: 'Get deposit address' }).click();
  await expect(dialog.getByRole('alert')).toContainText('chain must be one of: trc20, bep20, base');
  await expect(dialog.getByTestId('deposit-address')).toHaveCount(0);
});

test('withdraw: network limited to the asset, confirm step, then fee, total and status', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  // One Send: Bitcoin and each stablecoin with what is available; an empty balance can't be sent.
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Bitcoin.*sats available/ })).toBeEnabled();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^USDT.*120\.50 USDT available/ })).toBeEnabled();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^USDC/ })).toBeDisabled();
  await page.keyboard.press('Escape');

  const dialog = await fillWithdrawal(page, '10.5');
  await dialog.getByRole('button', { name: 'Back' }).click();
  await expect(dialog.getByLabel('Network').getByRole('option')).toHaveText(['Tron (TRC-20)', 'BNB Smart Chain (BEP-20)', 'Ethereum (ERC-20)', 'Polygon', 'Solana', 'Arbitrum', 'Optimism', 'Plasma']);
  await dialog.getByRole('button', { name: 'Review' }).click();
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
  await answerStepUp(page);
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

test('payout: paying from the USDT wallet quotes with funding "balance" and submits pay-from-balance', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/dashboard');
  await openPayout(page);
  const payWith = page.getByRole('radiogroup', { name: 'Pay from' });
  // Every wallet is listed, then paying on-chain; a wallet with no funds can't be picked (USDC is empty in the fixtures).
  await expect(payWith.getByRole('radio')).toHaveCount(4);
  await expect(payWith.getByRole('radio', { name: /^Bitcoin/ })).toHaveAttribute('aria-checked', 'true');
  await expect(payWith.getByRole('radio', { name: /USDC wallet/ })).toBeDisabled();
  await payWith.getByRole('radio', { name: /USDT wallet/ }).click();
  await expect(payWith.getByText('Available: 120.50 USDT')).toBeVisible();

  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByText('USDT wallet', { exact: true })).toBeVisible();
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

test('payout: a wallet the platform has not allowed for payouts is not offered', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, payoutDisabled: ['USDT'] } });
  await page.goto('/dashboard');
  await openPayout(page);
  const payWith = page.getByRole('radiogroup', { name: 'Pay from' });
  await expect(payWith.getByRole('radio')).toHaveCount(3);
  await expect(payWith.getByRole('radio', { name: /USDT wallet/ })).toHaveCount(0);
  await expect(payWith.getByRole('radio', { name: /USDC wallet/ })).toBeVisible();
});

test('payout: with no wallet allowed for payouts, Bitcoin and paying on-chain are offered', async ({ page, request }) => {
  // Paying from a balance and paying by a deposit are separate switches on the API.
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, payoutDisabled: ['USDT', 'USDC'] } });
  await page.goto('/dashboard');
  await openPayout(page);
  await expect(page.getByLabel(/Amount \(GHS\)/)).toBeVisible();
  const payWith = page.getByRole('radiogroup', { name: 'Pay from' });
  await expect(payWith.getByRole('radio')).toHaveCount(2);
  await expect(payWith.getByRole('radio', { name: /^Bitcoin/ })).toHaveAttribute('aria-checked', 'true');
  await expect(payWith.getByRole('radio', { name: /^Pay on-chain/ })).toBeVisible();
  await expect(payWith.getByRole('radio', { name: /^(USDT|USDC) wallet/ })).toHaveCount(0);
});

test('payout: Lightning stays the default and is unchanged when a balance exists', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/dashboard');
  await openPayout(page);
  await expect(page.getByRole('radiogroup', { name: 'Pay from' })).toBeVisible();
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();
  const [quote] = await requestsTo(request, 'POST', '/tenant/payouts/quotes');
  const { beneficiary, ...terms } = quote.body;
  expect(terms).toEqual({ from_asset: 'BTC', to_currency: 'GHS', country: 'GH', source: 'onchain', chain: 'lightning', settlement_amount: '100', settlement_currency: 'GHS' });
  // The recipient goes with the quote, so the quote is listed by name before it is confirmed.
  expect(beneficiary).toMatchObject({ type: 'mobile_money', country: 'GH' });
  expect(beneficiary.account_number).toBeTruthy();
  expect(await requestsTo(request, 'POST', '/tenant/payouts/qt_new/pay-from-balance')).toHaveLength(0);
});

test('collect: sends the request once, shows rate, fee and credit, and polls until the customer pays', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await choose(page, 'Receive', /^Mobile money/);
  const dialog = page.getByRole('dialog');
  // Only Ghana is enabled for this account: Uganda and Kenya are shown but cannot be picked.
  const country = dialog.getByRole('radiogroup', { name: 'Country' });
  await expect(country.getByRole('radio', { name: /Ghana/ })).toHaveAttribute('aria-checked', 'true');
  await expect(country.getByRole('radio', { name: /Uganda/ })).toBeDisabled();
  await expect(country.getByRole('radio', { name: /Kenya/ })).toBeDisabled();
  await expect(country.getByRole('radio', { name: /Uganda/ })).toContainText('Not enabled');
  await expect(dialog.getByLabel('Amount (GHS)')).toBeVisible();
  await expect(dialog.getByLabel('Mobile money network').getByRole('option')).toHaveText(['MTN', 'Telecel', 'AirtelTigo']);

  await dialog.getByLabel('Amount (GHS)').fill('250');
  await dialog.getByLabel('Customer phone').fill('12345');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Enter a Ghana mobile number');
  expect(await requestsTo(request, 'POST', '/tenant/wallet/collections')).toHaveLength(0);

  await dialog.getByLabel('Customer phone').fill('024 123 4567');
  await dialog.getByLabel('Mobile money network').selectOption('telecel');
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
  await page.getByRole('tab', { name: 'Collections' }).click();
  const table = page.getByRole('table', { name: 'Stablecoin collections' });
  await expect(table.getByRole('row')).toHaveCount(4);
  await table.getByRole('button', { name: '+233201112223' }).click();
  await expect(page.getByRole('dialog').getByText('the customer did not approve the payment')).toBeVisible();
});

test('collect: Kenya, enabled for the account, takes M-Pesa in KES into USDT', async ({ page, request }) => {
  await enableStablecoins(request);
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { collectionMarkets: ['GH', 'KE'] } });
  await page.goto('/wallet');
  await choose(page, 'Receive', /^Mobile money/);
  const dialog = page.getByRole('dialog');
  const country = dialog.getByRole('radiogroup', { name: 'Country' });
  await expect(country.getByRole('radio', { name: /Uganda/ })).toBeDisabled();
  await country.getByRole('radio', { name: /Kenya/ }).click();
  await expect(country.getByRole('radio', { name: /Kenya/ })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByText('in Kenya; you receive it in your USDT balance')).toBeVisible();
  await expect(dialog.getByRole('radiogroup', { name: 'Receive in' })).toHaveCount(0);
  await expect(dialog.getByLabel('Mobile money network').getByRole('option')).toHaveText(['M-Pesa']);
  await expect(dialog.getByText('From KES 100 to KES 145000.')).toBeVisible();

  await dialog.getByLabel('Amount (KES)').fill('50');
  await dialog.getByLabel('Customer phone').fill('0712 345 678');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Enter an amount from KES 100 to KES 145000');
  await dialog.getByLabel('Amount (KES)').fill('1500');
  await dialog.getByLabel('Customer phone').fill('024 123 4567');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Enter a Kenya mobile number, like 0712 345 678');
  expect(await requestsTo(request, 'POST', '/tenant/wallet/collections')).toHaveLength(0);

  await dialog.getByLabel('Customer phone').fill('0712 345 678');
  await dialog.getByRole('button', { name: 'Send payment prompt' }).click();
  await expect(dialog.getByRole('heading', { name: 'Collection requested' })).toBeVisible();
  const [sent] = await requestsTo(request, 'POST', '/tenant/wallet/collections');
  expect(sent.body).toMatchObject({ asset: 'USDT', country: 'KE', currency: 'KES', amount: '1500', phone: '+254712345678', network: 'mpesa' });
});

test('collect: an API without the markets route still collects in Ghana', async ({ page, request }) => {
  await enableStablecoins(request);
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { collectionMarkets: false } });
  await page.goto('/wallet');
  await choose(page, 'Receive', /^Mobile money/);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radiogroup', { name: 'Country' }).getByRole('radio', { name: /Ghana/ })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByLabel('Amount (GHS)')).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

test('collect: a failing markets call offers no country, not Ghana', async ({ page, request }) => {
  await enableStablecoins(request);
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { collectionMarkets: 'error' } });
  await page.goto('/wallet');
  await choose(page, 'Receive', /^Mobile money/);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('markets are unavailable');
  await expect(dialog.getByRole('radiogroup', { name: 'Country' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Send payment prompt' })).toBeDisabled();
});

test('collect: an API refusal shows its message, and a retry reuses the reference', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await choose(page, 'Receive', /^Mobile money/);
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

test('collections switched off (404): no mobile money option, the rest of the wallet works', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { stablecoins: true, collections: false } });
  const notFound = page.waitForResponse((r) => new URL(r.url()).pathname === '/tenant/wallet/collections' && r.status() === 404);
  await page.goto('/wallet');
  await notFound;
  await expect(page.getByRole('tab', { name: 'Stablecoin deposits' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Collections' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^USDT/ })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Mobile money/ })).toHaveCount(0);
});

test('Bitcoin is one of the Receive and Send options and opens the same Lightning dialogs', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await choose(page, 'Receive', /^Bitcoin/);
  await expect(page.getByRole('heading', { name: 'Receive bitcoin' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await choose(page, 'Send', /^Bitcoin/);
  await expect(page.getByRole('heading', { name: 'Send bitcoin' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Pay with' })).toBeVisible();
});

test('dashboard: the balance card is the whole wallet when stablecoins are on', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/dashboard');
  const card = page.getByRole('region', { name: 'Key figures' }).getByRole('group', { name: 'Available balance' });
  await expect(card).toContainText('120.50 USDT · 0.00 USDC');
  const money = (text: string | null) => Number((text ?? '').replace(/[^0-9.]/g, ''));
  const total = money(await card.getByText(/^≈ \$/).textContent());

  // With stablecoins off the same card is the Bitcoin balance; the total is that plus 120.50.
  await request.post(`${MOCK_API_URL}/__mock/reset`);
  await page.reload();
  const btcOnly = page.getByRole('region', { name: 'Key figures' }).getByRole('group', { name: 'Available balance' });
  await expect(btcOnly.getByText(/sats$/)).toBeVisible();
  const btc = money(await btcOnly.getByText(/^\$[\d,]+\.\d{2}$/).textContent());
  expect(Math.abs(total - (btc + 120.5))).toBeLessThan(0.02);
  // Without stablecoins, Receive goes straight to the Lightning invoice, as on the Wallet page.
  await btcOnly.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Receive bitcoin' })).toBeVisible();
});

test('dashboard: one Send asks where the money goes, and each choice opens its form', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/dashboard');
  // The page has exactly one Send and one Receive, both on the balance card.
  await expect(page.getByRole('button', { name: /^Send/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Receive/ })).toHaveCount(1);

  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: /^Bank or mobile money.*from Bitcoin, USDT or USDC/ })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: /^Bitcoin.*sats available/ })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: /^USDT.*120\.50 USDT available/ })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: /^USDC/ })).toBeDisabled();
  await dialog.getByRole('button', { name: /^USDT/ }).click();
  await expect(page.getByRole('dialog').getByLabel('Amount (USDT)')).toBeVisible();
  await page.keyboard.press('Escape');

  await choose(page, 'Receive', /^USDT/);
  await expect(page.getByRole('dialog').getByTestId('deposit-address')).toHaveText('TMockTronAddress0000000000000000001');
});

test('dashboard: settling checkout payments to fiat is a line on the balance card, not a separate action', async ({ page }) => {
  await page.goto('/dashboard');
  const card = page.getByRole('group', { name: 'Available balance' });
  await expect(card.getByText('Checkout payments stay in bitcoin.')).toBeVisible();
  await card.getByRole('link', { name: 'Settle to fiat' }).click();
  await expect(page).toHaveURL(/\/checkout\/settings$/);
});

test('activity: every balance movement, a refund credited and taken back included, with its payout', async ({ page, request }) => {
  await enableStablecoins(request);
  await page.goto('/wallet');
  await page.getByRole('tab', { name: 'Stablecoin activity' }).click();
  const activity = page.getByRole('table', { name: 'Stablecoin activity' });
  const rows = activity.getByTestId('stablecoin-activity-row');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText('Refund reversed — payout completed');
  await expect(rows.nth(0)).toContainText('Out −8.123457 USDT');
  await expect(rows.nth(0)).toContainText('Payout po_dep_e');
  await expect(rows.nth(1)).toContainText('Credited from expired payout');
  await expect(rows.nth(1)).toContainText('In +8.123457 USDT');
  await expect(rows.nth(2)).toContainText('Payout paid from balance');
  await expect(rows.nth(2)).toContainText('Out −4.00 USDT');
  await expect(rows.nth(3)).toContainText('Deposit');
  await expect(rows.nth(3)).toContainText('In +99.50 USDT');
});

test('activity: an API without the list (404) shows no activity tab, and the rest of the wallet works', async ({ page, request }) => {
  await enableStablecoins(request);
  await request.post(`${MOCK_API_URL}/__mock/state`, { data: { activity: false } });
  await page.goto('/wallet');
  await expect(page.getByRole('tab', { name: 'Stablecoin deposits' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Stablecoin activity' })).toHaveCount(0);
});
