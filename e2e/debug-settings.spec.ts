import { test, expect } from '@playwright/test';

test('debug checkout settings API', async ({ page }) => {
  // Capture console logs
  page.on('console', msg => {
    console.log('PAGE LOG:', msg.text());
  });

  // Capture API responses
  page.on('response', async response => {
    if (response.url().includes('checkout/settings')) {
      const body = await response.json().catch(() => null);
      console.log('API Response:', JSON.stringify(body, null, 2));
    }
  });

  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(5000);
  
  // Check the bank dropdown value
  const bankDropdown = page.locator('.relative button').filter({ hasText: /(Select a bank|ZENITH|GHANA|BANK)/i }).first();
  const bankText = await bankDropdown.textContent();
  console.log('Bank Dropdown Text:', bankText);
});
