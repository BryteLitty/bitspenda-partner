# Plan: CSV export for Transactions and Wallet

- Status: done (2026-11-28); review findings (stale Wallet page export, per-type truncation hint, test gaps) fixed. Second review (2026-11-28): findings #2, #5, #6, the export part of #7, and #8 (dark grain) fixed; see "Review round 2".
- Request: "Export CSV" on the Transactions page (`src/features/payouts/PayoutsPage.tsx`) and on the Wallet page's Deposits and Payments tabs (`src/features/wallet/WalletPage.tsx`).
- Contract: none (single change set, all tasks owned by `main`)

## Context

- Transactions loads the latest `LOAD_LIMIT = 100` payouts, invoices and payments, merges them into `Tx` rows (display strings plus `original`), and filters client-side by type, status and reference search (`filtered`). It already computes `truncated`.
- Wallet loads one server page (`PAGE_SIZE = 10`) per tab via `useAsync`; `invoices.data.total` / `payments.data.total` give the full count.
- Types: `src/types/payout.ts` (`Payout`: string decimal amounts, `to_currency`, `settlement_amount`, `fees`, `usd_amount`), `src/types/wallet.ts` (`Invoice`, `Payment`: integer sats).
- Unit tests: `node --test "src/**/*.test.ts"` with type stripping, relative `.ts` imports, no `@/` aliases at runtime (type-only imports are fine).
- Design system: `Button variant="outline"`, tokens only (eslint `no-restricted-syntax`), `text-muted-foreground` for hints. `glass-css.test.ts` scans component sources (no blur/blend utilities, no `before:` on glass-sheen files, fixed list of eslint-disable comments).
- E2E: Playwright against `e2e/mock-api` (fictional fixtures: 42 payouts, 14 invoices, 8 payments).

## Approach

1. `src/lib/csv.ts` (pure): `guardFormula`, `escapeCell` (guard, then RFC 4180 quoting when the cell has `,` `"` CR or LF), `toCsv(rows, columns, { bom })` (UTF-8 BOM, CRLF line endings, trailing CRLF), column value builders `isoTimestamp`, `decimal`, `integer`, and `csvFilename(name, date)` → `bitspenda-<name>-YYYY-MM-DD.csv` (local date).
   - Formula guard: any **string** cell starting with `=`, `+`, `-`, `@`, TAB or CR gets a leading `'`. Numeric cells produced by `decimal`/`integer` are validated (`^-?\d+(\.\d+)?$`) and wrapped in a `CsvNumber`, which is emitted verbatim; they cannot carry a formula, and this keeps negative numbers numeric. Anything that fails validation becomes an empty cell.
2. `src/lib/transaction-csv.ts` (pure): column sets for unified transactions, deposits (invoices) and wallet payments, built from the API objects, not display strings.
   - Transactions: `id,type,status,reference,description,created_at,completed_at,amount_usd,fee_usd,amount_sats,fee_sats,settlement_amount,settlement_currency,country`.
   - Deposits: `id,status,reference,description,created_at,expires_at,amount_sats,payment_hash`.
   - Payments: `id,status,reference,created_at,completed_at,amount_sats,fee_sats,payment_hash,error_message`.
   - No USD estimate for sats rows: that would depend on the current rate, not the rate at the time.
3. `src/lib/download.ts`: `downloadText(filename, text)` — `Blob` (`text/csv;charset=utf-8`), object URL, temporary `<a download>`, click, remove, `URL.revokeObjectURL` on a short timeout.
4. UI: outline "Export CSV" button with `Download` icon in each table toolbar, disabled while loading or with no rows. Hint (`text-xs text-muted-foreground`) next to it when the export is a subset:
   - Transactions, when a type the current type filter includes is cut off: "Export covers the N loaded transactions".
   - Wallet, when the tab's total exceeds the loaded page: "Export covers the N rows on this page".
   - Wallet's button is disabled while the tab is loading, refreshing (page change in flight) or errored, so it never exports the previous page.

## Acceptance criteria

