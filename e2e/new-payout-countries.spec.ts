import { type APIRequestContext, type Page } from '@playwright/test';
import { test, expect } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

type Logged = { method: string; path: string; body?: Record<string, unknown> };

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function logged(request: APIRequestContext, path: RegExp): Promise<Logged[]> {
  const all: Logged[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return all.filter((r) => r.method === 'POST' && path.test(r.path));
}

async function pickCountry(page: Page, name: string) {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Bank or mobile money/ }).click();
  const toggle = page.locator('#payout-destination');
  const option = page.locator('#payout-destination ~ div button', { hasText: name });
  // Retry while the sheet is still sliding in.
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(option).toBeVisible({ timeout: 1000 });
  }).toPass();
  await option.click();
  await expect(toggle).toContainText(name);
}

test('a Rwanda payout sends RW, RWF, the network and a +250 number', async ({ page, request }) => {
  await pickCountry(page, 'Rwanda');
  await page.getByLabel(/Amount \(RWF\)/).fill('1000');
  await page.getByRole('radio', { name: 'Airtel Money' }).click();
  await page.getByLabel('Phone Number').fill('0725452025');
  await page.getByLabel('Recipient Name').fill('Raymond Tetteh');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();

  const [quote] = await logged(request, /^\/tenant\/payouts\/quotes$/);
  expect(quote.body).toMatchObject({ country: 'RW', to_currency: 'RWF', settlement_amount: '1000' });

  const [init] = await logged(request, /^\/tenant\/payouts\/[^/]+\/initialize$/);
  expect(init.body?.beneficiary).toEqual({
    type: 'mobile_money',
    account_number: '+250725452025',
    account_name: 'Raymond Tetteh',
    country: 'RW',
    network: 'airtel',
  });
});

test('a Gambia payout sends GM, GMD, the network and a +220 number', async ({ page, request }) => {
  await pickCountry(page, 'Gambia');
  await page.getByLabel(/Amount \(GMD\)/).fill('500');
  await page.getByRole('radio', { name: 'QMoney' }).click();
  await page.getByLabel('Phone Number').fill('7123456');
  await page.getByLabel('Recipient Name').fill('Awa Jallow');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();

  const [quote] = await logged(request, /^\/tenant\/payouts\/quotes$/);
  expect(quote.body).toMatchObject({ country: 'GM', to_currency: 'GMD', settlement_amount: '500' });

  const [init] = await logged(request, /^\/tenant\/payouts\/[^/]+\/initialize$/);
  expect(init.body?.beneficiary).toMatchObject({ account_number: '+2207123456', country: 'GM', network: 'qmoney' });
});

test("a Côte d'Ivoire payout sends CI, XOF, the network and 225 with the leading 0", async ({ page, request }) => {
  await pickCountry(page, "Côte d'Ivoire");
  await page.getByLabel(/Amount \(XOF\)/).fill('5000');
  await page.getByRole('radio', { name: 'Moov Money' }).click();
  await page.getByLabel('Phone Number').fill('0171933556');
  await page.getByLabel('Recipient Name').fill('Kouame Yao');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();

  const [quote] = await logged(request, /^\/tenant\/payouts\/quotes$/);
  expect(quote.body).toMatchObject({ country: 'CI', to_currency: 'XOF', settlement_amount: '5000' });

  const [init] = await logged(request, /^\/tenant\/payouts\/[^/]+\/initialize$/);
  expect(init.body?.beneficiary).toMatchObject({ account_number: '2250171933556', country: 'CI', network: 'moov' });
});

test('a number Rwanda networks cannot have is refused before any quote', async ({ page, request }) => {
  await pickCountry(page, 'Rwanda');
  await page.getByLabel(/Amount \(RWF\)/).fill('1000');
  await page.getByRole('radio', { name: 'MTN Mobile Money' }).click();
  await page.getByLabel('Phone Number').fill('0745452025');
  await page.getByLabel('Recipient Name').fill('Raymond Tetteh');
  await page.getByRole('button', { name: 'Get Quote' }).click();

  await expect(page.getByText('Enter a Rwanda MTN or Airtel number')).toBeVisible();
  expect(await logged(request, /^\/tenant\/payouts\/quotes$/)).toHaveLength(0);
});
