import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrastRatio, readTokens } from './contrast.ts';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

// [foreground token, background token, minimum ratio]
const TEXT = 4.5;
const UI = 3;
const PAIRS: [string, string, number][] = [
  ['foreground', 'background', TEXT],
  ['card-foreground', 'card', TEXT],
  ['popover-foreground', 'popover', TEXT],
  ['muted-foreground', 'background', TEXT],
  ['muted-foreground', 'card', TEXT],
  ['muted-foreground', 'muted', TEXT],
  // Brand decision (owner, 2026-11-28): white text on the BitSpenda orange gradient,
  // matching send.bitspenda.app. Measured at the gradient midpoint (--primary) it meets
  // the 3:1 large-text/UI level, not 4.5:1; buttons use semibold text to compensate.
  ['primary-foreground', 'primary', UI],
  ['primary-foreground', 'primary-hover', TEXT],
  ['secondary-foreground', 'secondary', TEXT],
  ['accent-foreground', 'accent', TEXT],
  ['destructive-foreground', 'destructive', TEXT],
  // Solid bg-negative surfaces (failed-step dot, unread badge) carry text-card; glass-css.test.ts
  // forbids bg-negative with any other text colour (white on the light dark-mode red is ~1.45:1).
  ['card', 'negative', TEXT],
  ['brand-text', 'card', TEXT],
  ['brand-text', 'background', TEXT],
  ['positive', 'card', TEXT],
  ['negative', 'card', TEXT],
  ['warning', 'card', TEXT],
  ['info', 'card', TEXT],
  ['positive-subtle-foreground', 'positive-subtle', TEXT],
  ['negative-subtle-foreground', 'negative-subtle', TEXT],
  ['warning-subtle-foreground', 'warning-subtle', TEXT],
  ['info-subtle-foreground', 'info-subtle', TEXT],
  ['neutral-subtle-foreground', 'neutral-subtle', TEXT],
  ['input', 'card', UI],
  // Reduced transparency / more contrast: glass edges become a 1px --input border on these.
  ['input', 'popover', UI],
  ['ring', 'card', UI],
  ['ring', 'background', UI],
  ['chart-1', 'card', UI],
  ['chart-2', 'card', UI],
  ['chart-3', 'card', UI],
  ['chart-4', 'card', UI],
  ['chart-5', 'card', UI],
];

for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  for (const [fg, bg, min] of PAIRS) {
    test(`${theme} ${fg} on ${bg} >= ${min}:1`, () => {
      assert.ok(tokens[fg], `missing --${fg} in ${theme}`);
      assert.ok(tokens[bg], `missing --${bg} in ${theme}`);
      const ratio = contrastRatio(tokens[fg], tokens[bg]);
      assert.ok(ratio >= min, `${fg} ${tokens[fg]} on ${bg} ${tokens[bg]} is ${ratio.toFixed(2)}:1`);
    });
  }
}

test('contrastRatio matches known values', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF').toFixed(1), '21.0');
  assert.equal(contrastRatio('#FFFFFF', '#FFFFFF').toFixed(1), '1.0');
});

// Glass: text sits on a translucent tint over the liquid backdrop. Blend the tint over each
// backdrop colour (the worst case under the blur) and check text still meets AA.
function readRaw(theme: string, name: string): string {
  const start = css.indexOf(`${theme} {`);
  const body = css.slice(start, css.indexOf('}', start));
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(body);
  assert.ok(m, `missing --${name} in ${theme}`);
  return m[1].trim();
}

