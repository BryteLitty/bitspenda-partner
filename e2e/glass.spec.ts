import { test, expect, type Page, type Locator } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

// Liquid glass: tables and in-card controls are translucent, overlays get their opaque-ish
// panel over the scrim, the highlight respects reduced motion, reduced transparency / more
// contrast / forced colours fall back to solid surfaces, and every surface frosts with a plain
// blur (no SVG refraction, no blend modes, no filters on the animated backdrop).

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

/**
 * Alpha of a computed CSS colour ("rgba(r, g, b, a)", "rgb(r, g, b)", "rgb(r g b / a)",
 * "color(srgb r g b / a)"). Throws on anything else, so an opaque check can't pass by accident.
 */
function alphaOf(color: string): number {
  if (color === 'transparent') return 0;
  const slash = /^(?:rgba?|color)\([^/]+\/\s*([\d.]+%?)\s*\)$/.exec(color);
  if (slash) return slash[1].endsWith('%') ? Number(slash[1].slice(0, -1)) / 100 : Number(slash[1]);
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(color);
  if (rgba) return Number(rgba[1]);
  if (/^rgb\(\s*[\d.]+,\s*[\d.]+,\s*[\d.]+\s*\)$/.test(color) || /^(?:rgb|color)\([^/,]+\)$/.test(color)) return 1;
  throw new Error(`alphaOf: unrecognised colour format "${color}"`);
}

test('alphaOf parses the computed formats and rejects the rest', () => {
  expect(alphaOf('transparent')).toBe(0);
  expect(alphaOf('rgb(1, 2, 3)')).toBe(1);
  expect(alphaOf('rgba(1, 2, 3, 0.25)')).toBe(0.25);
  expect(alphaOf('rgb(1 2 3 / 40%)')).toBe(0.4);
  expect(alphaOf('color(srgb 1 0 0 / 0.5)')).toBe(0.5);
  expect(alphaOf('color(srgb 1 0 0)')).toBe(1);
  expect(() => alphaOf('oklch(0.7 0.1 30)')).toThrow(/unrecognised/);
  expect(() => alphaOf('')).toThrow(/unrecognised/);
});

/** The computed colour of a CSS custom property, via a probe element. */
async function tokenColor(page: Page, token: string): Promise<string> {
  return page.evaluate((t) => {
    const probe = document.createElement('div');
    probe.style.color = `var(${t})`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }, token);
}

/** Play states of the glass highlight's CSS animations (one per .glass-sheen card). */
function sheenStates(page: Page) {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => (a as CSSAnimation).animationName === 'glass-flow')
      .map((a) => a.playState),
  );
}

async function bgAlpha(locator: Locator): Promise<number> {
  return alphaOf(await locator.evaluate((el) => getComputedStyle(el).backgroundColor));
}

async function useTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

// What each page is known to render with the mock API data. Every check runs unconditionally
// for the pages that have the element, so a regression can't hide behind an empty table.
const TABLE_PAGES = [
  { path: '/dashboard', heading: 'Dashboard', rows: true, pagination: false, selects: 0 },
  { path: '/payouts', heading: 'Transactions', rows: true, pagination: true, selects: 2 },
  { path: '/wallet', heading: 'Wallet', rows: true, pagination: true, selects: 0 },
  // Sessions paginate only past one page; the mock data fits on one.
  { path: '/checkout/sessions', heading: 'Payments received', rows: true, pagination: false, selects: 1 },
  // Payment links rows open nothing (no RowAction), and the list isn't paginated.
  { path: '/checkout/links', heading: 'Payment links', rows: false, pagination: false, selects: 0 },
];

// Row hover must be visible, not just non-zero: dark glass is near-black, so 3% white vanished.
const MIN_HOVER_ALPHA = { light: 0.1, dark: 0.06 };

