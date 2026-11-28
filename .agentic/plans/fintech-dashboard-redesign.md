# Plan: Professional fintech dashboard + audit fixes

- Status: implemented, awaiting review/commit (2026-11-28). Brand: BitSpenda gradient #F7931A→#974F23 with white text (owner decision, overrides the earlier darker-orange choice); dark theme is true black. Deps upgraded (npm audit: 0). Built on top of the uncommitted notifications work.
- Request: Make highteum-tenant look and work like a professional fintech dashboard, and fix every issue found by `/ae:review` and `/ae:security-review`.
- Contract: none (all tasks owned by `main`; one change set, shared files)

## Goal

Partner admins get a consistent, accessible dashboard: one design system (light + dark, WCAG AA), correctly formatted money/sats/percent/dates, accessible tables and charts, explicit loading/empty/error states, and a responsive layout. Verify (`lint`, `typecheck`, `test`, `build`) passes on a clean checkout without a real backend, and every audit finding is either fixed or listed under "Reported, not fixed" with the reason.

## Context

- Stack: React 19, Vite 8, Tailwind v4 (`@theme inline` in `src/index.css`), Radix, recharts, zustand, Playwright. Node 24.13 (native TS type stripping).
- Today: ~640 raw palette classes + 62 hardcoded `#F7931A`; white on `#F7931A` (~2.3:1, fails AA); no dark mode; 11 files with private `format*` helpers; no error boundary; whole-page spinner as the only loading state.
- Verify today: typecheck passes but `tsc --noEmit` at root checks nothing (project references); lint fails (no `eslint.config.js`); `npm test` needs a real backend + login and reuses any dev server on :5174; `playwright-report/` and `test-results/` are committed and get rewritten by every run.
- Your uncommitted work (notifications/messaging: `src/App.tsx`, `src/components/shared/Layout.tsx`, `src/api/messaging.ts`, `src/types/messaging.ts`, `src/components/shared/PlatformBanner.tsx`, `src/features/notifications/*`) is in the files this plan touches.
- No API contract changes. Backend checked for finding R8 (`internal/server/handler/tenant_checkout_dashboard.go`): fields sent as `null`/omitted are ignored, so "remove" must send explicit empty strings.

## Approach

Design direction from `ae:architect` (full text in the session notes):

- **Tokens** in `src/index.css`, light + `.dark`, all hex, mapped through `@theme inline`: background/card/foreground/muted/border, `primary #F7931A` with **near-black text `#1C1917`** (7.5:1), `brand-text #B45309` for orange text on light, semantic `positive/negative/warning/info/neutral` (solid + subtle bg/fg pairs, all ≥4.5:1), a 5-colour chart palette (≥3:1), `tabular-nums` for figures, card/overlay elevation. Theme = system default + toggle persisted in localStorage, with a no-flash inline script in `index.html`.
- **Shared primitives**: `src/lib/format.ts` (Intl, en-US pinned: `$1,268.48`, `$0.00`, `120,000 sats`, `120K sats`, `12.5%`, `Nov 28, 2026, 3:04 PM`, enum humanising), `src/lib/time-buckets.ts` (calendar-day buckets), `src/lib/status.ts` (status → tone + label, unknown → neutral), and UI: `StatCard`, `StatusBadge`, `Table` (caption, `scope`, right-aligned tabular amounts, keyboard-reachable row links), `PageHeader`, `EmptyState`, `ErrorState` (retry), `Skeleton`, `ErrorBoundary`, `ChartCard` (formatted axes, `role="img"` summary, "view as table").
- **Migration**: tooling first, then tokens, primitives, Layout, Dashboard, money pages, the rest, then an ESLint guard against raw palette classes and `#F7931A`.
- Rejected: darker orange buttons with white text. That keeps white text but moves away from the Bitcoin brand colour; dark text on the brand orange is the standard fix.

## Acceptance criteria