function blend(tint: string, under: string): string {
  const m = /rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/.exec(tint);
  assert.ok(m, `unexpected glass tint ${tint}`);
  const [r, g, b, a] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const u = parseInt(under.slice(1), 16);
  const mix = (top: number, bottom: number) => Math.round(top * a + bottom * (1 - a));
  const out = [mix(r, (u >> 16) & 255), mix(g, (u >> 8) & 255), mix(b, u & 255)];
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const BACKDROPS = ['blob-1', 'blob-2', 'blob-3', 'blob-4', 'backdrop-base'];
// Every text colour that is drawn on glass: body text, secondary text, orange text, and the
// status colours used as text (logout item, "unsaved changes", review notes, countdowns).
const GLASS_TEXT = [
  ['foreground', TEXT],
  ['muted-foreground', TEXT],
  ['brand-text', TEXT],
  ['positive', TEXT],
  ['negative', TEXT],
  ['warning', TEXT],
  ['info', TEXT],
  ['destructive', TEXT],
] as const;
// Chart strokes and fills are graphics (WCAG 1.4.11): 3:1 against the glass card they sit on.
const CHART_COLOURS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];
// The payout bars are --foreground at this opacity (DashboardPage.tsx).
const BAR_OPACITY = 0.85;
// The keyboard focus outline (--ring, WCAG 2.4.11 / 1.4.11) is drawn on every glass surface:
// inset on table rows, outside StatCard links and buttons.
function checkRing(theme: string, tokens: Record<string, string>, where: string, surface: string) {
  test(`${theme} focus ring on ${where} >= ${UI}:1`, () => {
    const ratio = contrastRatio(tokens.ring, surface);
    assert.ok(ratio >= UI, `ring ${tokens.ring} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
  });
}
const withAlpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${a})`;
};

for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  const tint = readRaw(theme, 'glass-bg');
  for (const blob of BACKDROPS) {
    const surface = blend(tint, tokens[blob]);
    for (const [fg, min] of GLASS_TEXT) {
      test(`${theme} ${fg} on glass over --${blob} >= ${min}:1`, () => {
        const ratio = contrastRatio(tokens[fg], surface);
        assert.ok(ratio >= min, `${fg} on glass over ${blob} (${surface}) is ${ratio.toFixed(2)}:1`);
      });
    }
  }
}

// Full glass stacks: backdrop -> glass body (normal or strong) -> optional table or control
// layer -> optionally the corner gloss (--glass-gloss), the moving specular highlight at its peak (--glass-shine) and the rim
// light (--glass-rim) at full strength. The highlights are white, so they are the worst case
// for light text (dark theme) and the best case for dark text (light theme); every stack is
// checked both with and without them so either theme's worst case is covered.
const BODIES = ['glass-bg', 'glass-bg-strong'];
const LAYERS = [null, 'glass-head', 'glass-hover', 'glass-control', 'glass-control-active'] as const;
// The control border (--input) touches the control fill inside and the bare glass outside.
// --input is also the ring that marks the selected segment of segmented controls.
const BORDERED_LAYERS = new Set([null, 'glass-control', 'glass-control-active']);

for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  const shine = readRaw(theme, 'glass-shine');
  const rim = readRaw(theme, 'glass-rim');
  const gloss = readRaw(theme, 'glass-gloss');
  for (const body of BODIES) {
    for (const layer of LAYERS) {
      for (const blob of BACKDROPS) {
        let base = blend(readRaw(theme, body), tokens[blob]);
        if (layer) base = blend(readRaw(theme, layer), base);
        for (const lit of [false, true]) {
          const surface = lit ? blend(rim, blend(shine, blend(gloss, base))) : base;
          const where = `--${body}${layer ? ` + --${layer}` : ''}${lit ? ' + gloss + shine + rim' : ''} over --${blob}`;
          for (const [fg, min] of GLASS_TEXT) {
            test(`${theme} ${fg} on ${where} >= ${min}:1`, () => {
              const ratio = contrastRatio(tokens[fg], surface);
              assert.ok(ratio >= min, `${fg} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
            });
          }
          checkRing(theme, tokens, where, surface);
          if (BORDERED_LAYERS.has(layer)) {
            // WCAG 1.4.11: the control border must stand out from the glass it sits on.
            test(`${theme} input border on ${where} >= ${UI}:1`, () => {
              const ratio = contrastRatio(tokens.input, surface);
              assert.ok(ratio >= UI, `input ${tokens.input} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
            });
          }
          if (layer === null && body === 'glass-bg') {
            // Charts (volume area, payout bars) are drawn straight on the card glass.
            for (const chart of CHART_COLOURS) {
              test(`${theme} ${chart} on ${where} >= ${UI}:1`, () => {
                const ratio = contrastRatio(tokens[chart], surface);
                assert.ok(ratio >= UI, `${chart} ${tokens[chart]} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
              });
            }
            test(`${theme} payout bar (foreground at ${BAR_OPACITY}) on ${where} >= ${UI}:1`, () => {
              const bar = blend(withAlpha(tokens.foreground, BAR_OPACITY), surface);
              const ratio = contrastRatio(bar, surface);
              assert.ok(ratio >= UI, `bar ${bar} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
            });
          }
        }
      }
    }
  }
}

// Overlays: dialogs, modals, sheets and the mobile nav draw their panel (--glass-overlay, used
// with .glass-strong.glass-overlay) over the --scrim, which itself sits over the page. Popovers
// use the same panel tint without a scrim. Under a 20px blur, what shows through is the
// backdrop and the large page fills (cards, muted wells, the orange buttons); text glyphs are
// averaged away by the blur, so the fills are the worst case. src/lib/glass-css.test.ts checks
// that every scrimmed overlay really uses .glass-overlay and bg-scrim.
const PAGE_FILLS = ['card', 'muted', 'primary', 'primary-hover', 'brand'];

for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  const scrim = readRaw(theme, 'scrim');
  const panel = readRaw(theme, 'glass-overlay');
  const shine = readRaw(theme, 'glass-shine');
  const rim = readRaw(theme, 'glass-rim');
  const gloss = readRaw(theme, 'glass-gloss');
  for (const scrimmed of [true, false]) {
    for (const under of [...BACKDROPS, ...PAGE_FILLS]) {
      assert.ok(tokens[under], `missing --${under} in ${theme}`);
      for (const layer of LAYERS) {
        let base = blend(panel, scrimmed ? blend(scrim, tokens[under]) : tokens[under]);
        if (layer) base = blend(readRaw(theme, layer), base);
        for (const lit of [false, true]) {
          const surface = lit ? blend(rim, blend(shine, blend(gloss, base))) : base;
          const where = `${scrimmed ? 'scrimmed ' : ''}overlay${layer ? ` + --${layer}` : ''}${lit ? ' + gloss + shine + rim' : ''} over --${under}`;
          for (const [fg, min] of GLASS_TEXT) {
            test(`${theme} ${fg} on ${where} >= ${min}:1`, () => {
              const ratio = contrastRatio(tokens[fg], surface);
              assert.ok(ratio >= min, `${fg} ${tokens[fg]} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
            });
          }
          checkRing(theme, tokens, where, surface);
          if (BORDERED_LAYERS.has(layer)) {
            test(`${theme} input border on ${where} >= ${UI}:1`, () => {
              const ratio = contrastRatio(tokens.input, surface);
              assert.ok(ratio >= UI, `input ${tokens.input} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
            });
          }
        }
      }
    }
  }
}

// StatCard links and buttons draw their outline just outside the glass, over the bare backdrop.
for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  for (const blob of BACKDROPS) checkRing(theme, tokens, `bare --${blob}`, tokens[blob]);
}

// Reduced transparency / more contrast: glass falls back to the opaque --card and --popover
// (src/index.css), and the table and control layers still sit on top of them.
for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  for (const body of ['card', 'popover']) {
    for (const layer of LAYERS) {
      const surface = layer ? blend(readRaw(theme, layer), tokens[body]) : tokens[body];
      const where = `opaque fallback --${body}${layer ? ` + --${layer}` : ''}`;
      for (const [fg, min] of GLASS_TEXT) {
        test(`${theme} ${fg} on ${where} >= ${min}:1`, () => {
          const ratio = contrastRatio(tokens[fg], surface);
          assert.ok(ratio >= min, `${fg} ${tokens[fg]} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
        });
      }
      checkRing(theme, tokens, where, surface);
      if (BORDERED_LAYERS.has(layer)) {
        test(`${theme} input border on ${where} >= ${UI}:1`, () => {
          const ratio = contrastRatio(tokens.input, surface);
          assert.ok(ratio >= UI, `input ${tokens.input} on ${where} (${surface}) is ${ratio.toFixed(2)}:1`);
        });
      }
    }
  }
}

// Chart tooltip: a near-opaque pill (--tooltip-bg) over the darkest and lightest chart glass.
for (const theme of [':root', '.dark']) {
  const tokens = readTokens(css, theme);
  const pill = readRaw(theme, 'tooltip-bg');
  for (const under of [...BACKDROPS, 'card']) {
    const surface = blend(pill, blend(readRaw(theme, 'glass-bg'), tokens[under]));
    for (const fg of ['tooltip-foreground', 'tooltip-muted']) {
      test(`${theme} ${fg} on chart tooltip over --${under} >= ${TEXT}:1`, () => {
        assert.ok(tokens[fg], `missing --${fg} in ${theme}`);
        const ratio = contrastRatio(tokens[fg], surface);
        assert.ok(ratio >= TEXT, `${fg} ${tokens[fg]} on tooltip over ${under} (${surface}) is ${ratio.toFixed(2)}:1`);
      });
    }
  }
}
