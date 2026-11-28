import { test as setup } from '@playwright/test';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { MOCK_CREDENTIALS } from './mock-api/fixtures.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const authFile = join(__dirname, '../.playwright/.auth/user.json');

// Signs in against the local mock API with its fictional fixture account.
setup('authenticate', async ({ page }) => {
  await page.goto('/login');
  await page.getByPlaceholder('you@company.com').fill(MOCK_CREDENTIALS.email);
  await page.locator('input[type="password"]').fill(MOCK_CREDENTIALS.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.context().storageState({ path: authFile });
});
