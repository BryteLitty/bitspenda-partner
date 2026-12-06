// Money and security actions are confirmed with a second factor ("Confirm it's you") just before
// they are sent, and the request carries the one-use token. Runs against the local mock API.
import { type APIRequestContext, type Page } from '@playwright/test';
import { test, expect, stepUpDialog, STEP_UP_CODE } from './step-up';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

type Logged = { method: string; path: string; body?: Record<string, unknown>; stepUpToken?: string };

test.beforeEach(async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
  // These tests answer the dialog themselves.
  await page.removeLocatorHandler(stepUpDialog(page));
});

async function sent(request: APIRequestContext, method: string, path: string): Promise<Logged[]> {
  const all: Logged[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return all.filter((r) => r.method === method && r.path === path);
}

async function saveWebhook(page: Page) {
  await page.goto('/settings/webhook');
  await page.getByLabel('URL').fill('https://api.example.com/hooks');
  await page.getByRole('button', { name: 'Save Webhook' }).click();
}

test('a protected action asks for the code first, then sends the request with the token', async ({ page, request }) => {
  await saveWebhook(page);
  const dialog = stepUpDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Change your webhook URL');
  // Nothing goes out before it is confirmed.
  expect(await sent(request, 'PUT', '/tenant/settings/webhook')).toHaveLength(0);

  await dialog.getByLabel('6-digit code from your authenticator app').fill('000000');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Invalid TOTP code');
  expect(await sent(request, 'PUT', '/tenant/settings/webhook')).toHaveLength(0);

  await dialog.getByLabel('6-digit code from your authenticator app').fill(STEP_UP_CODE);
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Webhook configured successfully')).toBeVisible();
  await expect.poll(async () => (await sent(request, 'PUT', '/tenant/settings/webhook')).map((r) => r.stepUpToken)).toEqual(['stepup_1']);
  expect((await sent(request, 'POST', '/tenant/mfa/step-up')).map((r) => r.body)).toEqual([{ totp_code: '000000' }, { totp_code: STEP_UP_CODE }]);
});

test('cancelling the confirmation sends nothing and says so', async ({ page, request }) => {
  await saveWebhook(page);
  const dialog = stepUpDialog(page);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Not confirmed, so nothing was sent.')).toBeVisible();
  expect(await sent(request, 'PUT', '/tenant/settings/webhook')).toHaveLength(0);
});

test('when the API still asks for confirmation, the dashboard confirms again once and retries with a new token', async ({ page, request }) => {
  let refused = false;
  await page.route('**/tenant/settings/webhook', async (route) => {
    if (route.request().method() === 'PUT' && !refused) {
      refused = true;
      return route.fulfill({ status: 403, json: { error: { code: 'STEP_UP_REQUIRED', message: 'Confirm this action with your authenticator code or passkey: send X-Step-Up-Token' } } });
    }
    return route.fallback();
  });
  await saveWebhook(page);
  const dialog = stepUpDialog(page);
  for (let i = 1; i <= 2; i++) {
    await dialog.getByLabel('6-digit code from your authenticator app').fill(STEP_UP_CODE);
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect.poll(async () => (await sent(request, 'POST', '/tenant/mfa/step-up')).length).toBe(i);
  }
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Webhook configured successfully')).toBeVisible();
  // The refused request never reached the mock; the retry carries the second token.
  expect((await sent(request, 'PUT', '/tenant/settings/webhook')).map((r) => r.stepUpToken)).toEqual(['stepup_2']);
});

test('a used or expired token is not retried: its message is shown', async ({ page, request }) => {
  await page.route('**/tenant/settings/webhook', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 403, json: { error: { code: 'STEP_UP_INVALID', message: 'The confirmation is invalid, expired or already used. Confirm again.' } } })
      : route.fallback(),
  );
  await saveWebhook(page);
  const dialog = stepUpDialog(page);
  await dialog.getByLabel('6-digit code from your authenticator app').fill(STEP_UP_CODE);
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('The confirmation is invalid, expired or already used. Confirm again.')).toBeVisible();
  await expect(dialog).toBeHidden();
  expect(await sent(request, 'POST', '/tenant/mfa/step-up')).toHaveLength(1);
});

test('an admin without an authenticator or passkey is sent to the Security page', async ({ page, request }) => {
  await page.route('**/tenant/mfa/status', (route) => route.fulfill({ json: { totp_enabled: false, passkey_enabled: false } }));
  await saveWebhook(page);
  const dialog = stepUpDialog(page);
  await expect(dialog).toContainText('Money and security actions need an authenticator app or a passkey');
  await expect(dialog.getByRole('link', { name: 'Security page' })).toHaveAttribute('href', '/security');
  await expect(dialog.getByLabel('6-digit code from your authenticator app')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(await sent(request, 'PUT', '/tenant/settings/webhook')).toHaveLength(0);
});
