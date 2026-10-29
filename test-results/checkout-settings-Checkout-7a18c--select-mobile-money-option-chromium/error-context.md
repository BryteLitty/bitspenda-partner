# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: checkout-settings.spec.ts >> Checkout Settings - Mobile Money >> can select mobile money option
- Location: e2e/checkout-settings.spec.ts:152:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Settlement Method')
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('Settlement Method') with timeout 15000ms
  - waiting for getByText('Settlement Method')

```

```yaml
- complementary:
  - img "BitSpenda"
  - text: BitSpenda Partner
  - navigation:
    - link "Dashboard":
      - /url: /dashboard
    - link "Wallet":
      - /url: /wallet
    - link "Payments":
      - /url: /checkout/sessions
    - link "Payment Links":
      - /url: /checkout/links
    - link "Checkout Settings":
      - /url: /checkout/settings
    - link "Transactions":
      - /url: /payouts
    - link "API Keys":
      - /url: /api-keys
    - link "Webhooks":
      - /url: /settings/webhook
    - link "Account":
      - /url: /account
    - link "Security":
      - /url: /security
    - link "Sessions":
      - /url: /sessions
    - link "Audit Logs":
      - /url: /audit-logs
  - text: Highteum Inc Test User
  - button "Sign Out"
  - button "Collapse"
- banner: Highteum Inc test@playwright.dev
- main:
  - heading "Checkout Settings" [level=1]
  - paragraph: Configure how you receive payments
  - text: 🇬🇭 Ghana Active
  - heading "Settlement Mode" [level=2]
  - paragraph: How you receive payments
  - text: GHS
  - button "Keep as Bitcoin 0% fees"
  - button "Convert to GHS 1.5% fee"
  - button "Bank"
  - button "Mobile Money"
  - text: BRIGHT KPORTIKLAH • ****
  - button "Remove"
  - text: Payout Timing
  - button "instant"
  - button "daily"
  - button "weekly"
  - button "Save Settings"
  - heading "Lightning Address" [level=2]
  - paragraph: Accept payments from any wallet
  - text: Active
  - button "myshop@bitspenda.com"
  - button "Print Sticker"
  - button "Disable"
  - paragraph: Share on receipts, business cards, or social media. Works with Phoenix, Zeus, Cash App, and more.
