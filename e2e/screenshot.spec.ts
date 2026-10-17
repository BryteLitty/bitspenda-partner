import { test } from '@playwright/test';

test('capture checkout settings', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(2000);
  
  // Navigate to checkout settings
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(3000);
  
  // Take full page screenshot
  await page.screenshot({ path: '/tmp/checkout-full.png', fullPage: true });
  
  // Select fiat mode and bank account
  await page.getByText(/Convert to/).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Bank Account/i }).click();
  await page.waitForTimeout(1000);
  
  // Take screenshot of bank section
  await page.screenshot({ path: '/tmp/checkout-bank.png', fullPage: true });
});
