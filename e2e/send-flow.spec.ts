import { type Page } from '@playwright/test';
import { test, expect } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

/** The dashboard's one Send button asks where the money goes; bank or mobile money opens the payout form. */
async function openPayout(page: Page) {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Bank or mobile money/ }).click();
}

async function startGhanaPayout(page: Page) {
  await page.goto('/dashboard');
  await openPayout(page);
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();
  await page.getByRole('button', { name: 'Generate Invoice' }).click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();
}

function completePayoutOnPoll(page: Page) {
  return page.route('**/tenant/payouts/po_new', (route) =>
    route.fulfill({
      json: {
        id: 'po_new', quote_id: 'qt_new', status: 'completed', from_asset: 'BTC', to_currency: 'GHS', country: 'GH',
        amount: '8.06', usd_amount: '8.06', settlement_amount: '100.00', fees: '0.08', created_at: new Date().toISOString(),
      },
    }),
  );
}

test('the receipt stays on screen after a payout completes (R5)', async ({ page }) => {
  test.setTimeout(45_000);
  await startGhanaPayout(page);
  await completePayoutOnPoll(page);
  await expect(page.getByText('Payout Complete!')).toBeVisible({ timeout: 10_000 });
  // The dashboard reloads in the background; the sheet must not reset to an empty form.
  await page.waitForTimeout(1500);
  await expect(page.getByText('Payout Complete!')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
});

test('status polling resumes after the sheet is closed and reopened (R4)', async ({ page }) => {
  test.setTimeout(45_000);
  await startGhanaPayout(page);
  await page.keyboard.press('Escape'); // preventClose: Escape is blocked, so close via the page
  await page.goto('/dashboard');
  await openPayout(page);
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();
  await completePayoutOnPoll(page);
  await expect(page.getByText('Payout Complete!')).toBeVisible({ timeout: 10_000 });
});

test('an expired quote is refreshed in place, keeping the recipient', async ({ page, request }) => {
  // The first quote comes back already expired; the mock answers the second as usual.
  let quotes = 0;
  await page.route('**/tenant/payouts/quotes', async (route) => {
    quotes += 1;
    if (quotes > 1) return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: { ...json, expires_at: new Date(Date.now() - 1000).toISOString() } });
  });

  await page.goto('/dashboard');
  await openPayout(page);
  await page.getByLabel(/Amount \(GHS\)/).fill('100');
  await page.getByLabel('Phone Number').fill('0241234567');
  await page.getByRole('button', { name: 'Get Quote' }).click();

  // No red error and no dead button: one calm note and a way forward.
  await expect(page.getByRole('status').filter({ hasText: 'This quote has expired' })).toBeVisible();
  await expect(page.getByText('Please go back and get a new quote')).toHaveCount(0);
  await page.getByRole('button', { name: 'Get new quote' }).click();

  // A fresh quote for the same details, still on the confirm step, ready to pay.
  await expect(page.getByText(/Expires in/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate Invoice' })).toBeEnabled();
  await expect(page.getByText('0241234567')).toBeVisible();
  expect(quotes).toBe(2);
  const logged: { method: string; path: string; body?: Record<string, unknown> }[] =
    await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  const sent = logged.filter((r) => r.method === 'POST' && r.path === '/tenant/payouts/quotes');
  expect(sent).toHaveLength(2);
  expect(sent[1].body).toMatchObject({ settlement_amount: '100', country: 'GH' });
});
