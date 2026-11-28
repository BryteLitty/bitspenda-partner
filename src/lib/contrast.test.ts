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
