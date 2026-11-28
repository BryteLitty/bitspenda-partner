import { test } from '@playwright/test';

test('capture full checkout with large viewport', async ({ page }) => {
  // Set a very tall viewport
  await page.setViewportSize({ width: 1280, height: 2000 });
  
  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(3000);
  
  // Select fiat mode and bank account
  await page.getByText(/Convert to/).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Bank Account/i }).click();
  await page.waitForTimeout(2000);
  
  // Take full page screenshot with large viewport
  await page.screenshot({ path: '/tmp/checkout-large.png', fullPage: true });
});
