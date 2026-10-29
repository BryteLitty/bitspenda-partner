# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.setup.ts >> authenticate
- Location: e2e/auth.setup.ts:9:1

# Error details

```
Error: page.goto: Target page, context or browser has been closed
```

# Test source

```ts
  1  | import { test as setup, expect } from '@playwright/test';
  2  | import { fileURLToPath } from 'url';
  3  | import { dirname, join } from 'path';
  4  | 
  5  | const __filename = fileURLToPath(import.meta.url);
  6  | const __dirname = dirname(__filename);
  7  | const authFile = join(__dirname, '../.playwright/.auth/user.json');
  8  | 
  9  | setup('authenticate', async ({ page }) => {
  10 |   // Navigate to login page
> 11 |   await page.goto('/login');
     |              ^ Error: page.goto: Target page, context or browser has been closed
  12 | 
  13 |   // Fill in login credentials
  14 |   const email = process.env.TEST_EMAIL || 'test@playwright.dev';
  15 |   const password = process.env.TEST_PASSWORD || 'Test1234!';
  16 | 
  17 |   await page.getByPlaceholder('you@company.com').fill(email);
  18 | 
  19 |   // Find password field and fill it
  20 |   await page.locator('input[type="password"]').fill(password);
  21 | 
  22 |   // Click sign in button (the submit button, not passkey)
  23 |   await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  24 | 
  25 |   // Wait for successful login - redirect to dashboard or other page
  26 |   await page.waitForURL(/\/(dashboard|wallet|checkout|settings)/, { timeout: 15000 });
  27 | 
  28 |   // Save authentication state
  29 |   await page.context().storageState({ path: authFile });
  30 | });
  31 | 
```