1. Transactions has an outline "Export CSV" button (Download icon) in the table toolbar; the file holds exactly the rows matching the current type/status/search filters (all pages, not just the visible 20). Proof: e2e `csv-export.spec.ts`.
2. Wallet has the button on the tab header; it exports the current tab's loaded rows (Deposits → invoices, Payments → payments). Proof: e2e.
3. Columns are machine-readable: ISO 8601 UTC timestamps, plain decimals, separate currency/unit columns, raw status codes, type, reference, id. Proof: `transaction-csv.test.ts`, e2e header check.
4. Formula guard (`= + - @ TAB CR`), RFC 4180 quoting (comma, quote, CR/LF), UTF-8 BOM, CRLF line endings. Proof: `csv.test.ts`; e2e checks BOM, CRLF and one injected value end to end.
5. Download via Blob + object URL, revoked afterwards; filename `bitspenda-transactions-YYYY-MM-DD.csv` (and `-deposits-`, `-payments-`). Proof: `csv.test.ts` (filename), e2e `suggestedFilename`, code review for revoke.
6. Truncation hint is shown next to the button when the export is a subset of the server's data. Proof: e2e (Wallet deposits: 14 total, 10 loaded).
7. Design system respected: Button variants and tokens only, no new deps; `npm run lint`, contrast, glass and perf tests pass. Proof: verify run; `git diff --stat package.json package-lock.json` empty.
8. `npx --no-install tsc -b`, `npm run lint`, `npm test`, `npm run build` pass.

## Tasks

```ae-tasks
{
  "contract": null,
  "tasks": [
    { "id": "t1", "title": "Pure CSV library with unit tests", "owner": "main", "files": ["src/lib/csv.ts", "src/lib/csv.test.ts"], "dependsOn": [] },
    { "id": "t2", "title": "Transaction/deposit/payment column sets with unit tests", "owner": "main", "files": ["src/lib/transaction-csv.ts", "src/lib/transaction-csv.test.ts"], "dependsOn": ["t1"] },
    { "id": "t3", "title": "Blob download helper", "owner": "main", "files": ["src/lib/download.ts"], "dependsOn": [] },
    { "id": "t4", "title": "Export button + hint on Transactions and Wallet", "owner": "main", "files": ["src/features/payouts/PayoutsPage.tsx", "src/features/wallet/WalletPage.tsx"], "dependsOn": ["t2", "t3"] },
    { "id": "t5", "title": "Playwright export test against the mock API", "owner": "main", "files": ["e2e/csv-export.spec.ts"], "dependsOn": ["t4"] },
    { "id": "t6", "title": "Full verify: tsc -b, lint, npm test, build", "owner": "main", "files": [], "dependsOn": ["t5"] }
  ]
}
```

## Review round 2

- **#2: failed lists.** `loadTransactions` records `failed.deposit` / `failed.wallet_payment` when `listInvoices` / `listPayments` fails. If the current type filter includes a failed type, Export is disabled and the hint reads "Export unavailable: deposits couldn't be loaded. Refresh to try again." Filtering to a type that did load re-enables Export. Proof: e2e "when a list fails to load" (500 on `/tenant/wallet/invoices`).
- **#5: formula guard.** The guard regex is now `/^[\s ﻿]*[=+\-@\t\r＝＋－＠]/`: it looks past leading whitespace (space, NBSP, BOM, LF, CR) and treats full-width `＝ ＋ － ＠` as formula starts. `' =1'` is now guarded; the earlier test that pinned the opposite was replaced. `CsvNumber`'s constructor throws `RangeError` on anything but a plain decimal, and `escapeCell` re-checks the text (it drops forged or mutated instances). Proof: `csv.test.ts`.
- **#6: accessibility.** Each hint has an `id`, and the button carries `aria-describedby` only while the hint is shown. Proof: e2e `toHaveAccessibleDescription` on both pages.
- **#7: tests.** Status-filter export (AC1), per-type row counts in the full export (42 / 14 / 8), Wallet export after a successful page change (page 2 = 4 rows, disjoint from page 1, 14 together), and a filename check that tolerates a run crossing midnight (it accepts the local date from before or after the click).
- **#8: dark grain.** `.dark .liquid-backdrop .grain { display: none }` (was `opacity: 0`). Proof: `glass-css.test.ts` and the e2e "backdrop grain" checks (`display` is `none` in dark, `block` in light).

## Out of scope / follow-up

- **Full history needs a server-side export endpoint in highteum-engine.** This version exports only what the page has loaded (Transactions: latest 100 per type; Wallet: the current page of 10). A streaming `GET /tenant/exports/transactions.csv?from&to&type&status` (same columns, same guard) in highteum-engine would let the button export everything; the client would then switch to that URL when the list is truncated.
- No USD estimate for sats rows (see Approach 2).

## Risks

- Excel locale: in locales that use `;` as list separator, Excel may not split on commas when double-clicking the file. RFC 4180 comma is the requirement; import via Data → From Text works everywhere.
- The formula guard changes text that legitimately starts with `-`/`+` (e.g. a reference `-ABC`) by prefixing `'`. Accepted trade-off per OWASP guidance.
