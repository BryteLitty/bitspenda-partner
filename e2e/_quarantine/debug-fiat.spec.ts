import { test, expect } from '@playwright/test';

test('debug fiat mode bank settings', async ({ page }) => {
  page.on('console', msg => {
    if (msg.text().includes('bank') || msg.text().includes('Bank') || msg.text().includes('settings')) {
      console.log('PAGE LOG:', msg.text());
    }
  });

  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(3000);
  
  // Click Convert to GHS (fiat mode)
  await page.getByText(/Convert to/).click();
  await page.waitForTimeout(1000);
  
  // Click Bank Account
  await page.getByRole('button', { name: /Bank Account/i }).click();
  await page.waitForTimeout(2000);
  
  // Take screenshot
  await page.screenshot({ path: '/tmp/debug-fiat.png', fullPage: true });
  
  // Find the bank section and log its content
  const bankSection = page.locator('text=Bank Account Details').locator('..');
  console.log('Bank section found:', await bankSection.count() > 0);
  
  // Get the verification message text if visible
  const verifyMsg = page.locator('text=/Select a bank|Enter your account|Verify Bank/');
  if (await verifyMsg.count() > 0) {
    console.log('Verification message:', await verifyMsg.first().textContent());
  }
});