for (const theme of ['light', 'dark'] as const) {
  for (const { path, heading, rows, pagination, selects } of TABLE_PAGES) {
    test(`${theme}: table and controls on ${path} are translucent`, async ({ page }) => {
      await useTheme(page, theme);
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/);
      // The wallet opens on All, which has no pages: check the paged Deposits list.
      if (path === '/wallet') await page.getByRole('tab', { name: /^Deposits/ }).click();

      // The page background stays the neutral base: no orange glow.
      const base = await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(base).toBe(theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(244, 245, 247)');

      const thead = page.locator('thead').first();
      await expect(thead).toBeVisible();
      expect(await bgAlpha(thead)).toBeLessThan(0.2);

      // Wait for the data: skeleton rows (aria-hidden) are not interactive and would hide the check.
      await expect(page.locator('tbody tr[aria-hidden="true"]')).toHaveCount(0);
      await expect(page.locator('tbody tr').first()).toBeVisible();

      const row = page.locator('tbody tr.cursor-pointer').first();
      if (rows) {
        await expect(row).toBeVisible();
        await row.hover();
        await expect.poll(() => bgAlpha(row)).toBeGreaterThanOrEqual(MIN_HOVER_ALPHA[theme]);
        expect(await bgAlpha(row)).toBeLessThan(0.2);
        // Keyboard focus (no hover) shows the same translucent state.
        await page.mouse.move(0, 0);
        await expect.poll(() => bgAlpha(row)).toBe(0);
        await row.locator('button').first().focus();
        await expect.poll(() => bgAlpha(row)).toBeGreaterThanOrEqual(MIN_HOVER_ALPHA[theme]);
        expect(await bgAlpha(row)).toBeLessThan(0.2);
      } else {
        await expect(row).toHaveCount(0);
      }

      const next = page.getByRole('button', { name: 'Next page' });
      if (pagination) {
        await expect(next.first()).toBeVisible();
        expect(await bgAlpha(next.first())).toBeLessThan(0.5);
      } else {
        await expect(next).toHaveCount(0);
      }

      const selectList = page.locator('main select');
      await expect(selectList).toHaveCount(selects);
      for (const select of await selectList.all()) {
        expect(await bgAlpha(select)).toBeLessThan(0.5);
      }
    });
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: dialogs draw the opaque-ish overlay panel over the scrim`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto('/wallet');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveClass(/glass-overlay/);
    // contrast.test.ts proves AA for light overlays at >= 0.8 white over the scrim.
    expect(await bgAlpha(dialog)).toBeGreaterThanOrEqual(theme === 'light' ? 0.8 : 0.7);
    const scrim = page.locator('.bg-scrim').first();
    await expect(scrim).toBeVisible();
    const scrimStyle = await scrim.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, filter: getComputedStyle(el).backdropFilter }));
    expect(alphaOf(scrimStyle.bg)).toBeGreaterThanOrEqual(0.5);
    // No full-screen backdrop filter under the panel's own blur.
    expect(scrimStyle.filter).toBe('none');
  });
}

test('reduced transparency / more contrast: glass becomes solid and the backdrop stops', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' });
  await page.goto('/dashboard');
  const card = page.locator('.glass.glass-sheen').first();
  await expect(card).toBeVisible();
  expect(await bgAlpha(card)).toBe(1);
  expect(await card.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe('none');
  expect(await page.locator('.liquid-backdrop .blob').first().evaluate((el) => getComputedStyle(el).display)).toBe('none');
  expect(await card.evaluate((el) => getComputedStyle(el, '::after').display)).toBe('none');
  expect(await bgAlpha(page.locator('header.glass-strong'))).toBe(1);
  // The edge becomes a real 1px --input border (the 0.5px --border one nearly vanished).
  const input = await tokenColor(page, '--input');
  expect(await card.evaluate((el) => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).borderTopColor])).toEqual(['1px', input]);
  // The emphasis bar is a child element, so hiding the sheen's ::before doesn't hide it.
  const bar = page.locator('main .glass-sheen [data-emphasis-bar]').first();
  await expect(bar).toBeVisible();
  expect(await bgAlpha(bar)).toBe(1);
});

// The border width can't tell the forced-colours rule apart at runtime: Chromium computes the
// normal 0.5px rim as "1px" at 1x and at 2x DPR alike (probed on Chromium 156). So the runtime
// check rests on what the rule changes observably: no frost and no backdrop. The 1px CanvasText
// border itself is asserted on the CSS in src/lib/glass-css.test.ts.
async function forcedColourState(page: Page) {
  const card = page.locator('.glass.glass-sheen').first();
  await expect(card).toBeVisible();
  return {
    border: await card.evaluate((el) => `${getComputedStyle(el).borderTopWidth} ${getComputedStyle(el).borderTopStyle}`),
    card: await card.evaluate((el) => getComputedStyle(el).backdropFilter),
    header: await page.locator('header.glass-strong').evaluate((el) => getComputedStyle(el).backdropFilter),
    backdrop: await page.locator('.liquid-backdrop').evaluate((el) => getComputedStyle(el).display),
  };
}

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: the backdrop grain is ${theme === 'dark' ? 'not rendered' : 'rendered'}`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true }).first()).toBeVisible();
    const grain = page.locator('.liquid-backdrop .grain').first();
    await expect(grain).toHaveCount(1);
    expect(await grain.evaluate((el) => getComputedStyle(el).display)).toBe(theme === 'dark' ? 'none' : 'block');
  });
}

