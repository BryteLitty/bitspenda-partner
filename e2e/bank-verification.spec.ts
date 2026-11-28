import { test, expect } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.describe('Ghana bank account verification', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${MOCK_API_URL}/__mock/reset`);
  });

  test('resolves and shows the account holder name', async ({ page }) => {
    await page.goto('/checkout/settings');
    await page.getByRole('radio', { name: /Convert to GHS/ }).click();
    await page.getByRole('button', { name: 'Bank', exact: true }).click();

    await page.getByRole('button', { name: /Select a bank/ }).click();
    await page.getByPlaceholder('Search banks...').fill('United Bank');
    await page.getByRole('button', { name: 'United Bank of Africa' }).click();

    await page.getByLabel('Bank account number').fill('0152680820');

    await expect(page.getByText('TEST ACCOUNT HOLDER')).toBeVisible({ timeout: 5000 });
  });
});
