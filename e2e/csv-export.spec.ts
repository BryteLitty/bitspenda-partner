// CSV export on /payouts (Transactions) and /wallet, against the local mock API (fictional data).
import { readFile } from 'node:fs/promises';
import { test, expect, type Page, type Route } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

const INJECTED = '=HYPERLINK("http://attacker.example","Pay, now")';
// Formula guard (leading ') + RFC 4180 quoting (comma, doubled quotes).
const INJECTED_CELL = `"'=HYPERLINK(""http://attacker.example"",""Pay, now"")"`;

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

/** Rewrite one list response from the mock API: patch the first row and optionally the totals. */
async function patchList(page: Page, path: string, patch: (body: { data: Record<string, unknown>[]; total: number; pagination?: { total_items: number } }) => void) {
  await page.route((url) => url.pathname === path, async (route: Route) => {
    const response = await route.fetch();
    const body = await response.json();
    patch(body);
    await route.fulfill({ response, json: body });
  });
}

/** Minimal RFC 4180 parser for the assertions (handles quotes, commas and CR/LF inside quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function exportCsv(page: Page) {
  // The filename carries the local date; note it on both sides of the click so a run that
  // crosses midnight still matches.
  const datesBefore = localDate(new Date());
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  const dates = [...new Set([datesBefore, localDate(new Date())])];
  const path = await download.path();
  const buf = await readFile(path);
  const text = buf.toString('utf8');
  return { filename: download.suggestedFilename(), dates, bytes: buf, text, rows: parseCsv(text.replace(/^\u{FEFF}/u, '')) };
}

function expectFilename(file: { filename: string; dates: string[] }, name: string) {
  expect(file.dates.map((d) => `bitspenda-${name}-${d}.csv`)).toContain(file.filename);
}

const countBy = (rows: string[][], col: number) =>
  rows.reduce<Record<string, number>>((acc, r) => ((acc[r[col]] = (acc[r[col]] ?? 0) + 1), acc), {});

test('Transactions: exports the filtered rows with machine-readable, injection-guarded cells', async ({ page }) => {
  await patchList(page, '/tenant/wallet/invoices', (body) => { body.data[0].description = INJECTED; });
  // Pretend the server holds more payouts than the 100 loaded, so the truncation hint shows.
  await patchList(page, '/tenant/payouts', (body) => { if (body.pagination) body.pagination.total_items = 250; });
  await page.goto('/payouts');
  await expect(page.getByRole('button', { name: /^View payout / }).first()).toBeVisible();
  await expect(page.getByText(/Export covers the 64 loaded transactions/)).toBeVisible();
  // Screen readers hear the hint on the button itself.
  await expect(page.getByRole('button', { name: 'Export CSV' })).toHaveAccessibleDescription('Export covers the 64 loaded transactions');

  const all = await exportCsv(page);
  expectFilename(all, 'transactions');
  expect([...all.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM
  expect(all.text.endsWith('\r\n')).toBe(true);
  expect(all.text).toContain('\r\n');
  expect(all.text.replace(/"(?:[^"]|"")*"/g, '').match(/(?<!\r)\n/)).toBeNull(); // CRLF only outside quotes
  expect(all.rows[0]).toEqual([
    'id', 'type', 'status', 'reference', 'description', 'created_at', 'completed_at', 'amount_usd', 'fee_usd',
    'amount_sats', 'fee_sats', 'settlement_amount', 'settlement_currency', 'country',
  ]);
  expect(all.rows).toHaveLength(1 + 42 + 14 + 8); // header + every loaded row, not just the visible page of 20
  expect(countBy(all.rows.slice(1), 1)).toEqual({ payout: 42, deposit: 14, wallet_payment: 8 });

  // The status filter applies (plan AC1): only failed rows, all of them.
  const failedCount = all.rows.slice(1).filter((r) => r[2] === 'failed').length;
  expect(failedCount).toBeGreaterThan(0);
  await page.getByLabel('Filter by status').selectOption('failed');
  const failed = await exportCsv(page);
  expect(failed.rows).toHaveLength(1 + failedCount);
  expect(failed.rows.slice(1).every((r) => r[2] === 'failed')).toBe(true);
  expect(new Set(failed.rows.slice(1).map((r) => r[1])).size).toBeGreaterThan(1); // across types
  await page.getByLabel('Filter by status').selectOption('');

  // The hint follows the type filter: payouts are cut off, deposits are not.
  await page.getByLabel('Filter by type').selectOption('payout');
  await expect(page.getByText('Export covers the 42 loaded transactions')).toBeVisible();

  // Filters apply: deposits only.
  await page.getByLabel('Filter by type').selectOption('deposit');
  await expect(page.getByText(/Export covers the/)).toHaveCount(0);
  const deposits = await exportCsv(page);
  expect(deposits.rows).toHaveLength(1 + 14);
  expect(deposits.rows.slice(1).every((r) => r[1] === 'deposit')).toBe(true);
  expect(deposits.text).toContain(INJECTED_CELL);
  const injected = deposits.rows.find((r) => r[4].includes('HYPERLINK'));
  expect(injected?.[4]).toBe(`'${INJECTED}`);
  expect(injected?.[5]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  expect(injected?.[9]).toMatch(/^\d+$/);

  // Search applies too.
  await page.getByLabel('Filter by type').selectOption('');
  await page.getByLabel('Search by reference').fill('ORD-2040');
  const searched = await exportCsv(page);
  expect(searched.rows).toHaveLength(1 + 10); // ORD-20400 … ORD-20409
  for (const r of searched.rows.slice(1)) {
    expect(r[1]).toBe('payout');
    expect(r[7]).toMatch(/^\d+\.\d{2}$/); // plain decimal USD, no $ or grouping
    expect(r[12]).toMatch(/^(GHS|NGN|KES)$/);
  }
});

test('Wallet: exports the current tab’s loaded rows', async ({ page }) => {
  await patchList(page, '/tenant/wallet/invoices', (body) => { body.data[0].description = INJECTED; });
  await page.goto('/wallet');
  await page.getByRole('tab', { name: /^Deposits/ }).click(); // the wallet opens on All; export is per kind
  const exportButton = page.getByRole('button', { name: 'Export CSV' });
  await expect(exportButton).toBeEnabled();
  // 14 deposits on the server, 10 loaded on this page.
  await expect(page.getByText('Export covers the 10 rows on this page')).toBeVisible();

  await expect(exportButton).toHaveAccessibleDescription('Export covers the 10 rows on this page');

  const deposits = await exportCsv(page);
  expectFilename(deposits, 'deposits');
  expect(deposits.text.startsWith('\u{FEFF}')).toBe(true);
  expect(deposits.rows[0]).toEqual(['id', 'status', 'reference', 'description', 'created_at', 'expires_at', 'amount_sats', 'payment_hash']);
  expect(deposits.rows).toHaveLength(1 + 10);
  expect(deposits.text).toContain(INJECTED_CELL);

  await page.getByRole('tab', { name: /Payments/ }).click();
  await expect(page.getByRole('tab', { name: 'Payments (8)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'PAY-700' })).toBeVisible();
  await expect(page.getByText(/Export covers the/)).toHaveCount(0); // all 8 payments fit on one page
  const payments = await exportCsv(page);
  expectFilename(payments, 'payments');
  await expect(exportButton).toHaveAccessibleDescription('');
  expect(payments.rows[0]).toEqual(['id', 'status', 'reference', 'created_at', 'completed_at', 'amount_sats', 'fee_sats', 'payment_hash', 'error_message']);
  expect(payments.rows).toHaveLength(1 + 8);
  for (const r of payments.rows.slice(1)) {
    expect(r[1]).toMatch(/^(paid|failed|dispatching)$/); // raw status codes
    expect(r[5]).toMatch(/^\d+$/);
  }
});

test('Wallet: export is disabled while a page change is loading or has failed (never exports the previous page)', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === '/tenant/wallet/invoices' && url.searchParams.get('offset') === '10', async (route) => {
    await held;
    await route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Mock page 2 failure' } } });
  });
  await page.goto('/wallet');
  await page.getByRole('tab', { name: /^Deposits/ }).click(); // the wallet opens on All; export is per kind
  const exportButton = page.getByRole('button', { name: 'Export CSV' });
  await expect(exportButton).toBeEnabled();

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(exportButton).toBeDisabled(); // page 2 in flight, page 1 still in memory
  release();
  await expect(page.getByText('Mock page 2 failure')).toBeVisible();
  await expect(exportButton).toBeDisabled();
  await expect(page.getByText(/Export covers the/)).toHaveCount(0);
});

test('Wallet: after a successful page change, the export holds that page', async ({ page }) => {
  await page.goto('/wallet');
  await page.getByRole('tab', { name: /^Deposits/ }).click(); // the wallet opens on All; export is per kind
  const exportButton = page.getByRole('button', { name: 'Export CSV' });
  await expect(exportButton).toBeEnabled();
  const first = await exportCsv(page);
  expect(first.rows).toHaveLength(1 + 10);

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('Export covers the 4 rows on this page')).toBeVisible();
  await expect(exportButton).toBeEnabled();
  const second = await exportCsv(page);
  expect(second.rows).toHaveLength(1 + 4);
  const firstIds = new Set(first.rows.slice(1).map((r) => r[0]));
  expect(second.rows.slice(1).some((r) => firstIds.has(r[0]))).toBe(false);
  // Together the two pages are all 14 deposits.
  expect(new Set([...firstIds, ...second.rows.slice(1).map((r) => r[0])]).size).toBe(14);
});

test('Transactions: when a list fails to load, export is off and says why (no silently incomplete file)', async ({ page }) => {
  await page.route((url) => url.pathname === '/tenant/wallet/invoices', (route) =>
    route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Mock invoices failure' } } }),
  );
  await page.goto('/payouts');
  await expect(page.getByRole('button', { name: /^View payout / }).first()).toBeVisible();
  const exportButton = page.getByRole('button', { name: 'Export CSV' });
  const hint = "Export unavailable: deposits couldn't be loaded. Refresh to try again.";
  await expect(page.getByText(hint)).toBeVisible();
  await expect(exportButton).toBeDisabled();
  await expect(exportButton).toHaveAccessibleDescription(hint);

  // Types that did load can still be exported on their own.
  await page.getByLabel('Filter by type').selectOption('payout');
  await expect(page.getByText(/Export unavailable/)).toHaveCount(0);
  await expect(exportButton).toBeEnabled();
  const payouts = await exportCsv(page);
  expect(payouts.rows).toHaveLength(1 + 42);

  await page.getByLabel('Filter by type').selectOption('deposit');
  await expect(page.getByText(hint)).toBeVisible();
  await expect(exportButton).toBeDisabled();
});
