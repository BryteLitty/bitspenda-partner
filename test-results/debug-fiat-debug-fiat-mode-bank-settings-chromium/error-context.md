# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: debug-fiat.spec.ts >> debug fiat mode bank settings
- Location: e2e/debug-fiat.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /Bank Account/i })

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - generic [ref=e3]:
    - complementary [ref=e4]:
      - generic [ref=e5]:
        - generic [ref=e6]:
          - img "BitSpenda" [ref=e7]
          - generic [ref=e8]: BitSpenda Partner
        - navigation [ref=e9]:
          - link "Dashboard" [ref=e10] [cursor=pointer]:
            - /url: /dashboard
          - link "Wallet" [ref=e17] [cursor=pointer]:
            - /url: /wallet
          - link "Payments" [ref=e22] [cursor=pointer]:
            - /url: /checkout/sessions
          - link "Payment Links" [ref=e28] [cursor=pointer]:
            - /url: /checkout/links
          - link "Checkout Settings" [ref=e33] [cursor=pointer]:
            - /url: /checkout/settings
          - link "Transactions" [ref=e38] [cursor=pointer]:
            - /url: /payouts
          - link "API Keys" [ref=e42] [cursor=pointer]:
            - /url: /api-keys
          - link "Webhooks" [ref=e48] [cursor=pointer]:
            - /url: /settings/webhook
          - link "Account" [ref=e54] [cursor=pointer]:
            - /url: /account
          - link "Security" [ref=e60] [cursor=pointer]:
            - /url: /security
          - link "Sessions" [ref=e65] [cursor=pointer]:
            - /url: /sessions
          - link "Audit Logs" [ref=e69] [cursor=pointer]:
            - /url: /audit-logs
        - generic [ref=e74]:
          - generic [ref=e75]:
            - generic [ref=e76]: Highteum Inc
            - generic [ref=e77]: Test User
          - button "Sign Out" [ref=e78]
        - button "Collapse" [ref=e83]
    - generic [ref=e86]:
      - banner [ref=e87]:
        - generic [ref=e88]:
          - generic [ref=e89]: Highteum Inc
          - generic [ref=e91]: test@playwright.dev
      - main [ref=e92]:
        - generic [ref=e93]:
          - generic [ref=e94]:
            - generic [ref=e95]:
              - heading "Checkout Settings" [level=1] [ref=e96]
              - paragraph [ref=e97]: Configure how you receive payments
            - generic [ref=e98]:
              - generic [ref=e99]: 🇬🇭 Ghana
              - generic [ref=e100]: Active
          - generic [ref=e101]:
            - generic [ref=e103]:
              - generic [ref=e104]:
                - generic [ref=e105]:
                  - heading "Settlement Mode" [level=2] [ref=e106]
                  - paragraph [ref=e107]: How you receive payments
                - generic [ref=e108]: GHS
              - generic [ref=e109]:
                - button "Keep as Bitcoin 0% fees" [ref=e110]:
                  - generic [ref=e113]: Keep as Bitcoin
                  - generic [ref=e114]: 0% fees
                - button "Convert to GHS 1.5% fee" [active] [ref=e115]:
                  - generic [ref=e120]: Convert to GHS
                  - generic [ref=e121]: 1.5% fee
              - generic [ref=e122]:
                - generic [ref=e123]:
                  - button "Bank" [ref=e124]
                  - button "Mobile Money" [ref=e129]
                - generic [ref=e133]:
                  - generic [ref=e138]:
                    - generic [ref=e139]: BRIGHT KPORTIKLAH
                    - generic [ref=e140]: • ****
                  - button "Remove" [ref=e141]
                - generic [ref=e142]:
                  - text: Payout Timing
                  - generic [ref=e143]:
                    - button "instant" [ref=e144]
                    - button "daily" [ref=e148]
                    - button "weekly" [ref=e152]
              - button "Save Settings" [ref=e156]
            - generic [ref=e160]:
              - generic [ref=e161]:
                - generic [ref=e162]:
                  - heading "Lightning Address" [level=2] [ref=e163]
                  - paragraph [ref=e164]: Accept payments from any wallet
                - generic [ref=e165]: Active
              - button "myshop@bitspenda.com" [ref=e166]
              - generic [ref=e174]:
                - button "Print Sticker" [ref=e175]
                - button "Disable" [ref=e180]
              - paragraph [ref=e181]: Share on receipts, business cards, or social media. Works with Phoenix, Zeus, Cash App, and more.
  - generic [aria-hidden] [ref=e182]: "0"
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test('debug fiat mode bank settings', async ({ page }) => {
  4  |   page.on('console', msg => {
  5  |     if (msg.text().includes('bank') || msg.text().includes('Bank') || msg.text().includes('settings')) {
  6  |       console.log('PAGE LOG:', msg.text());
  7  |     }
  8  |   });
  9  | 
  10 |   await page.goto('/');
  11 |   await page.waitForTimeout(2000);
  12 |   
  13 |   await page.getByRole('link', { name: 'Checkout Settings' }).click();
  14 |   await page.waitForTimeout(3000);
  15 |   
  16 |   // Click Convert to GHS (fiat mode)
  17 |   await page.getByText(/Convert to/).click();
  18 |   await page.waitForTimeout(1000);
  19 |   
  20 |   // Click Bank Account
> 21 |   await page.getByRole('button', { name: /Bank Account/i }).click();
     |                                                             ^ Error: locator.click: Test timeout of 30000ms exceeded.
  22 |   await page.waitForTimeout(2000);
  23 |   
  24 |   // Take screenshot
  25 |   await page.screenshot({ path: '/tmp/debug-fiat.png', fullPage: true });
  26 |   
  27 |   // Find the bank section and log its content
  28 |   const bankSection = page.locator('text=Bank Account Details').locator('..');
  29 |   console.log('Bank section found:', await bankSection.count() > 0);
  30 |   
  31 |   // Get the verification message text if visible
  32 |   const verifyMsg = page.locator('text=/Select a bank|Enter your account|Verify Bank/');
  33 |   if (await verifyMsg.count() > 0) {
  34 |     console.log('Verification message:', await verifyMsg.first().textContent());
  35 |   }
  36 | });
  37 | 
```