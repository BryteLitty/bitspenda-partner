import { test, expect, type APIRequestContext } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

async function mockState(request: APIRequestContext, state: Record<string, unknown>) {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
  if (Object.keys(state).length) await request.post(`${MOCK_API_URL}/__mock/state`, { data: state });
}

async function lastSettingsUpdate(request: APIRequestContext) {
  const log: { method: string; path: string; body: Record<string, unknown> }[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return log.filter((r) => r.method === 'PUT' && r.path === '/tenant/checkout/settings').at(-1)?.body;
}

test.describe('Checkout settings (Ghana)', () => {
  test.beforeEach(async ({ page, request }) => {
    await mockState(request, {});
    await page.goto('/checkout/settings');
    await expect(page.getByRole('heading', { name: 'Checkout settings' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How do you want to be paid?' })).toBeVisible();
  });

  test('shows both settlement modes with their fees', async ({ page }) => {
    const bitcoin = page.getByRole('radio', { name: /Keep as Bitcoin/ });
    const fiat = page.getByRole('radio', { name: /Convert to GHS/ });
    await expect(bitcoin).toHaveAttribute('aria-checked', 'true');
    await expect(bitcoin).toContainText('0% fees');
    await expect(fiat).toContainText('1.5% fee');
    await fiat.click();
    await expect(fiat).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('You have unsaved changes')).toBeVisible();
  });

  test('offers bank and mobile money destinations and timing for fiat', async ({ page }) => {
    await page.getByRole('radio', { name: /Convert to GHS/ }).click();
    await expect(page.getByRole('button', { name: 'Bank', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mobile Money', exact: true })).toBeVisible();
    for (const t of ['instant', 'daily', 'weekly']) {
      await expect(page.getByRole('button', { name: new RegExp(t, 'i') })).toBeVisible();
    }
  });

  test('shows the Lightning Address section', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Lightning Address' })).toBeVisible();
  });
});

test('Kenya: saving mobile money sends a momo split (R7)', async ({ page, request }) => {
  await mockState(request, { country: 'KE' });
  await page.goto('/checkout/settings');
  await page.getByRole('radio', { name: /Convert to KES/ }).click();
  // No bank/MoMo toggle in Kenya: the MoMo form shows directly.
  await expect(page.getByRole('button', { name: 'Bank', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Select provider/ }).click();
  await page.getByRole('button', { name: 'M-Pesa' }).click();
  await page.getByLabel('Mobile money number').fill('0712345678');
  await page.getByRole('button', { name: 'Save Settings' }).click();

  await expect.poll(() => lastSettingsUpdate(request)).toBeTruthy();
  const body = await lastSettingsUpdate(request);
  expect(body?.momo_provider).toBe('mpesa');
  expect(body?.momo_number).toBe('0712345678');
  expect(body?.bank_code).toBeUndefined();
  expect((body?.settlement_config as { splits: { destination: string }[] }).splits[0].destination).toBe('momo');
});

test('removing a bank account sends explicit empty values (R8)', async ({ page, request }) => {
  await mockState(request, {
    checkoutOverrides: {
      settlement_mode: 'fiat',
      fiat_currency: 'GHS',
      bank_code: 'GH002',
      account_number: '0152680820',
      account_name: 'TEST ACCOUNT HOLDER',
      settlement_config: { splits: [{ destination: 'bank', percentage: 1 }], timing: 'instant', min_payout_sats: 0 },
    },
  });
  await page.goto('/checkout/settings');
  await expect(page.getByText('TEST ACCOUNT HOLDER')).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Password' }).click();
  await dialog.getByLabel('Password', { exact: true }).fill('anything');
  await dialog.getByRole('button', { name: /Verify/ }).click();

  await expect.poll(() => lastSettingsUpdate(request)).toBeTruthy();
  const body = await lastSettingsUpdate(request);
  expect(body).toMatchObject({ bank_code: '', account_number: '' });
  await expect(page.getByText('Bank account removed')).toBeVisible();
});