test('without forced colours the glass is frosted over a visible backdrop (so the check below can fail)', async ({ page }) => {
  await page.goto('/dashboard');
  const s = await forcedColourState(page);
  expect(s.card).toContain('blur(');
  expect(s.header).toContain('blur(');
  expect(s.backdrop).not.toBe('none');
});

test('forced colours: glass keeps a solid 1px edge, drops the frost and hides the backdrop', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/dashboard');
  expect(await forcedColourState(page)).toEqual({ border: '1px solid', card: 'none', header: 'none', backdrop: 'none' });
});

const FILTER_CHECK_PAGES = [
  { path: '/dashboard', ready: '.glass.glass-sheen', signedOut: false },
  // The auth pages keep the drifting backdrop and the floating coins.
  { path: '/login', ready: '.glass', signedOut: true },
];

for (const { path, ready, signedOut } of FILTER_CHECK_PAGES) {
  test.describe(`runtime filters on ${path}`, () => {
    if (signedOut) test.use({ storageState: { cookies: [], origins: [] } });
    test(`${path}: the backdrop, sheen and floating coins carry no filters or blend modes at runtime`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(ready).first()).toBeVisible();
      if (signedOut) {
        await expect(page.locator('.liquid-backdrop:not(.liquid-backdrop-still)')).toHaveCount(1);
        await expect(page.locator('.float-slow, .float-slower').first()).toBeVisible();
      }
      const styles = await page.evaluate(() => {
        const pick = (el: Element, pseudo?: string) => {
          const s = getComputedStyle(el, pseudo);
          return { filter: s.filter, blend: s.mixBlendMode, backdrop: s.backdropFilter };
        };
        const out: { name: string; filter: string; blend: string; backdrop: string }[] = [];
        document
          .querySelectorAll('.liquid-backdrop, .liquid-backdrop .blob, .liquid-backdrop .grain, .float-slow, .float-slower, .float-slow *, .float-slower *')
          .forEach((el, i) => out.push({ name: `backdrop/float ${i} ${el.getAttribute('class') ?? el.tagName}`, ...pick(el) }));
        document.querySelectorAll('.glass-sheen').forEach((el, i) => {
          out.push({ name: `sheen ${i} ::before`, ...pick(el, '::before') });
          out.push({ name: `sheen ${i} ::after`, ...pick(el, '::after') });
        });
        return out;
      });
      expect(styles.length).toBeGreaterThan(6);
      for (const s of styles) {
        expect(s, s.name).toMatchObject({ filter: 'none', blend: 'normal', backdrop: 'none' });
      }
    });
  });
}

test('payouts filters and pagination are present and translucent', async ({ page }) => {
  await page.goto('/payouts');
  const type = page.getByRole('combobox', { name: 'Filter by type' });
  await expect(type).toBeVisible();
  expect(await bgAlpha(type)).toBeLessThan(0.5);
  expect(await bgAlpha(page.getByRole('combobox', { name: 'Filter by status' }))).toBeLessThan(0.5);
  const next = page.getByRole('button', { name: 'Next page' });
  await expect(next).toBeVisible();
  expect(await bgAlpha(next)).toBeLessThan(0.5);
});

