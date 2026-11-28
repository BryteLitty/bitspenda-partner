import { test, expect } from '@playwright/test';

test('debug banks API response', async ({ page }) => {
  // Capture API responses for banks
  page.on('response', async response => {
    if (response.url().includes('/banks')) {
      const body = await response.json().catch(() => null);
      console.log('Banks API Response (first 3):', JSON.stringify(body?.slice(0, 3), null, 2));
      console.log('Total banks:', body?.length);
      
      // Check if any bank has empty code
      const emptyCodeBank = body?.find((b: any) => !b.code || b.code === '');
      if (emptyCodeBank) {
        console.log('Found bank with empty code:', emptyCodeBank);
      }
      
      // Find Zenith bank
      const zenith = body?.find((b: any) => b.name.includes('ZENITH'));
      if (zenith) {
        console.log('Zenith bank:', zenith);
      }
    }
  });

  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(5000);
});