1. `npm run lint`, `npx --no-install tsc -b`, `npm test` (unit + e2e against the in-repo mock API) and `npm run build` all pass on a clean checkout with no `.env.local` and no backend; e2e never reuses a server pointed at a real API.
2. Every text/background token pair is ≥4.5:1 (≥3:1 for chart marks and input borders) in light and dark. A unit test checks the ratios from the token values.
3. All money, sats, percent and date output goes through `src/lib/format.ts` (unit-tested). Zero shows `$0.00`; a missing BTC rate shows "Rate unavailable", not `$0.00`.
4. Dashboard: one KPI row of `StatCard`s with no orphan tile at 390px; charts bucket by local calendar day with formatted axes and an accessible summary; the recent-transactions table and "View all" go to a real route.
5. Every data page has skeleton loading, an empty state and an error state with retry. A page that throws shows an error panel inside the Layout, not a blank app.
6. Header shows the admin identity on a first load of any page, not only after visiting the dashboard.
7. Dark mode works on every routed page. No raw palette classes or `#F7931A` remain (ESLint rule set to error).
8. Every finding under "Fixed" below has a fix, and the ones marked (test) have a test.
9. Must not change: routes and URLs, API calls and payloads (except R8's explicit empty strings), auth flow, your notifications feature.

## Audit findings: disposition

Fixed in this plan (R = `/ae:review`, S = `/ae:security-review`):

- R1 parallel 401s → single shared refresh; logout only on a 400/401 refresh response; store kept in sync (test)
- R4 payout polling resumes after the Send sheet is reopened (test) · R5 receipt survives `onSuccess` reload (test)
- R6 wallet payment reference created once per modal · R7 KE/UG MoMo destination derived from country (test) · R8 "remove bank/MoMo" sends explicit empty values and reloads
- R9/R10 auto-verify: no retry loop; ignore stale lookups · R11 logout uses the current refresh token and catches errors · R12/S6 payout draft cleared on every logout path
- R13/S5 unknown banner/notification types fall back to `custom` + error boundaries (test) · R14 expiry asks the server before showing expired · R15 bank list error + retry · R16 wallet success shown only for `paid`
- R17 "View All" → `/payouts` · R18 `requires_mfa_setup` / unknown login response shows a message · R19 profile loaded in Layout (test)
- R21 Payments search/clear race · R22 upload doesn't wipe unsaved form fields · R23 dialogs → Radix (`role`, focus trap, Esc), keyboard-reachable rows and upload area · R24 aria-labels · R25 label/`htmlFor` · R26 no button inside link
- R27 money formatting (zero, NaN, missing rate, `1000.0K`, `1e3` amount input) · R28 stray `0` · R29 calendar-day dates and date-only parsing · R30 quote timer reset · R31 swallowed errors, stale pages, clipboard failures, unread badge
- S1 TOTP QR rendered locally with `qrcode.react` (already a dependency) · S4 CSP tightened (no `script-src 'unsafe-inline'`; `img-src 'self' data:`; `base-uri`, `form-action`, `object-src`) · S7 production build fails if `VITE_API_URL` is missing
- Tooling: ESLint flat config, `tsc -b`, unit tests, mock API, quarantined debug specs; `playwright-report/`, `test-results/` and `.playwright/` (saved login tokens) untracked and gitignored

Reported, not fixed (they need the backend or a decision):

- R3 step-up check before destructive checkout actions accepts any password. Needs a server-side step-up endpoint; the frontend can't verify a password. Behaviour left as is and flagged: tightening it on the frontend alone would lock users out of these actions.
- S3 tokens in localStorage. Needs the backend to issue an HttpOnly refresh cookie.
- R20 Transactions page loads only 100 items per type. True server-side paging needs combined-feed support in the API. Counts will use the API totals now.
- S2 vulnerable dependencies (21 advisories). Needs `npm audit fix` / upgrades, which means package installs: **your call**.
- R32 dead code (unrouted `KYCPage`, `ProfilePage`, `send/steps/*`, unused hooks/store). Removing it is out of scope; listed for a follow-up.

## Tasks

```ae-tasks
{
  "contract": null,
  "tasks": [
    { "id": "t1", "title": "Deterministic verify: eslint config, tsc -b, unit test runner, in-repo mock API, playwright config, quarantine debug specs, untrack test artifacts", "owner": "main", "files": ["eslint.config.js", "package.json", "tsconfig.app.json", "playwright.config.ts", ".gitignore", ".agentic/config.json", "e2e/mock-api/server.mjs", "e2e/mock-api/fixtures.mjs", "e2e/auth.setup.ts", "e2e/kyb.spec.ts", "e2e/checkout-settings.spec.ts", "e2e/bank-verification.spec.ts", "e2e/_quarantine/"], "dependsOn": [] },
    { "id": "t2", "title": "Design tokens light+dark, contrast test, theme hook + toggle, no-flash script", "owner": "main", "files": ["src/index.css", "src/lib/theme.ts", "src/lib/contrast.test.ts", "index.html", "src/components/ui/button.tsx"], "dependsOn": ["t1"] },
    { "id": "t3", "title": "Formatters, time buckets, status map with unit tests", "owner": "main", "files": ["src/lib/format.ts", "src/lib/format.test.ts", "src/lib/time-buckets.ts", "src/lib/time-buckets.test.ts", "src/lib/status.ts", "src/lib/status.test.ts"], "dependsOn": ["t1"] },
    { "id": "t4", "title": "UI primitives: StatCard, StatusBadge, Table, PageHeader, EmptyState, ErrorState, Skeleton, ErrorBoundary, ChartCard", "owner": "main", "files": ["src/components/ui/stat-card.tsx", "src/components/ui/status-badge.tsx", "src/components/ui/table.tsx", "src/components/ui/skeleton.tsx", "src/components/shared/PageHeader.tsx", "src/components/shared/EmptyState.tsx", "src/components/shared/ErrorState.tsx", "src/components/shared/ErrorBoundary.tsx", "src/components/charts/ChartCard.tsx"], "dependsOn": ["t2", "t3"] },
    { "id": "t5", "title": "Auth/session core: single-flight refresh, store sync, logout cleanup, profile in Layout, login MFA-setup branch, API URL guard", "owner": "main", "files": ["src/api/client.ts", "src/stores/authStore.ts", "src/features/auth/LoginPage.tsx", "src/features/send/hooks/usePayoutDraft.ts", "vite.config.ts", "e2e/auth-refresh.spec.ts"], "dependsOn": ["t1"] },
    { "id": "t6", "title": "Layout + App: tokens, full-page scroll with sticky header, theme toggle, error boundaries, aria-labels, nav for KYB/Notifications, banner/notification fallbacks", "owner": "main", "files": ["src/components/shared/Layout.tsx", "src/App.tsx", "src/components/shared/PlatformBanner.tsx", "src/features/notifications/NotificationCenter.tsx", "src/features/notifications/NotificationsPage.tsx", "src/types/messaging.ts"], "dependsOn": ["t4", "t5"] },
    { "id": "t7", "title": "Dashboard redesign + Send sheet fixes (polling, receipt, expiry, quote timer, bank list errors, amount input)", "owner": "main", "files": ["src/features/dashboard/DashboardPage.tsx", "src/features/dashboard/CreatePayoutSheet.tsx", "src/features/dashboard/PayoutDetailModal.tsx", "src/features/send/utils.ts", "e2e/dashboard.spec.ts", "e2e/send-flow.spec.ts"], "dependsOn": ["t6"] },
    { "id": "t8", "title": "Money pages: Transactions, Wallet, Payments, Payment Links (tables, states, fixes R6 R16 R21 R28)", "owner": "main", "files": ["src/features/payouts/PayoutsPage.tsx", "src/features/wallet/WalletPage.tsx", "src/features/checkout/CheckoutSessionsPage.tsx", "src/features/checkout/PaymentLinksPage.tsx", "e2e/money-pages.spec.ts"], "dependsOn": ["t6"] },
    { "id": "t9", "title": "Checkout settings fixes R7 R8 R9 R10 + restyle", "owner": "main", "files": ["src/features/checkout/CheckoutSettingsPage.tsx", "e2e/checkout-settings.spec.ts"], "dependsOn": ["t6"] },
    { "id": "t10", "title": "Remaining pages restyle + a11y + fixes: security (S1 QR), API keys, webhooks, sessions, audit, account tabs, KYB, auth pages, shared ui", "owner": "main", "files": ["src/features/security/SecurityPage.tsx", "src/features/api-keys/APIKeysPage.tsx", "src/features/settings/WebhookSettingsPage.tsx", "src/features/sessions/SessionsPage.tsx", "src/features/audit/AuditLogsPage.tsx", "src/features/account/AccountPage.tsx", "src/features/account/tabs/ProfileTab.tsx", "src/features/account/tabs/BusinessTab.tsx", "src/features/account/tabs/ContactPersonTab.tsx", "src/features/kyb/KYBPage.tsx", "src/features/auth/ForgotPasswordPage.tsx", "src/features/auth/ResetPasswordPage.tsx", "src/features/auth/AcceptInvitePage.tsx", "src/components/ui/card.tsx", "src/components/ui/input.tsx", "src/components/ui/tabs.tsx", "src/components/ui/sheet.tsx", "src/components/ui/alert-dialog.tsx"], "dependsOn": ["t6"] },
    { "id": "t11", "title": "CSP tightening + ESLint guard against raw palette/hex (error)", "owner": "main", "files": ["vercel.json", "eslint.config.js"], "dependsOn": ["t7", "t8", "t9", "t10"] },
    { "id": "t12", "title": "Verify, /ae:review, after screenshots light+dark desktop+mobile", "owner": "main", "files": [], "dependsOn": ["t11"] }
  ]
}
```

## Verification

- Project verify: `node ~/Desktop/code/agentic-engineering/scripts/verify.mjs .` (typecheck `tsc -b`, lint, test = unit + e2e on the mock, build)
- Unit (`node --test`): formatters, time buckets, status map, token contrast.
- E2E on the mock API: dashboard (identity, KPIs formatted, View all, forced-500 error state, dark toggle persists), auth refresh single-flight, send flow (receipt, reopen polling), money pages (tables, empty, error), checkout settings (KE MoMo save payload, remove payload), unknown banner type.
- Visual: before/after screenshots of 7 pages × desktop/mobile × light/dark against the mock (fictional data only).

## Risks and open questions

- Visual churn across ~640 class usages: migrate page by page, compare screenshots after each.
- The mock can drift from the real API: fixtures are typed against `src/types/*` and checked by `tsc -b`.
- Removing the inner scroll container may affect sheets/sticky elements: checked on every page in the screenshot pass.
- **Open (yours):** dark text on orange buttons · dependency upgrades (installs) · quarantine vs delete the 9 debug/screenshot specs · how to handle your uncommitted notifications work (see below).

## Outcome (2026-11-28)

- Verify: typecheck (`tsc -b`), lint (0 errors), `npm test` (77 unit + 23 e2e on the mock API), build: all pass.
- Added beyond the plan, at the owner's request: Checkout Settings redesigned as a two-step flow with a summary bar and unsaved-change tracking; inline account-verification feedback; theme-aware toasts with titles and descriptions.
- Also fixed: no `<Toaster>` was mounted, so every toast in the app was invisible; Checkout Settings load race (StrictMode/double load overwrote user choices).
- Deviations: `react-hooks/set-state-in-effect` stays a warning (19 older pages still fetch in effects; new pages use `useAsync`). `connect-src` in the CSP still allows any https host because the production API origin wasn't available to pin. Brand primary text contrast is 3.6:1 at the gradient midpoint (owner decision), checked as ≥3:1 in the contrast test.