```

# Test source

```ts
  49  |     // Check for bank account option
  50  |     await expect(page.getByRole('button', { name: /Bank Account/i })).toBeVisible();
  51  | 
  52  |     // Check for mobile money option
  53  |     await expect(page.getByRole('button', { name: /Mobile Money/i })).toBeVisible();
  54  |   });
  55  | 
  56  |   test('can select bank and enter account details', async ({ page }) => {
  57  |     // Select fiat settlement
  58  |     await page.getByText(/Convert to/).click();
  59  | 
  60  |     // Select bank account option
  61  |     await page.getByRole('button', { name: /Bank Account/i }).click();
  62  | 
  63  |     // Check bank details form appears
  64  |     await expect(page.getByText('Bank Account Details')).toBeVisible();
  65  |     // Account number input should be visible (uses placeholder)
  66  |     await expect(page.getByPlaceholder(/\d{10,}/)).toBeVisible();
  67  |   });
  68  | 
  69  |   test('bank selector can be opened and shows available banks', async ({ page }) => {
  70  |     // Select fiat settlement
  71  |     await page.getByText(/Convert to/).click();
  72  | 
  73  |     // Select bank account option
  74  |     await page.getByRole('button', { name: /Bank Account/i }).click();
  75  | 
  76  |     // Wait for bank details form
  77  |     await expect(page.getByText('Bank Account Details')).toBeVisible();
  78  | 
  79  |     // Wait a moment for the form to stabilize
  80  |     await page.waitForTimeout(500);
  81  | 
  82  |     // Find and click the bank selector dropdown
  83  |     // It shows a bank name like "ZENITH BANK GHANA LTD" or "Select a bank..."
  84  |     // The dropdown is inside the Bank Account Details section, NOT the "Bank Account" button
  85  |     const bankDropdown = page.locator('.relative button').filter({ hasText: /(Select a bank|ZENITH|GHANA|BANK)/i }).first();
  86  |     await expect(bankDropdown).toBeVisible();
  87  |     await bankDropdown.click();
  88  | 
  89  |     // Verify the dropdown opens and shows search box
  90  |     await expect(page.getByPlaceholder('Search banks...')).toBeVisible({ timeout: 3000 });
  91  | 
  92  |     // Verify banks are available in the list
  93  |     await expect(page.getByText(/banks available/)).toBeVisible();
  94  |   });
  95  | 
  96  |   test('Ghana bank account shows verification UI', async ({ page }) => {
  97  |     // Select fiat settlement
  98  |     await page.getByText(/Convert to/).click();
  99  | 
  100 |     // Select bank account
  101 |     await page.getByRole('button', { name: /Bank Account/i }).click();
  102 | 
  103 |     // Wait for the bank selector to be visible
  104 |     await expect(page.getByText('Bank Account Details')).toBeVisible();
  105 | 
  106 |     // Check that bank selector and account number input are visible
  107 |     await expect(page.getByText('Bank', { exact: true })).toBeVisible();
  108 |     await expect(page.getByPlaceholder(/\d{10,}/)).toBeVisible();
  109 | 
  110 |     // Check that "Save Settlement Settings" button exists
  111 |     const saveButton = page.getByRole('button', { name: /Save Settlement Settings/i });
  112 |     await expect(saveButton).toBeVisible();
  113 |   });
  114 | 
  115 |   test('shows settlement timing options', async ({ page }) => {
  116 |     // Select fiat settlement to see timing options
  117 |     await page.getByText(/Convert to/).click();
  118 | 
  119 |     // Check timing options
  120 |     await expect(page.getByText('Settlement Timing')).toBeVisible();
  121 |     await expect(page.getByText('Instant')).toBeVisible();
  122 |     await expect(page.getByText('Daily')).toBeVisible();
  123 |     await expect(page.getByText('Weekly')).toBeVisible();
  124 |   });
  125 | 
  126 |   test('Lightning Address section is visible', async ({ page }) => {
  127 |     // Check Lightning Address section header
  128 |     await expect(page.getByRole('heading', { name: 'Lightning Address' })).toBeVisible();
  129 |   });
  130 | });
  131 | 
  132 | test.describe('Checkout Settings - Mobile Money', () => {
  133 |   test.beforeEach(async ({ page }) => {
  134 |     // Navigate to dashboard first (using stored auth state)
  135 |     await page.goto('/');
  136 | 
  137 |     const isLoginPage = await page.getByText('Welcome back').isVisible({ timeout: 2000 }).catch(() => false);
  138 |     if (isLoginPage) {
  139 |       test.skip(true, 'Not logged in');
  140 |     }
  141 | 
  142 |     // Wait for dashboard to load, then navigate via sidebar
  143 |     await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 10000 });
  144 | 
  145 |     // Click on "Checkout Settings" in the sidebar
  146 |     await page.getByRole('link', { name: 'Checkout Settings' }).click();
  147 | 
  148 |     // Wait for the page to fully load
> 149 |     await expect(page.getByText('Settlement Method')).toBeVisible({ timeout: 15000 });
      |                                                       ^ Error: expect(locator).toBeVisible() failed
  150 |   });
  151 | 
  152 |   test('can select mobile money option', async ({ page }) => {
  153 |     // Select fiat settlement
  154 |     await page.getByText(/Convert to/).click();
  155 | 
  156 |     // Select mobile money
  157 |     await page.getByText('Mobile Money').click();
  158 | 
  159 |     // Check mobile money form appears
  160 |     await expect(page.getByText('Mobile Money Details')).toBeVisible();
  161 |   });
  162 | 
  163 |   test('shows MoMo provider dropdown', async ({ page }) => {
  164 |     // Select fiat settlement
  165 |     await page.getByText(/Convert to/).click();
  166 | 
  167 |     // Select mobile money
  168 |     await page.getByText('Mobile Money').click();
  169 | 
  170 |     // Check provider selector is visible
  171 |     await expect(page.getByText('Provider', { exact: true })).toBeVisible();
  172 |   });
  173 | });
  174 | 
```