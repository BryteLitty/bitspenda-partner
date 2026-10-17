import { test, expect } from '@playwright/test';

test('debug banks API response', async ({ page }) => {
  page.on('response', async response => {
    if (response.url().includes('/banks')) {
      const body = await response.json().catch(() => null);
      console.log('Banks API Full Response:', JSON.stringify(body, null, 2).slice(0, 1000));
    }
  });

  await page.goto('/');
  await page.waitForTimeout(2000);
  
  await page.getByRole('link', { name: 'Checkout Settings' }).click();
  await page.waitForTimeout(5000);
});