test('checkout sessions status filter is translucent', async ({ page }) => {
  await page.goto('/checkout/sessions');
  const status = page.getByRole('combobox', { name: 'Filter by status' });
  await expect(status).toBeVisible();
  expect(await bgAlpha(status)).toBeLessThan(0.5);
});

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: wallet "Pay with" segmented control is translucent`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto('/wallet');
    // Send asks where the money goes; Bitcoin opens the Lightning send dialog.
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.getByRole('dialog', { name: 'Send' }).getByRole('button', { name: /^Bitcoin/ }).click();
    const group = page.getByRole('radiogroup', { name: 'Pay with' });
    await expect(group).toBeVisible();
    expect(await bgAlpha(group)).toBeLessThan(0.7);
    const selected = group.getByRole('radio', { checked: true });
    expect(await bgAlpha(selected)).toBeLessThan(0.7);
    // The selected segment is marked by an --input ring (>= 3:1 on control glass, see
    // contrast.test.ts), not by fill alone, which is too faint in dark mode.
    const ring = await selected.evaluate((el) => getComputedStyle(el).boxShadow);
    const input = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.color = 'var(--input)';
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    expect(ring).toContain(input);
    const other = group.getByRole('radio', { checked: false });
    expect(await other.evaluate((el) => getComputedStyle(el).boxShadow)).not.toContain(input);
  });
}

// Play state from the Web Animations API, not just the animation's name: the name stays
// "glass-flow" when it is paused or its @keyframes are missing.
test('the moving glass highlight runs, and stops under reduced motion', async ({ page }) => {
  await page.goto('/dashboard');
  const card = page.locator('.glass-sheen').first();
  await expect(card).toBeVisible();
  const cards = await page.locator('.glass-sheen').count();
  await expect.poll(() => sheenStates(page)).toEqual(Array(cards).fill('running'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe('none');
  await expect.poll(() => sheenStates(page)).toEqual([]);
});

test('the page highlights pause under a scrimmed dialog and run again once it closes', async ({ page }) => {
  await page.goto('/wallet');
  await expect(page.locator('main .glass-sheen').first()).toBeVisible();
  const cards = await page.locator('.glass-sheen').count();
  expect(cards).toBeGreaterThan(0);
  await expect.poll(() => sheenStates(page)).toEqual(Array(cards).fill('running'));

  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('.bg-scrim').first()).toBeVisible();
  await expect.poll(() => sheenStates(page)).toEqual(Array(cards).fill('paused'));

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // A scrim left in the page after closing would keep every highlight paused.
  await expect(page.locator('.bg-scrim')).toHaveCount(0);
  await expect.poll(() => sheenStates(page)).toEqual(Array(cards).fill('running'));
});

/** Press Tab until the focused element matches `selector` (real keyboard focus, so :focus-visible applies). */
async function tabTo(page: Page, selector: string) {
  for (let i = 0; i < 150; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((s) => !!document.activeElement?.matches(s), selector)) return;
  }
  throw new Error(`Tab never reached ${selector}`);
}

/**
 * The outline's outer box (from `box`, the outlined element's border box, grown by width +
 * offset), and the visible area left by every clipping ancestor of `from` (overflow != visible).
 */
function outlineClip(el: Element, pseudo: string | null, box: DOMRect) {
  const s = getComputedStyle(el, pseudo);
  const grow = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
  const outer = { left: box.left - grow, top: box.top - grow, right: box.right + grow, bottom: box.bottom + grow };
  let clip = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
  const clippers: string[] = [];
  for (let a = el.parentElement; a; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const r = a.getBoundingClientRect();
    const left = r.left + a.clientLeft;
    const top = r.top + a.clientTop;
    clip = {
      left: Math.max(clip.left, left),
      top: Math.max(clip.top, top),
      right: Math.min(clip.right, left + a.clientWidth),
      bottom: Math.min(clip.bottom, top + a.clientHeight),
    };
    clippers.push(`${a.tagName.toLowerCase()}.${String(a.className).split(' ').slice(0, 3).join('.')}`);
  }
  return {
    style: s.outlineStyle,
    width: s.outlineWidth,
    color: s.outlineColor,
    clipped: outer.left < clip.left - 0.5 || outer.top < clip.top - 0.5 || outer.right > clip.right + 0.5 || outer.bottom > clip.bottom + 0.5,
    detail: JSON.stringify({ outer, clip, clippers }),
  };
}

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: keyboard focus shows a 2px --ring outline on glass, not clipped`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto('/dashboard');
    await expect(page.locator('tbody tr[aria-hidden="true"]')).toHaveCount(0);
    await expect(page.locator('main tbody button').first()).toBeVisible();
    const ring = await tokenColor(page, '--ring');

    // Card link (the payouts summary): the glass card itself is outlined (offset outside it).
    const statSelector = 'main a.glass-sheen[href="/payouts"]';
    await tabTo(page, statSelector);
    const stat = await page.locator(':focus').evaluate(
      (el, fn) => new Function('el', 'pseudo', 'box', `return (${fn})(el, pseudo, box)`)(el, null, el.getBoundingClientRect()),
      outlineClip.toString(),
    );
    expect(stat, stat.detail).toMatchObject({ style: 'solid', width: '2px', color: ring, clipped: false });

    // Table row: RowAction draws the outline on its ::after, which covers the row (inset 2px).
    const rowSelector = 'main tbody button';
    await tabTo(page, rowSelector);
    const row = await page.locator(':focus').evaluate(
      (el, fn) => new Function('el', 'pseudo', 'box', `return (${fn})(el, pseudo, box)`)(el, '::after', el.closest('tr')!.getBoundingClientRect()),
      outlineClip.toString(),
    );
    expect(row, row.detail).toMatchObject({ style: 'solid', width: '2px', color: ring, clipped: false });
  });
}

