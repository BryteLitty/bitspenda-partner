import { test, expect, type Page } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

// Rendering-cost guard for the liquid glass. A regression here (e.g. an SVG backdrop filter
// re-run over a huge region every frame) once dropped /wallet to ~2 fps and then stalled the
// tab, so the measurement is bounded in time and fails fast.
//
// Signed-in pages stack several backdrop-filter surfaces, so their backdrop is still. Only the
// .glass-sheen highlight moves, and each of its 15 updates a second repaints its card and re-runs
// that card's blur (see index.css); it pauses under scrimmed overlays. The auth pages keep the
// drifting backdrop behind their single glass card and floating coins.
//
// Scope: this is a LARGE-SLOWDOWN guard. The 0.6x ratio, the lower of two blank baselines and the
// one retry all lean towards passing, so headless load noise doesn't make it flaky. It catches
// regressions of the size it was built for (an SVG url() backdrop filter: ~2-16 fps), not
// moderate ones: removing steps(165) or the overlay pause rule (roughly 30-50 vs 60 fps) would
// likely still pass here. Those are guarded by src/lib/glass-css.test.ts (steps timing, pause
// rule) and e2e/glass.spec.ts (highlight play state paused under a dialog, running after).
//
// Coverage: the app pages, the heaviest overlay (/wallet with the Send dialog open, which stacks
// the scrim and a 20px panel blur over the page), and the sign-in page, at 1x and 2x device
// pixel ratio. A control case injects the known-slow pattern and must fail the guard, which
// proves the measurement (frames delivered to requestAnimationFrame, which Chromium throttles to
// the frames it can produce) actually catches slow compositing.

const SAMPLE_MS = 2000;
// Load-relative guard. Headless Chromium's frame rate swings with whatever else the machine is
// doing (39-52 fps idle vs 18-24 fps at load average ~12 for the same build), so a fixed 30 fps
// threshold was flaky. Each test first measures a blank page in the same browser, window and
// pixel ratio, right before the real page: that is the machine's headroom at that moment. (A
// baseline of the same page with its animations paused was tried and rejected: it hides costs
// that don't depend on motion; the url() control measured ~16 fps both paused and running.)
// The real page must reach MIN_RATIO of the blank baseline AND an absolute MIN_FPS floor that a
// loaded CI box clears but the original regression (~2 fps, then a stall) does not.
const MIN_RATIO = 0.6;
const MIN_FPS = 15;

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

