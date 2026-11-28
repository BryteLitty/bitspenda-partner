# Plan: Liquid-glass transparency pass and translucent tables

- Status: done (2026-11-28), approved by owner; review fixes applied 2026-11-28 (see "Revision: review fixes" and "Revision: second review fixes")
- Request: Make the glass lighter and more fluid (slow CSS-only liquid highlight, hairline rim), make tables and in-card controls translucent, and fix the CoinIcon lint error, without weakening the WCAG AA contrast tests.
- Contract: none (single change set, all tasks owned by `main`)

## Goal

Partner admins see glass that feels like Apple's liquid glass: thinner tint, a slow-moving highlight, a crisp 0.5px rim. Tables and the controls inside glass cards let the glass show through instead of sitting on solid white or black blocks. Every text surface still meets WCAG AA in both themes, and `npm run lint` passes again.

## Context

- Glass system: `src/index.css`
  - `.glass` (cards, StatCard, ActionTile) and `.glass-strong` (sidebar and header in `src/components/shared/Layout.tsx`, dialog, modal, popover, sheet, auth card) take their tints from `--glass-bg` and `--glass-bg-strong` in `:root` and `.dark`.
  - `.glass-sheen::before` is a static diagonal gradient. `.liquid-backdrop` draws the grey blobs on `--backdrop-base` (white in light mode, black in dark mode).
  - A global `prefers-reduced-motion` rule shortens every animation to 0.01ms with one iteration.
- Contrast tests: `src/lib/contrast.test.ts`, using `readTokens`/`contrastRatio` from `src/lib/contrast.ts`. The glass section blends **only `--glass-bg`** over each blob and the base, then checks foreground, muted-foreground and brand-text at 4.5:1. `blend()` only parses `rgb(R G B / A)`, so every new tint must use that syntax. Nothing tests `--glass-bg-strong`, table or control tints, or input borders on glass.
- Solid surfaces today:
  - `table.tsx`: `THead` uses `bg-foreground/[0.03]`, which is already translucent. `Tr` hover and focus use `bg-muted/50`. `TableSkeletonRows` uses `bg-muted`.
  - `button-variants.ts`: `outline` is `bg-card` with `hover:bg-accent`. `ghost` and `secondary` hovers are also solid. The outline buttons inside `Pagination` and `AuditLogsPage` inherit this.
  - `index.css` base layer: `select` and `input[type=checkbox]` use `var(--card)`.
  - Page selects use `bg-card`: `PayoutsPage.tsx:167,178` and `CheckoutSessionsPage.tsx:132`.
  - Segmented controls use `bg-muted` with an active `bg-card`: `WalletPage.tsx:192,200` and `CheckoutSettingsPage.tsx:860,869`.
  - Row icon chips use `bg-muted`: `DashboardPage.tsx:328` and `PayoutsPage.tsx:225`.
  - `input.tsx` is `bg-transparent`, which is fine. `tabs.tsx` is an underline style with no fill, so it needs no change.
- Lint: the one error is `CoinIcon.tsx:7:34`, the `#F7931A` in the BTC `color`. It matches the brand-hex rule in `eslint.config.js:46`. The USDT and USDC hexes are not restricted. The 28 warnings come from older code and are out of scope.
- Conventions: colours come only from tokens in `index.css`, exposed through `@theme inline` as `--color-*` utilities. No raw palette classes and no brand hex.
- Constraints: no new dependencies, same components and structure, no commit or push, no `.env*` reads, local hosts only.

## Approach

1. **Lighter tints.** Candidate values, to be tuned until the extended tests pass:
   - Light: `--glass-bg` 0.14→0.08, `--glass-bg-strong` 0.28→0.22.
   - Dark: `--glass-bg` 0.025→0.015, `--glass-bg-strong` 0.05→0.04.
   - Overlays (dialog, popover, sheet) sit over page content, not only over the blobs. The tests can't model that, so `.glass-strong` keeps blur ≥ 20px and only a modest tint reduction. Dialogs already add a `bg-black/50` scrim.
