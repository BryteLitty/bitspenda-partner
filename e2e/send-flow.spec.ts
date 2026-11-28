import { test, expect, type Page } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function startGhanaPayout(page: Page) {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Send payout', exact: true }).first().click();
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
  await page.getByRole('button', { name: 'Send payout', exact: true }).first().click();
  await expect(page.getByText('Pay Lightning Invoice')).toBeVisible();
  await completePayoutOnPoll(page);
  await expect(page.getByText('Payout Complete!')).toBeVisible({ timeout: 10_000 });
});
