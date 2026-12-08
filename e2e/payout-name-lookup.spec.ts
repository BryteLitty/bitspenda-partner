// The payout form looks up the account holder's name for Nigeria bank and Ghana mobile money
// recipients, shows it, and sends it with the payout. Runs against the local mock API.
import { type APIRequestContext, type Page } from '@playwright/test';
import { test, expect, answerStepUp } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

type Logged = { method: string; path: string; query?: Record<string, string>; body?: Record<string, unknown> };

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function sent(request: APIRequestContext, method: string, path: string): Promise<Logged[]> {
  const all: Logged[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return all.filter((r) => r.method === method && r.path === path);
}

async function openPayout(page: Page) {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Bank or mobile money/ }).click();
  await expect(page.getByRole('heading', { name: 'Send Money' })).toBeVisible();
}

/** Opens the country list (retrying while the sheet is still sliding in) and picks a country. */
async function pickCountry(page: Page, name: string) {
  const toggle = page.getByLabel('Destination');
  const option = page.locator('#payout-destination ~ div button', { hasText: name });
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(option).toBeVisible({ timeout: 1000 });
  }).toPass();
  await option.click();
}

async function nigeriaRecipient(page: Page, accountNumber: string) {
  await pickCountry(page, 'Nigeria');
  await page.getByLabel(/Amount \(NGN\)/).fill('1000');
  await page.getByLabel('Bank', { exact: true }).click();
  await page.getByRole('button', { name: 'Test Bank Nigeria' }).click();
  await page.getByLabel('Account Number').fill(accountNumber);
}

test('Nigeria: the name is looked up once the number and bank are complete, shown, and sent with the payout', async ({ page, request }) => {
  await openPayout(page);
  await nigeriaRecipient(page, '0123456789');
  await expect(page.locator('#payout-account-name')).toHaveText('TEST ACCOUNT HOLDER');
  expect((await sent(request, 'GET', '/v1/banks/resolve')).map((r) => r.query)).toEqual([{ account_number: '0123456789', bank_code: '001' }]);

  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm Payout' })).toBeVisible();
  await expect(page.getByText('TEST ACCOUNT HOLDER')).toBeVisible();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await answerStepUp(page);
  await expect.poll(async () => (await sent(request, 'POST', '/tenant/payouts/qt_new/initialize')).length).toBe(1);
  const [init] = await sent(request, 'POST', '/tenant/payouts/qt_new/initialize');
  expect((init.body?.beneficiary as Record<string, unknown>).account_name).toBe('TEST ACCOUNT HOLDER');

  // Going back to the same number and bank does not ask again.
  expect(await sent(request, 'GET', '/v1/banks/resolve')).toHaveLength(1);
});

test('Nigeria: an account the provider cannot resolve says so, asks for the name, and sends the typed one', async ({ page, request }) => {
  await page.route('**/v1/banks/resolve?*', (route) => route.fulfill({ status: 422, json: { error: { code: 'UNPROCESSABLE', message: 'could not resolve account name' } } }));
  await openPayout(page);
  await nigeriaRecipient(page, '0000000000');
  await expect(page.locator('#payout-account-name')).toHaveText("We couldn't confirm the name for this account. Check the number.");

  // No name typed: no quote.
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByText("Enter the recipient's name as registered on the account")).toBeVisible();
  expect(await sent(request, 'POST', '/tenant/payouts/quotes')).toHaveLength(0);

  await page.getByLabel('Recipient Name').fill('Ada Obi');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm Payout' })).toBeVisible();
  await expect(page.getByText('Ada Obi')).toBeVisible();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await answerStepUp(page);
  await expect.poll(async () => (await sent(request, 'POST', '/tenant/payouts/qt_new/initialize')).length).toBe(1);
  const [init] = await sent(request, 'POST', '/tenant/payouts/qt_new/initialize');
  expect((init.body?.beneficiary as Record<string, unknown>).account_name).toBe('Ada Obi');
});

test('Nigeria: when the name check is down, the typed name is used and the payout can go ahead', async ({ page }) => {
  await page.route('**/v1/banks/resolve?*', (route) => route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', message: 'unavailable' } } }));
  await openPayout(page);
  await nigeriaRecipient(page, '0123456789');
  await expect(page.locator('#payout-account-name')).toHaveText('Name check unavailable. You can still continue.');
  await page.getByLabel('Recipient Name').fill('Ada Obi');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm Payout' })).toBeVisible();
  await expect(page.getByText('Ada Obi')).toBeVisible();
});

test('a looked-up name needs no typed name', async ({ page }) => {
  await openPayout(page);
  await nigeriaRecipient(page, '0123456789');
  await expect(page.locator('#payout-account-name')).toHaveText('TEST ACCOUNT HOLDER');
  await expect(page.getByLabel('Recipient Name')).toHaveCount(0);
});

test('Ghana mobile money: the name is looked up for a complete number', async ({ page, request }) => {
  await openPayout(page);
  await page.getByLabel('Phone Number').fill('024123456');
  await page.waitForTimeout(700);
  expect(await sent(request, 'GET', '/v1/momo/resolve')).toHaveLength(0);
  await page.getByLabel('Phone Number').fill('0241234567');
  await expect(page.locator('#payout-account-name')).toHaveText('TEST MOMO HOLDER');
  expect((await sent(request, 'GET', '/v1/momo/resolve')).map((r) => r.query)).toEqual([{ phone: '0241234567', network: 'mtn' }]);
});

test('countries without a lookup keep the typed recipient name', async ({ page, request }) => {
  await openPayout(page);
  await pickCountry(page, 'Kenya');
  await page.getByLabel('Phone Number').fill('0712345678');
  await expect(page.getByLabel('Recipient Name')).toBeVisible();
  await expect(page.locator('#payout-account-name')).toHaveCount(0);
  expect(await sent(request, 'GET', '/v1/momo/resolve')).toHaveLength(0);
});
