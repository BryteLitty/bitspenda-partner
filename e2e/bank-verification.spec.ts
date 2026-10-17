import { test, expect } from '@playwright/test';

test.describe('Ghana Bank Account Verification', () => {
  test('verify United Bank of Africa account', async ({ page }) => {
    // Capture API responses for debugging
    page.on('response', async response => {
      if (response.url().includes('/banks/gh/resolve')) {
        const body = await response.json().catch(() => null);
        console.log('Bank Verification Response:', JSON.stringify(body, null, 2));
      }
      if (response.url().includes('/banks/gh')) {
        const body = await response.json().catch(() => null);
        console.log('Banks loaded:', body?.data?.length || body?.length || 0, 'banks');
      }
    });

    // Navigate to dashboard
    await page.goto('/');

    // Skip if not logged in
    const isLoginPage = await page.getByText('Welcome back').isVisible({ timeout: 2000 }).catch(() => false);
    if (isLoginPage) {
      test.skip(true, 'Not logged in - run auth setup first or login manually');
    }

    // Wait for dashboard
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 10000 });

    // Go to Checkout Settings
    await page.getByRole('link', { name: 'Checkout Settings' }).click();
    await expect(page.getByText('Settlement Method')).toBeVisible({ timeout: 15000 });

    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Select bank account
    await page.getByRole('button', { name: /Bank Account/i }).click();
    await expect(page.getByText('Bank Account Details')).toBeVisible();

    // Wait for banks to load
    await page.waitForTimeout(2000);

    // Open bank selector dropdown
    const bankDropdown = page.locator('.relative button').filter({ hasText: /(Select a bank|BANK|Ghana)/i }).first();
    await expect(bankDropdown).toBeVisible();
    await bankDropdown.click();

    // Wait for dropdown to open
    await expect(page.getByPlaceholder('Search banks...')).toBeVisible({ timeout: 3000 });

    // Search for United Bank of Africa
    await page.getByPlaceholder('Search banks...').fill('United Bank');
    await page.waitForTimeout(500);

    // Click on United Bank of Africa
    await page.getByText('United Bank of Africa').click();

    // Wait for dropdown to close
    await page.waitForTimeout(500);

    // Enter account number
    const accountInput = page.getByPlaceholder(/\d{10,}/);
    await accountInput.clear();
    await accountInput.fill('01526808201552');

    // Wait for auto-verification or trigger it
    await page.waitForTimeout(3000);

    // Take screenshot for debugging
    await page.screenshot({ path: 'test-results/bank-verification.png', fullPage: true });

    // Check for verification result
    const hasAccountName = await page.getByText(/Account Name|Verified|holder/i).isVisible({ timeout: 5000 }).catch(() => false);
    const hasError = await page.getByText(/could not resolve|not found|error/i).isVisible({ timeout: 1000 }).catch(() => false);

    console.log('Has account name:', hasAccountName);
    console.log('Has error:', hasError);

    // Log what we see on the page
    const pageContent = await page.locator('.space-y-4').textContent().catch(() => '');
    console.log('Form content:', pageContent?.substring(0, 500));
  });
});