/** Frames per second from requestAnimationFrame over `ms`; resolves even if frames stop. */
async function measureFps(page: Page, ms: number): Promise<number> {
  return page.evaluate(
    (duration) =>
      new Promise<number>((resolve) => {
        let frames = 0;
        let start = 0;
        const done = (now: number) => resolve((frames * 1000) / Math.max(1, now - start));
        // Safety net: if rAF stops firing (stalled compositor), report what we have.
        const guard = setTimeout(() => done(performance.now()), duration + 3000);
        const tick = (now: number) => {
          if (!start) start = now;
          else frames += 1;
          if (now - start >= duration) {
            clearTimeout(guard);
            done(now);
          } else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}

/** What this browser can deliver right now with nothing to render: a blank page, same window and pixel ratio. */
async function blankBaseline(page: Page): Promise<number> {
  await page.goto('about:blank');
  await page.waitForTimeout(300);
  return measureFps(page, SAMPLE_MS);
}

interface Measurement {
  fps: number;
  baseline: number;
  ratio: number;
  passes: boolean;
}

function judge(fps: number, baseline: number): Measurement {
  const ratio = fps / Math.max(1, baseline);
  return { fps, baseline, ratio, passes: fps >= MIN_FPS && ratio >= MIN_RATIO };
}

/**
 * Blank baseline, then `load` and sample the real page, then blank again; the lower blank
 * reading is the baseline, so a load spike that starts mid-sample shows up in it. A failing
 * attempt is measured once more: a real regression fails both, a transient spike doesn't.
 */
async function guard(page: Page, load: () => Promise<void>): Promise<Measurement[]> {
  const attempts: Measurement[] = [];
  for (let i = 0; i < 2; i++) {
    const before = await blankBaseline(page);
    await load();
    const fps = await measureFps(page, SAMPLE_MS);
    const after = await blankBaseline(page);
    const m = judge(fps, Math.min(before, after));
    attempts.push(m);
    if (m.passes) break;
  }
  return attempts;
}

const fmt = (m: Measurement) => `${m.fps.toFixed(1)} fps, baseline ${m.baseline.toFixed(1)} fps, ratio ${m.ratio.toFixed(2)}`;

interface Scenario {
  name: string;
  path: string;
  heading: string;
  /** Runs after the page is ready (e.g. open a dialog). */
  setup?: (page: Page) => Promise<void>;
  signedOut?: boolean;
}

const SCENARIOS: Scenario[] = [
  { name: '/wallet', path: '/wallet', heading: 'Wallet' },
  { name: '/dashboard', path: '/dashboard', heading: 'Dashboard' },
  {
    name: '/wallet + Send dialog',
    path: '/wallet',
    heading: 'Wallet',
    setup: async (page) => {
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('.bg-scrim').first()).toBeVisible();
      // The page's highlights under the dialog's blur hold still while it is open.
      const state = (el: Element) => getComputedStyle(el, '::after').animationPlayState;
      expect(await page.locator('main .glass-sheen').first().evaluate(state)).toBe('paused');
    },
  },
  { name: '/login', path: '/login', heading: 'Welcome back', signedOut: true },
];

/** Running animations whose target is inside the backdrop. */
function backdropAnimations(page: Page) {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => (a.effect as KeyframeEffect | null)?.target)
      .filter((t): t is Element => !!t && !!t.closest('.liquid-backdrop'))
      .map((t) => t.className),
  );
}

async function open(page: Page, s: Scenario, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  await page.goto(s.path);
  await expect(page.getByRole('heading', { name: s.heading, exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await s.setup?.(page);
  const blob = page.locator('.liquid-backdrop .blob').first();
  if (s.signedOut) {
    // Auth pages: the drifting backdrop and the floating coins are part of what is measured.
    expect(await blob.evaluate((el) => getComputedStyle(el).animationName)).toBe('liquid-drift');
    await expect(page.locator('.float-slow, .float-slower').first()).toBeVisible();
  } else {
    // App shell: still backdrop (same blob shapes), nothing in it animates.
    await expect(page.locator('.liquid-backdrop.liquid-backdrop-still')).toHaveCount(1);
    await expect(blob).toBeVisible();
    expect(await blob.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await backdropAnimations(page)).toEqual([]);
    // The glass highlight still moves (running, unless a scrimmed dialog is open): checked by
    // play state, since the animation name survives pausing or missing keyframes.
    const states = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => (a as CSSAnimation).animationName === 'glass-flow')
        .map((a) => a.playState),
    );
    expect(states.length).toBeGreaterThan(0);
    expect(new Set(states)).toEqual(new Set([s.setup ? 'paused' : 'running']));
  }
  // Let the first paints and the charts' JS entry animation (~1.5s, which CSS can't pause, so it
  // would drag the baseline down) finish, then sample.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1800);
}

for (const dpr of [1, 2] as const) {
  test.describe(`${dpr}x pixel density`, () => {
    test.use({ deviceScaleFactor: dpr });
    // Light and dark at 1x; at 2x one theme is enough (the cost is the same pipeline, more pixels).
    for (const theme of dpr === 1 ? (['dark', 'light'] as const) : (['light'] as const)) {
      for (const s of SCENARIOS) {
        test.describe(s.signedOut ? 'signed out' : 'signed in', () => {
          if (s.signedOut) test.use({ storageState: { cookies: [], origins: [] } });
          test(`${theme} @${dpr}x: ${s.name} renders smoothly`, async ({ page }) => {
            test.setTimeout(60_000);
            const attempts = await guard(page, () => open(page, s, theme));
            const m = attempts[attempts.length - 1];
            console.log(`[glass-perf] ${theme} @${dpr}x ${s.name}: ${attempts.map(fmt).join(' | retry: ')}`);
            expect(m.fps, `absolute floor (${fmt(m)})`).toBeGreaterThanOrEqual(MIN_FPS);
            expect(m.ratio, `ratio vs blank-page baseline (${fmt(m)})`).toBeGreaterThanOrEqual(MIN_RATIO);
          });
        });
      }
    }
  });
}

// The original regression: an SVG url() backdrop filter on every glass surface of /wallet while
// the backdrop drifts. The drift is re-enabled here so the control keeps reproducing it now
// that the app shell's backdrop is still.
test('control: the guard fails on the known-slow pattern (SVG url() backdrop filter over a drifting backdrop on /wallet)', async ({ page }) => {
  test.setTimeout(60_000);
  const attempts = await guard(page, async () => {
    await open(page, SCENARIOS[0], 'dark');
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
           <filter id="perf-control" x="0" y="0" width="100%" height="100%">
             <feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="3" seed="3" />
             <feDisplacementMap in="SourceGraphic" scale="48" xChannelSelector="R" yChannelSelector="G" />
           </filter>
         </svg>`,
      );
      const style = document.createElement('style');
      style.textContent = `
        .glass, .glass-strong { backdrop-filter: url(#perf-control) blur(7px) !important; }
        .liquid-backdrop-still .blob { animation: liquid-drift 26s ease-in-out infinite alternate !important; will-change: transform !important; }`;
      document.head.append(style);
    });
    // The injected pattern really is applied (so a low number is caused by it, not by a broken page).
    expect(await page.locator('.glass').first().evaluate((el) => getComputedStyle(el).backdropFilter)).toContain('url(');
    expect(await page.locator('.liquid-backdrop .blob').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('liquid-drift');
    await page.waitForTimeout(500);
  });
  console.log(`[glass-perf] control (url() backdrop filter + drift on /wallet): ${attempts.map(fmt).join(' | retry: ')}`);
  // Both attempts ran (the first failed) and the retry failed too.
  expect(attempts.length).toBe(2);
  expect(attempts.every((m) => !m.passes), `control must fail the guard (${attempts.map(fmt).join(' | ')})`).toBe(true);
});