2. **Liquid highlight, CSS only.**
   - Add a `.glass-sheen::after` layer with `border-radius: inherit` and `pointer-events: none`. Its soft radial and linear "caustic" gradient sits at about 250% background size, and `@keyframes glass-flow` moves `background-position` over 18–24s, ease-in-out, alternating.
   - Its peak white alpha comes from a new `--glass-shine` token (`rgb(255 255 255 / a)`), so the contrast tests can include it.
   - Under `prefers-reduced-motion: reduce`, set `animation: none` explicitly so the highlight is static.
   - The keyframes animate only `background-position` on one pseudo-element per surface. No layout, no JS, and no extra `backdrop-filter`.
   - Keep the `0.5px` border, and sharpen the rim by raising the inset top highlight.
   - Rejected: an oversized pseudo-element moved with `transform`, which would be cheaper to composite. It needs `overflow: hidden` on every card, and that would clip the in-card absolute dropdowns (`CheckoutSettingsPage.tsx:221`, `BankSelector.tsx:56`, `CreatePayoutSheet` lists) and focus outlines.
3. **Translucent table and control tokens.** Add these in both themes, mapped in `@theme inline` as `--color-glass-*`:
   - `--glass-head`: table header tint.
   - `--glass-hover`: row hover/focus and ghost/outline hover.
   - `--glass-control`: input, select, outline button, checkbox and segmented-track fill.
   - `--glass-control-active`: selected segment.
   - `--glass-divider`: row dividers and the pagination top border.

   Then replace the solid classes listed in Context with these utilities. Native `<select>` option lists can't be translucent and would turn unreadable (light text on the OS default white), so add `select option { background-color: var(--popover); color: var(--popover-foreground); }`.
4. **Contrast tests extended, not weakened.** For each theme and each backdrop colour, build the stack *backdrop → (`--glass-bg` | `--glass-bg-strong`) → (none | head | hover | control | control-active) → `--glass-shine` at peak*. Assert foreground, muted-foreground and brand-text ≥ 4.5:1, and `--input` (the control border) ≥ 3:1 on the control stacks. By my rough estimate, the current `--input` values (light `#8A94A6`, dark `#6B6B6B`) give about 2:1 over the grey blobs. That is an existing gap the new test will expose. Tune them, for example light toward `#6B7385` and dark toward `#8A8A8A`, keeping the existing `input on card ≥ 3:1` pair green.
5. **CoinIcon lint.** Put a single `// eslint-disable-next-line no-restricted-syntax -- official Bitcoin logo orange; coin logos keep their exact brand colours` above the `btc` entry only. Leave the rule and the config unchanged.

## Acceptance criteria

1. `npm run lint` exits 0. The only new disable comment in `src/` is the one above the `btc` line in `CoinIcon.tsx`, and it names `no-restricted-syntax` with a reason. `eslint.config.js` is unchanged.
2. In `src/index.css`, light `--glass-bg` alpha is < 0.14 and dark `--glass-bg` alpha is < 0.025. `.glass, .glass-strong` still declare `border: 0.5px solid var(--glass-border)`.
3. `.glass-sheen::after` declares an animation of ≥ 15s with `pointer-events: none`. Its colour comes from `--glass-shine`, and its keyframes change only `background-position`. A unit test that parses `index.css` checks all of this.
4. Under `prefers-reduced-motion: reduce`, the `.glass-sheen::after` animation is `none`. Unit test on the CSS, plus a Playwright check with `page.emulateMedia({ reducedMotion: 'reduce' })` that `getComputedStyle(card, '::after').animationName === 'none'` on `/dashboard`.
5. `contrast.test.ts` keeps every existing pair and the existing glass tests. It adds tests for every stack in Approach 4, in both themes and over all five backdrop colours, at 4.5:1 for text and 3:1 for the input border. All pass.
6. On `/dashboard`, `/payouts`, `/wallet`, `/checkout/sessions` and `/checkout/payment-links` (light and dark), Playwright reads computed styles and finds:
   - `thead` background alpha below 0.2.
   - A hovered or focused interactive `tr` with background alpha below 0.2.
   - The pagination "Next page" button (outline variant) with background alpha below 0.5.
   - Filter `select`s (Payouts, Checkout sessions) with background alpha below 0.5.

   None of these may be opaque `--card` or `--muted`.
7. Segmented controls (`WalletPage` "Pay with", `CheckoutSettingsPage` payout method) use the `glass-control` and `glass-control-active` utilities, not `bg-muted` or `bg-card`. Checked with grep in review and by a computed-style alpha below 0.7 in the Wallet e2e.
8. Native `select` options keep readable colours: `index.css` sets the `option` background to `--popover` and the text to `--popover-foreground`.
9. Existing behaviour that must not change:
   - Every existing Playwright spec passes.
   - Row keyboard access (`RowAction`) and focus-visible outlines still show and aren't clipped.
   - The body background stays `--backdrop-base` (`#F4F5F7` light, `#000000` dark), with no orange glow.
   - Orange appears only on `bg-primary`, active nav and accents.
   - No new entries in `package.json`.
