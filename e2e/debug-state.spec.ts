import { test, expect } from '@playwright/test';

test('debug bank state values', async ({ page }) => {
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
  
  // Get the actual text displayed in the bank dropdown button
  const bankDropdownButton = page.locator('.relative button').filter({ hasText: /Select a bank|ZENITH|GHANA|BANK|building/i }).first();
  const buttonExists = await bankDropdownButton.count() > 0;
  console.log('Bank dropdown button found:', buttonExists);
  
  if (buttonExists) {
    const buttonText = await bankDropdownButton.textContent();
    console.log('Bank dropdown button text:', JSON.stringify(buttonText));
  }
  
  // Get the account number input value
  const accountInput = page.locator('input[placeholder*="0152"]');
  if (await accountInput.count() > 0) {
    const accountValue = await accountInput.inputValue();
    console.log('Account number value:', JSON.stringify(accountValue));
  }
  
  // Check what verification message is shown
  const selectBankMsg = page.locator('text=Select a bank to continue');
  const enterAccountMsg = page.locator('text=/Enter your account number/');
  const verifyBtn = page.locator('button:has-text("Verify Bank Account")');
  const verifiedMsg = page.locator('text=Account verified');
  
  console.log('Shows "Select a bank to continue":', await selectBankMsg.count() > 0);
  console.log('Shows "Enter your account number":', await enterAccountMsg.count() > 0);
  console.log('Shows Verify button:', await verifyBtn.count() > 0);
  console.log('Shows Verified message:', await verifiedMsg.count() > 0);
});