test('glass frosts with a plain blur: no SVG backdrop filter (too costly per frame)', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.locator('.glass.glass-sheen').first()).toBeVisible();
  await expect(page.locator('svg filter')).toHaveCount(0);

  const filterOf = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backdropFilter);
  const card = await filterOf(page.locator('.glass.glass-sheen').first());
  expect(card).not.toContain('url(');
  expect(card).toContain('blur(7px)');

  const header = await filterOf(page.locator('header.glass-strong'));
  expect(header).not.toContain('url(');
  expect(header).toContain('blur(12px)');

  // Overlays keep the heavier frost over busy content.
  await page.getByRole('button', { name: /^Account menu/ }).click();
  const popover = page.locator('[data-radix-popper-content-wrapper] .glass-strong');
  await expect(popover).toBeVisible();
  const popoverFilter = await filterOf(popover);
  expect(popoverFilter).not.toContain('url(');
  expect(popoverFilter).toContain('blur(20px)');
});

// Under a sheet's scrim the sidebar and header drop their backdrop blur and turn solid: Chrome
// re-rasterised the blur on every repaint above it (hovering a field in the sheet), so the
// sidebar flickered and its frost dropped out around the opaque active pill.
test('with the payout sheet open, the sidebar is solid and its active tab stays inside it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/wallet');
  const sidebar = page.locator('aside.glass-chrome');
  expect(await sidebar.evaluate((el) => getComputedStyle(el).backdropFilter)).not.toBe('none');

  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('dialog', { name: 'Send' }).getByRole('button', { name: /^Bank or mobile money/ }).click();
  const phone = page.getByLabel('Phone Number');
  await phone.hover();
  await phone.focus();
  expect(await sidebar.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe('none');
  expect(await bgAlpha(sidebar)).toBe(1);
  const header = page.locator('header.glass-chrome');
  expect(await header.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe('none');

  // The open sheet hides the page from assistive tech, so find the active link by attribute.
  const active = sidebar.locator('a[aria-current="page"]');
  const [box, pill] = [await sidebar.boundingBox(), await active.boundingBox()];
  expect(pill!.x + pill!.width).toBeLessThanOrEqual(box!.x + box!.width - 12);

  // Closing the sheet brings the glass back.
  await page.getByRole('button', { name: 'Close' }).click();
  await expect.poll(() => sidebar.evaluate((el) => getComputedStyle(el).backdropFilter)).not.toBe('none');
});