10. `npx --no-install tsc -b`, `npm run lint`, `npm test` and `npm run build` all pass.

## Tasks

```ae-tasks
{
  "contract": null,
  "tasks": [
    { "id": "t1", "title": "Narrow eslint exception for the Bitcoin logo colour in CoinIcon", "owner": "main", "files": ["src/components/brand/CoinIcon.tsx"], "dependsOn": [] },
    { "id": "t2", "title": "Extend contrast tests: glass-bg-strong, table/control layers, shine peak, input border on glass (expect red first)", "owner": "main", "files": ["src/lib/contrast.test.ts"], "dependsOn": [] },
    { "id": "t3", "title": "Glass tokens: lighter tints, --glass-shine, --glass-head/hover/control/control-active/divider in both themes, @theme mappings, tuned --input; make t2 green", "owner": "main", "files": ["src/index.css"], "dependsOn": ["t2"] },
    { "id": "t4", "title": "Liquid highlight: .glass-sheen::after flow animation, crisper rim, reduced-motion off; select option colours; translucent base select/checkbox; CSS structure unit test", "owner": "main", "files": ["src/index.css", "src/lib/glass-css.test.ts"], "dependsOn": ["t3"] },
    { "id": "t5", "title": "Translucent primitives: table head/rows/hover/dividers/skeleton, outline/ghost/secondary button fills, input fill", "owner": "main", "files": ["src/components/ui/table.tsx", "src/components/ui/button-variants.ts", "src/components/ui/input.tsx"], "dependsOn": ["t3"] },
    { "id": "t6", "title": "Pages: replace solid select/segmented/row-chip/pagination-border classes with glass utilities", "owner": "main", "files": ["src/features/payouts/PayoutsPage.tsx", "src/features/checkout/CheckoutSessionsPage.tsx", "src/features/checkout/PaymentLinksPage.tsx", "src/features/wallet/WalletPage.tsx", "src/features/dashboard/DashboardPage.tsx", "src/features/audit/AuditLogsPage.tsx", "src/features/checkout/CheckoutSettingsPage.tsx"], "dependsOn": ["t5"] },
    { "id": "t7", "title": "E2E: translucency computed-style checks on table pages (light + dark) and reduced-motion check", "owner": "main", "files": ["e2e/glass.spec.ts"], "dependsOn": ["t4", "t6"] },
    { "id": "t7b", "title": "Real-glass optics: SVG feDisplacementMap refraction via backdrop-filter url() as a Chromium-only progressive enhancement (feature-detected, plain blur elsewhere), edge lensing (stronger inner rim light near borders), subtle chromatic fringe at edges; one shared filter definition mounted once", "owner": "main", "files": ["src/index.css", "src/components/brand/GlassFilters.tsx", "src/components/shared/Layout.tsx", "src/components/brand/AuthShell.tsx", "src/lib/glass-support.ts", "src/lib/glass-support.test.ts", "e2e/glass.spec.ts"], "dependsOn": ["t4"] },
    { "id": "t8", "title": "Full verify: tsc -b, lint, npm test, build; visual pass on dev server :5175 in both themes", "owner": "main", "files": [], "dependsOn": ["t1", "t7", "t7b"] }
  ]
}
```

## Owner follow-up: real glass (added 2026-11-28)

