import { test, expect } from '@playwright/test';

// Skip auth dependency for manual testing
test.describe('Checkout Settings Page', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard first (using stored auth state)
    await page.goto('/');

    // If we hit the login page, skip the test
    const isLoginPage = await page.getByText('Welcome back').isVisible({ timeout: 2000 }).catch(() => false);
    if (isLoginPage) {
      test.skip(true, 'Not logged in - run auth setup first or login manually');
    }

    // Wait for dashboard to load, then navigate via sidebar
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 10000 });

    // Click on "Checkout Settings" in the sidebar
    await page.getByRole('link', { name: 'Checkout Settings' }).click();

    // Wait for the page to fully load - settlement options should be visible
    await expect(page.getByText('Settlement Method')).toBeVisible({ timeout: 15000 });
  });

  test('page loads with settlement method options', async ({ page }) => {
    // Check both settlement mode options are visible
    await expect(page.getByText('Keep as Bitcoin')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Convert to/)).toBeVisible();
  });

  test('can switch between Lightning and Fiat settlement modes', async ({ page }) => {
    // Click on "Keep as Bitcoin" option
    await page.getByText('Keep as Bitcoin').click();

    // Verify Lightning mode is selected (should show 0% fees)
    await expect(page.getByText('0% fees')).toBeVisible();

    // Click on "Convert to" option (fiat)
    await page.getByText(/Convert to/).click();

    // Verify Fiat mode shows fee
    await expect(page.getByText(/1\.5% fee/)).toBeVisible();
  });

  test('shows bank and mobile money options for fiat settlement', async ({ page }) => {
    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Check for bank account option
    await expect(page.getByRole('button', { name: /Bank Account/i })).toBeVisible();

    // Check for mobile money option
    await expect(page.getByRole('button', { name: /Mobile Money/i })).toBeVisible();
  });

  test('can select bank and enter account details', async ({ page }) => {
    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Select bank account option
    await page.getByRole('button', { name: /Bank Account/i }).click();

    // Check bank details form appears
    await expect(page.getByText('Bank Account Details')).toBeVisible();
    // Account number input should be visible (uses placeholder)
    await expect(page.getByPlaceholder(/\d{10,}/)).toBeVisible();
  });

  test('bank selector can be opened and shows available banks', async ({ page }) => {
    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Select bank account option
    await page.getByRole('button', { name: /Bank Account/i }).click();

    // Wait for bank details form
    await expect(page.getByText('Bank Account Details')).toBeVisible();

    // Wait a moment for the form to stabilize
    await page.waitForTimeout(500);

    // Find and click the bank selector dropdown
    // It shows a bank name like "ZENITH BANK GHANA LTD" or "Select a bank..."
    // The dropdown is inside the Bank Account Details section, NOT the "Bank Account" button
    const bankDropdown = page.locator('.relative button').filter({ hasText: /(Select a bank|ZENITH|GHANA|BANK)/i }).first();
    await expect(bankDropdown).toBeVisible();
    await bankDropdown.click();

    // Verify the dropdown opens and shows search box
    await expect(page.getByPlaceholder('Search banks...')).toBeVisible({ timeout: 3000 });

    // Verify banks are available in the list
    await expect(page.getByText(/banks available/)).toBeVisible();
  });

  test('Ghana bank account shows verification UI', async ({ page }) => {
    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Select bank account
    await page.getByRole('button', { name: /Bank Account/i }).click();

    // Wait for the bank selector to be visible
    await expect(page.getByText('Bank Account Details')).toBeVisible();

    // Check that bank selector and account number input are visible
    await expect(page.getByText('Bank', { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder(/\d{10,}/)).toBeVisible();

    // Check that "Save Settlement Settings" button exists
    const saveButton = page.getByRole('button', { name: /Save Settlement Settings/i });
    await expect(saveButton).toBeVisible();
  });

  test('shows settlement timing options', async ({ page }) => {
    // Select fiat settlement to see timing options
    await page.getByText(/Convert to/).click();

    // Check timing options
    await expect(page.getByText('Settlement Timing')).toBeVisible();
    await expect(page.getByText('Instant')).toBeVisible();
    await expect(page.getByText('Daily')).toBeVisible();
    await expect(page.getByText('Weekly')).toBeVisible();
  });

  test('Lightning Address section is visible', async ({ page }) => {
    // Check Lightning Address section header
    await expect(page.getByRole('heading', { name: 'Lightning Address' })).toBeVisible();
  });
});

test.describe('Checkout Settings - Mobile Money', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard first (using stored auth state)
    await page.goto('/');

    const isLoginPage = await page.getByText('Welcome back').isVisible({ timeout: 2000 }).catch(() => false);
    if (isLoginPage) {
      test.skip(true, 'Not logged in');
    }

    // Wait for dashboard to load, then navigate via sidebar
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 10000 });

    // Click on "Checkout Settings" in the sidebar
    await page.getByRole('link', { name: 'Checkout Settings' }).click();

    // Wait for the page to fully load
    await expect(page.getByText('Settlement Method')).toBeVisible({ timeout: 15000 });
  });

  test('can select mobile money option', async ({ page }) => {
    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Select mobile money
    await page.getByText('Mobile Money').click();

    // Check mobile money form appears
    await expect(page.getByText('Mobile Money Details')).toBeVisible();
  });

  test('shows MoMo provider dropdown', async ({ page }) => {
    // Select fiat settlement
    await page.getByText(/Convert to/).click();

    // Select mobile money
    await page.getByText('Mobile Money').click();

    // Check provider selector is visible
    await expect(page.getByText('Provider', { exact: true })).toBeVisible();
  });
});
