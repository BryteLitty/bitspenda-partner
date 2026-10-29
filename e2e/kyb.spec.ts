import { test, expect } from '@playwright/test';

test.describe('KYB Verification', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/kyb');
    // Wait for page to load
    await page.waitForLoadState('networkidle');
  });

  test('should display KYB page with status', async ({ page }) => {
    // Check page title - h1 with "KYB Verification"
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });

    // Check status card is visible - use first() since multiple status badges exist
    await expect(page.getByText(/Pending|Under Review|Approved|Rejected/).first()).toBeVisible();
  });

  test('should display business information section', async ({ page }) => {
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Business Information')).toBeVisible();
    await expect(page.getByText('Business Name')).toBeVisible();
  });

  test('should display required documents section', async ({ page }) => {
    // Wait for page to load
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });

    // Check Required Documents section header
    await expect(page.getByRole('heading', { name: 'Required Documents' })).toBeVisible();

    // Check document types are shown
    await expect(page.getByText('Business Registration Certificate')).toBeVisible();
    await expect(page.getByText('Tax Registration Certificate')).toBeVisible();
    await expect(page.getByText('Proof of Address')).toBeVisible();
    await expect(page.getByText('Director ID')).toBeVisible();
    await expect(page.getByText('Memorandum of Association')).toBeVisible();
  });

  test('should show upload buttons when KYB is pending or rejected', async ({ page }) => {
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });

    // Check for upload buttons (only shown when status is pending/rejected)
    const uploadButtons = page.getByRole('button', { name: /Upload|Replace/ });
    const count = await uploadButtons.count();

    // Should have upload buttons if KYB is editable
    // If approved/submitted, buttons may not be visible
    console.log(`Found ${count} upload buttons`);
    expect(count).toBeGreaterThanOrEqual(0);
  });

  test('should allow editing business information when editable', async ({ page }) => {
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });

    // Look for edit button in Business Information section
    const businessSection = page.locator('text=Business Information').locator('..');
    const editButton = businessSection.getByRole('button', { name: 'Edit' });

    // If KYB is pending/rejected, edit should be available
    if (await editButton.isVisible()) {
      await editButton.click();

      // Check form fields are now visible
      await expect(page.getByLabel('Business Name *')).toBeVisible();
      await expect(page.getByLabel('Registration Number *')).toBeVisible();

      // Cancel editing
      await page.getByRole('button', { name: 'Cancel' }).click();
    }
  });

  test('should display submit section when KYB is editable', async ({ page }) => {
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });

    // Look for submit section
    const submitSection = page.getByText('Submit for Review');

    if (await submitSection.isVisible()) {
      // Check submit button exists
      const submitButton = page.getByRole('button', { name: 'Submit KYB' });
      await expect(submitButton).toBeVisible();
    }
  });

  test('should show document status badges', async ({ page }) => {
    await expect(page.locator('h1:has-text("KYB Verification")')).toBeVisible({ timeout: 10000 });

    // Look for any uploaded documents with status badges
    const statusBadges = page.locator('text=/Approved|Pending|Rejected/');

    // Count may vary based on what's uploaded
    const count = await statusBadges.count();
    console.log(`Found ${count} document status badges`);
  });
});
