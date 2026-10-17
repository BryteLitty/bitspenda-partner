import { test as setup, expect } from '@playwright/test';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const authFile = join(__dirname, '../.playwright/.auth/user.json');

setup('authenticate', async ({ page }) => {
  // Navigate to login page
  await page.goto('/login');

  // Fill in login credentials
  const email = process.env.TEST_EMAIL || 'test@playwright.dev';
  const password = process.env.TEST_PASSWORD || 'Test1234!';

  await page.getByPlaceholder('you@company.com').fill(email);

  // Find password field and fill it
  await page.locator('input[type="password"]').fill(password);

  // Click sign in button (the submit button, not passkey)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();

  // Wait for successful login - redirect to dashboard or other page
  await page.waitForURL(/\/(dashboard|wallet|checkout|settings)/, { timeout: 15000 });

  // Save authentication state
  await page.context().storageState({ path: authFile });
});
