import { test } from '@playwright/test';

test('capture full checkout settings with scroll', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(3000);
  
  // Select fiat mode and bank account
  await page.getByText(/Convert to/).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Bank Account/i }).click();
  await page.waitForTimeout(2000);
  
  // Scroll down to see the full bank section including verification
  await page.evaluate(() => window.scrollTo(0, 500));
  await page.waitForTimeout(500);
  
  // Take screenshot
  await page.screenshot({ path: '/tmp/checkout-bank-scroll.png', fullPage: true });
});
