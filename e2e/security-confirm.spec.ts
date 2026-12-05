// Changing sign-in methods needs proof it is the admin: the password when the account has no
// passkey. Runs against the local mock API (fictional data).
import { test, expect, type APIRequestContext } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function bodyOf(request: APIRequestContext, method: string, path: string) {
  const all: { method: string; path: string; body?: Record<string, unknown> }[] = await (await request.get(`${MOCK_API_URL}/__mock/requests`)).json();
  return all.filter((r) => r.method === method && r.path === path).map((r) => r.body);
}

test('adding a passkey asks for the password and sends it with the registration request', async ({ page, request }) => {
  await page.goto('/security');
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByLabel('Passkey name').fill('Work laptop');
  const register = page.getByRole('button', { name: 'Register' });
  await expect(register).toBeDisabled();

  const password = page.getByLabel('Confirm your password', { exact: true });
  await password.fill('mock-only-password');
  await expect(password).toHaveAttribute('type', 'password');
  await register.click();
  await expect.poll(() => bodyOf(request, 'POST', '/tenant/passkeys/register/start')).toEqual([{ password: 'mock-only-password' }]);
});

test('turning on two-factor asks for the password and sends it with the code', async ({ page, request }) => {
  await page.route('**/tenant/mfa/status', (route) => route.fulfill({ json: { totp_enabled: false, passkey_enabled: false } }));
  await page.route('**/tenant/mfa/totp/setup', (route) =>
    route.fulfill({ json: { secret: 'MOCKSECRET', qr_code_url: 'otpauth://totp/mock?secret=MOCKSECRET', backup_codes: ['aaaa-bbbb'] } }),
  );
  await page.goto('/security');
  await page.getByRole('button', { name: 'Enable' }).click();
  await page.getByPlaceholder('000000').fill('123456');
  const verify = page.getByRole('button', { name: 'Verify' });
  await expect(verify).toBeDisabled();
  await page.getByLabel('Confirm your password', { exact: true }).fill('mock-only-password');
  await verify.click();
  await expect.poll(() => bodyOf(request, 'POST', '/tenant/mfa/totp/verify')).toEqual([{ code: '123456', password: 'mock-only-password' }]);
});
