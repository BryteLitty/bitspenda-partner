import { test } from '@playwright/test';

test('capture bottom of checkout settings', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(3000);
  
  // Select fiat mode and bank account
  await page.getByText(/Convert to/).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Bank Account/i }).click();
  await page.waitForTimeout(2000);
  
  // Scroll down more
  await page.evaluate(() => window.scrollTo(0, 800));
  await page.waitForTimeout(500);
  
  // Take screenshot of viewport (not full page)
  await page.screenshot({ path: '/tmp/checkout-bottom.png' });
  
  // Also take full page for reference
  await page.screenshot({ path: '/tmp/checkout-fullpage.png', fullPage: true });
});