The owner asked for transparency "like a real glass". Additional acceptance criteria:
11. Glass bodies are near-clear (lower tint than t3 where contrast tests allow); legibility comes from the contrast tests, using a local scrim behind dense text blocks if needed rather than a milky panel.
12. In Chromium, glass surfaces visibly refract the backdrop through an SVG displacement filter (backdrop-filter: url(#...)); in browsers without support the plain blur remains (feature check, no lost blur). A Playwright test asserts the enhancement class is applied in Chromium and that the blur fallback is present in the CSS.
13. Edges show lensing (brighter rim light concentrated near borders) and a very subtle chromatic fringe; no per-frame JS; reduced motion disables the moving highlight.

### Revision 2026-11-28: refraction removed (performance)

AC12 is withdrawn. The SVG `backdrop-filter: url(#glass-refraction)` re-ran on every glass surface every frame while the backdrop animated: /wallet dropped to ~13 fps headless (~2 fps then a stall reported on desktop), and one e2e test took 13.9 min. Even on the header alone it cost ~13 fps, and shrinking the region or removing feTurbulence didn't fix it, so it can't be made cheap. The same investigation found the animated blobs' `filter: blur(48px)` and two full-surface blend modes (grain `overlay`, sheen `soft-light`) also cost heavily; all three were replaced with plain-alpha equivalents. New criterion:
14. With the default backdrop animation running, /wallet and /dashboard render at >= 30 fps in headless Chromium (`e2e/glass-perf.spec.ts`), >= 50 fps on a desktop GPU. `src/lib/glass-css.test.ts` forbids url() backdrop filters, a filter on the animated blobs, and blend modes on the backdrop and sheen.

### Revision 2026-11-28: still app-shell backdrop, load-relative perf guard

AC14 is replaced. Signed-in pages measured 18–24 fps under machine load because the drifting blobs made every backdrop-filter surface re-blur each frame. Two further costs turned up while fixing it: the moving highlight makes its own card re-blur on every update (/dashboard @2x 30–50 fps running vs 60 paused), and with a dialog open the page's highlights become the dialog's backdrop (31–37 vs 60 fps). Changes: `LiquidBackdrop variant="still"` in the app shell (`.liquid-backdrop-still .blob { animation: none }`), drift kept on the auth pages only; the highlight steps at 15 updates/s (`steps(165)` per 11s segment); page highlights pause while a `.bg-scrim` overlay is open. New criterion:
14. Each `e2e/glass-perf.spec.ts` scenario reaches >= 0.6x a blank-page baseline measured in the same browser before and after the sample (the lower one counts), and >= 15 fps absolute, with one re-measure on failure. The control (url() backdrop filter + drift on /wallet) must fail both attempts. The signed-in backdrop has no running animation (e2e + `src/lib/glass-css.test.ts`).

### Revision 2026-11-28: review fixes (/ae:review findings 1–11)

The review found that near-clear glass left some light-mode text below AA in places the contrast tests never modelled. Page glass stays near-clear (light `--glass-bg` 0.04, dark 0.01). Fixes were made per element, not by making page glass milky.

- **F1 overlays over the scrim.** New tokens `--scrim` (light `rgb(0 0 0 / 0.5)`, dark 0.6) and `--glass-overlay` (light `rgb(255 255 255 / 0.86)`, dark smoked `rgb(10 10 10 / 0.78)`). `.glass-strong.glass-overlay` uses the overlay tint, including inside the `@supports` fallback. Dialog, modal, sheet, the mobile nav and popover now use `glass-overlay` and `bg-scrim`. The alert-dialog scrim also uses `bg-scrim`. The dialog scrim lost its `backdrop-blur-[1px]`.
- **F2 status and chart colours on glass.**
  - Light: `--positive` #065F46, `--negative`/`--destructive` #991B1B, `--warning` #92400E, `--info` #1E40AF, `--chart-1` #B45309, `--chart-3` #047857.
  - Dark: `--muted-foreground` #D4D4D4, `--positive` #6EE7B7, `--negative`/`--destructive` #FECACA (`--destructive-foreground` #450A0A, so destructive buttons use dark text), `--warning` #FCD34D, `--info` #BFDBFE.
- **F3 fallbacks.**
  - `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)`: `.glass` uses `--card`, `.glass-strong` and overlays use `--popover`, there is no backdrop filter and the border is `--border`, and the blobs, grain and sheen are hidden.
  - `@media (forced-colors: active)`: a `1px solid CanvasText` border, no backdrop filter, and the backdrop is hidden.
- **F4 e2e can't skip.** Each page now declares whether it has interactive rows, pagination and how many selects. The test waits for the skeleton rows to clear, then asserts all three without conditions. `/checkout/sessions` paginates only past one page, and the mock data fits on one.
- **F5 perf guard.**
  - Scenarios: `/wallet`, `/dashboard`, `/wallet` with the Send dialog open, and signed-out `/login` with the floating coins. Light and dark run at 1x, light also runs at 2x DPR.
  - A control test injects a `url()` SVG backdrop filter and must measure below 30 fps.
  - The coins no longer use CSS `drop-shadow`/`blur` filters: the shadow is an in-SVG gradient, and the far coins use opacity only.
  - The login "or" divider and the checkout-settings save bar no longer use `backdrop-blur`.
- **F6 CSS guard.** `glass-css.test.ts` now parses `index.css` by matching braces, so rules nested in `@layer`, `@media` and `@supports` are found. It checks:
  - every rule whose selector mentions `.liquid-backdrop`, `.blob`, `.grain` or `.glass-sheen` (no filter, no blend mode, no backdrop filter);
  - the media blocks by their own contents;
  - later overrides of the sheen animation;
  - component sources: no Tailwind `blur-`, `backdrop-blur`, `mix-blend` or `bg-blend` utilities, every full-screen scrim uses `bg-scrim`, and every `glass-strong` is `glass-overlay`, `glass-chrome` or a `glass-sheen` card.

  A mutation check showed it catches `filter: blur()` on `.blob-4`. The e2e suite adds runtime computed-style checks: no filter, blend mode or backdrop filter on the backdrop or sheen; the dialog overlay alpha and the scrim; contrast-more fallback; forced-colours border.
- **F7** `shadow-card` is removed from every `Card` use, so the `.glass` rim, highlight and fringe show.
- **F8** StatCard shows the badge and the art side by side.
- **F9** `COIN_NAMES` is deleted, the e2e header comment is corrected, and `.glass-lens` is renamed to `.glass-chrome`. A guard test forbids the leftovers.
- **F10** Dark `--glass-hover` is now 0.07. The e2e asserts a hover alpha of at least 0.06 in dark and 0.1 in light. A unit test checks the token.
- **F11** Tooltip tokens (`--tooltip-bg`, `--tooltip-foreground`, `--tooltip-muted`, `--tooltip-shadow`) are contrast-tested over glass. The volume-line glow uses `color-mix(in srgb, var(--brand) 45%, transparent)`, and its active dot uses `var(--card)`.

New contrast stacks in `contrast.test.ts`:
- Every page stack also checks the status colours at 4.5:1, and the card stack checks the chart colours at 3:1.
- Overlay stacks: backdrop or a large page fill (`card`, `muted`, `primary`, `primary-hover`, `brand`) → optional scrim → `--glass-overlay` → each layer → optional gloss, shine and rim. They check text, status colours and the input border.
- Opaque-fallback stacks: `--card`/`--popover` → each layer.
- Tooltip stacks.

New criteria:

15. Every text and status colour is ≥ 4.5:1, the input border ≥ 3:1 and chart colours ≥ 3:1 on every modelled stack (page glass, overlay over scrim, popover, opaque fallback). Proof: `src/lib/contrast.test.ts`.
16. Reduced transparency, more contrast and forced colours fall back as described in F3. Proof: `glass-css.test.ts` and the e2e tests using `emulateMedia({ contrast: 'more' })` and `({ forcedColors: 'active' })`.
17. The perf guard covers the dialog and sign-in scenarios at 1x and 2x, and its control case fails on the known-slow pattern. Proof: `e2e/glass-perf.spec.ts`.

### Revision 2026-11-28: second review fixes (/ae:review findings 1–11)

- **R1 (blocker)** The dark `--negative` is now `#FECACA`, so the two confirm buttons that put default white text on `bg-negative` measured about 1.45:1: "Revoke API key" (`APIKeysPage.tsx`) and the receipt's "Yes, cancel" (`ReceiptStep.tsx`).
  - Both now use `bg-destructive text-destructive-foreground hover:bg-destructive/90`, as `CreatePayoutSheet` already does.
  - Contrast pair `card on negative` ≥ 4.5:1 covers the remaining solid `bg-negative` surfaces, which use `text-card`.
  - The source guard in `glass-css.test.ts` fails on any `bg-negative`/`bg-destructive` class list without `text-card` or `text-destructive-foreground`. The only exception is the empty, aria-hidden status dot.
- **R2** The forced-colours e2e no longer rests on border width. Chromium 156 computes the normal 0.5px rim as `1px` at both 1x and 2x DPR, as a probe showed, so 2x doesn't help. The test now asserts `backdrop-filter: none` on the card and header and a hidden `.liquid-backdrop`. A control test asserts the opposite without forced colours. The 1px CanvasText border stays asserted on the CSS.
- **R3**
  - The highlight is checked by `playState` from `document.getAnimations()`, both in `glass.spec.ts` and in the perf spec's `open()`.
  - A new e2e test checks the highlight in three states: running, then paused with the Send dialog open, then running again once the dialog and every `.bg-scrim` are gone.
- **R4**
  - A new e2e test, run in both themes, reaches the StatCard link and a table row button with real Tab presses. It asserts a 2px solid outline in the `--ring` colour on the link, and on the row button's `::after`.
  - It also checks that no clipping ancestor (overflow other than visible) cuts the outline's outer box.
  - The contrast tests check `--ring` ≥ 3:1 on every page, overlay and opaque-fallback stack, and over the bare backdrop.
- **R5** The volume chart's inline `drop-shadow()` filter is replaced by a glow `Area` underneath: a 9px stroke at 22% brand, with no tooltip, legend or active dot. The source guard now also forbids inline `filter:` and `filter=` in components.
- **R6** The BTC mark is drawn without the extra `rotate(14)`, because the path already carries the logo tilt.
- **R7** StatCard's emphasis bar is a child `<span data-emphasis-bar>`, not `before:` utilities. So the fallbacks' `.glass-sheen::before { display: none }` no longer hides it, and emphasis cards keep their gloss. Guards:
  - unit: no `before:` utilities in files that render `.glass-sheen`;
  - e2e: under more contrast the bar is visible and opaque.
- **R8** `e2e/glass-perf.spec.ts` is documented in its header as a large-slowdown guard. Smaller costs, such as dropping `steps()` or the pause rule, are guarded by the unit and e2e checks it names.
- **R9**
  - Unit tests now cover three fallbacks:
    - the `@supports not` page-glass fallback (`.glass, .glass-strong` → `--glass-bg-strong`);
    - forced colours, which turns the backdrop filter off on both surfaces and hides `.liquid-backdrop`;
    - the reduced-transparency/more-contrast border.
  - That border is now `1px solid var(--input)`, because `--border` was about 1.2:1 on `--card`. The new pair `input on popover` ≥ 3:1 covers it, and the more-contrast e2e checks it.
  - The runtime no-filter check also runs on signed-out `/login`, which has the drifting backdrop and floating coins.
- **R10** `alphaOf` throws on any colour format it doesn't recognise, and has its own test.
- **R11**
  - Removed the unused `COINS[*].name`.
  - Corrected the `index.css` performance comment and the perf-spec header.
  - The `--chart-2..5` tokens are documented as the reserved series palette. Today only `--chart-1` is drawn, and the payout bars use `--foreground` at 0.85, which now has its own 3:1 contrast test.
- **AC1 guard** `glass-css.test.ts` checks three things:
  - the eslint-disable comments in `src` are exactly the two known `CheckoutSettingsPage` ones plus the CoinIcon `btc` line;
  - the CoinIcon comment names `no-restricted-syntax`, gives a reason and covers only the `btc` entry;
  - `eslint.config.js` still has the brand-hex rule.
- **AC9** Not a permanent test, because a test against HEAD would fail any future legitimate dependency change. It was checked by command instead: `git diff HEAD --stat -- package.json package-lock.json eslint.config.js` is empty.
- **Mutation proof** `.agentic/state/mutate/` applies each rule removal, runs its test, expects a failure and restores the file byte for byte.

Known limits: the header and sidebar (`glass-chrome`) are modelled over the backdrop only, not over page content scrolling under them. Text glyphs under an overlay's 20px blur are treated as averaged into the page fill. `prefers-reduced-transparency` isn't emulated by Playwright, so the runtime check uses `prefers-contrast: more`, which shares the same media block.

## Verification

- Project verify: `node "${CLAUDE_PLUGIN_ROOT}/scripts/verify.mjs"`. Equivalently, run `npx --no-install tsc -b && npm run lint && npm test && npm run build`. Playwright starts its own mock API on 8797/5180.
- Tests per criterion:
  - AC1: lint.
  - AC2–4, 8: `src/lib/glass-css.test.ts`, a node:test that parses `index.css`.
  - AC4 runtime, 6, 7: `e2e/glass.spec.ts`.
  - AC5: `src/lib/contrast.test.ts`.
  - AC9: existing e2e suite.

## Risks and open questions

- **Overlays over busy content**: making the glass lighter on dialogs, popovers and sheets lets the table text behind them show through, and the tests can't model that. Mitigation: only a modest `--glass-strong` reduction, blur kept ≥ 20px, scrims kept. Check the result by eye on :5175.
- **Paint cost of the moving highlight**: animating `background-position` repaints one pseudo-element per card. Mitigation: a slow cycle, small gradient, highlight on `.glass-sheen` surfaces only (not sidebar or header), and off under reduced motion. If profiling shows jank on the dashboard (about 8 cards), fall back to animating only StatCard and ActionTile.
- **`--input` darkening** changes every input border slightly. It's needed for 1.4.11 on glass and is checked by the new test.
- **Native select popups** on macOS ignore the `option` styles and use the system menu. That's fine and readable. Windows and Linux use the popover colours.
- No blocking questions. Default decisions, which the owner can override: the highlight goes on cards and tiles only, and the overlay tint is reduced only modestly.
