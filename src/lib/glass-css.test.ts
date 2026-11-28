import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Structural checks on the liquid-glass rules in index.css (colours are covered by contrast.test.ts).
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

interface Rule {
  selector: string;
  body: string;
  /** Enclosing at-rules, outermost first, e.g. ["@layer components", "@media (...)"]. */
  context: string[];
}

/** Every leaf rule in the file, found by matching braces, so rules inside @layer/@media/@supports count too. */
function parse(source: string): Rule[] {
  const out: Rule[] = [];
  const stack: { prelude: string; start: number; nested: boolean }[] = [];
  let boundary = 0;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === ';') boundary = i + 1;
    else if (ch === '{') {
      if (stack.length) stack[stack.length - 1].nested = true;
      stack.push({ prelude: source.slice(boundary, i).replace(/\s+/g, ' ').trim(), start: i + 1, nested: false });
      boundary = i + 1;
    } else if (ch === '}') {
      const open = stack.pop();
      assert.ok(open, `unbalanced } at ${i}`);
      if (!open.nested) out.push({ selector: open.prelude, body: source.slice(open.start, i), context: stack.map((s) => s.prelude) });
      boundary = i + 1;
    }
  }
  assert.equal(stack.length, 0, 'unbalanced braces in index.css');
  return out;
}

const RULES = parse(css);
const selectorsOf = (r: Rule) => r.selector.split(',').map((s) => s.trim());

/** All rules (in any context) whose selector list contains exactly `selector`. */
function rulesFor(selector: string, inside?: (ctx: string[]) => boolean): Rule[] {
  return RULES.filter((r) => selectorsOf(r).includes(selector) && (!inside || inside(r.context)));
}

/** The one rule whose whole selector list is `selector`, outside any @media/@supports. */
function rule(selector: string): string {
  const want = selector.replace(/\s+/g, ' ').trim();
  const hits = RULES.filter((r) => r.selector === want && !r.context.some((c) => c.startsWith('@media') || c.startsWith('@supports')));
  assert.equal(hits.length, 1, `expected one top-level rule for ${selector}, found ${hits.length}`);
  return hits[0].body;
}

const inMedia = (query: RegExp) => (ctx: string[]) => ctx.some((c) => c.startsWith('@media') && query.test(c));
const outsideMedia = (ctx: string[]) => !ctx.some((c) => c.startsWith('@media'));

function alpha(theme: string, name: string): number {
  const start = css.indexOf(`${theme} {`);
  const body = css.slice(start, css.indexOf('}', start));
  const m = new RegExp(`--${name}:\\s*rgb\\([\\d ]+/ ([\\d.]+)\\)`).exec(body);
  assert.ok(m, `--${name} in ${theme} must be rgb(R G B / A)`);
  return Number(m[1]);
}

function keyframes(name: string): string {
  const start = css.indexOf(`@keyframes ${name} {`);
  assert.ok(start !== -1, `missing @keyframes ${name}`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  assert.fail(`unterminated @keyframes ${name}`);
}

test('the CSS parser sees rules nested in @layer and @media', () => {
  assert.ok(rulesFor('.glass-sheen::after').length >= 2, 'base rule plus the reduced-motion override');
  assert.ok(rulesFor('.glass-sheen::after', inMedia(/prefers-reduced-motion/)).length === 1);
});

test('glass tints are lighter than before (near-clear body)', () => {
  assert.ok(alpha(':root', 'glass-bg') < 0.14);
  assert.ok(alpha('.dark', 'glass-bg') < 0.025);
});

test('glass keeps the 0.5px hairline rim', () => {
  assert.match(rule('.glass, .glass-strong'), /border:\s*0\.5px solid var\(--glass-border\)/);
});

test('glass has edge lensing and a chromatic fringe', () => {
  const body = rule('.glass, .glass-strong');
  assert.match(body, /inset 0 0 \d+px -?\d+px var\(--glass-rim\)/, 'inner rim glow, strongest at the border');
  assert.match(body, /var\(--glass-fringe-warm\)/);
  assert.match(body, /var\(--glass-fringe-cool\)/);
});

test('moving highlight: slow, non-interactive, coloured by --glass-shine', () => {
  const body = rule('.glass-sheen::after');
  assert.match(body, /pointer-events:\s*none/);
  assert.match(body, /var\(--glass-shine\)/);
  assert.doesNotMatch(body, /rgb\(|#[0-9a-f]{3,6}\b/i, 'highlight colour must come from the token');
  const m = /animation:\s*glass-flow\s+([\d.]+)s/.exec(body);
  assert.ok(m, 'glass-flow animation');
  assert.ok(Number(m[1]) >= 15, `animation is ${m[1]}s, want >= 15s`);
  // No later rule outside a media query may swap the animation for something faster.
  for (const r of rulesFor('.glass-sheen::after', outsideMedia)) {
    const anim = /animation(?:-duration)?:\s*([^;]+)/.exec(r.body);
    if (anim) assert.match(anim[1], /glass-flow\s+(1[5-9]|[2-9]\d)/, `override ${r.selector} { ${anim[0]} }`);
  }
});

test('glass-flow keyframes only move background-position', () => {
  const frames = keyframes('glass-flow');
  const props = [...frames.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(props.length > 0);
  assert.deepEqual([...new Set(props)], ['background-position']);
});

test('reduced motion turns the highlight off (inside the media block itself)', () => {
  const hits = rulesFor('.glass-sheen::after', inMedia(/\(prefers-reduced-motion: reduce\)/));
  assert.equal(hits.length, 1);
  assert.match(hits[0].body, /animation:\s*none/);
});

test('glass frosts with a plain blur, including the -webkit- prefix for Safari', () => {
  const base = rule('.glass, .glass-strong');
  assert.match(base, /-webkit-backdrop-filter:\s*blur\(/);
  assert.match(base, /(^|[^-])backdrop-filter:\s*blur\(/);
});

// Rendering cost: the backdrop animates, so each glass surface re-filters it every frame.
// These patterns were measured to drop /wallet from 60 to ~13 fps (see e2e/glass-perf.spec.ts).
test('no SVG url() backdrop filter anywhere in the CSS', () => {
  assert.doesNotMatch(css, /backdrop-filter:[^;]*url\(/);
});

test('no rule touching the backdrop, blobs, grain or sheen adds a filter, blend mode or backdrop filter', () => {
  const backdropRules = RULES.filter((r) => /\.(liquid-backdrop|blob|grain|glass-sheen)\b/.test(r.selector));
  assert.ok(backdropRules.length >= 8, `found only ${backdropRules.length} backdrop/sheen rules`);
  for (const r of backdropRules) {
    assert.doesNotMatch(r.body, /(^|[\s;-])filter:/, `${r.selector} sets a filter`);
    assert.doesNotMatch(r.body, /mix-blend-mode|background-blend-mode/, `${r.selector} sets a blend mode`);
    assert.doesNotMatch(r.body, /backdrop-filter/, `${r.selector} sets a backdrop filter`);
  }
  assert.match(rule('.glass-sheen::before'), /var\(--glass-gloss\)/, 'gloss colour comes from the token the contrast tests check');
});

test('scrimmed and floating overlays get the opaque-ish overlay tint', () => {
  assert.match(rule('.glass-strong.glass-overlay'), /background-color:\s*var\(--glass-overlay\)/);
  // The @supports fallback must not undo it.
  const fallback = rulesFor('.glass-strong.glass-overlay', (ctx) => ctx.some((c) => c.startsWith('@supports not')));
  assert.equal(fallback.length, 1);
  assert.match(fallback[0].body, /var\(--glass-overlay\)/);
  assert.ok(alpha(':root', 'glass-overlay') >= 0.8, 'light overlays stay opaque-ish over the dark scrim');
});

test('reduced transparency and more contrast drop the see-through glass', () => {
  const media = inMedia(/\(prefers-reduced-transparency: reduce\)/);
  const block = RULES.filter((r) => media(r.context));
  assert.ok(block.length > 0, 'missing @media (prefers-reduced-transparency: reduce)');
  assert.ok(block.every((r) => r.context.some((c) => /\(prefers-contrast: more\)/.test(c))), 'same block also covers prefers-contrast: more');
  const glass = rulesFor('.glass', media);
  assert.ok(glass.some((r) => /background-color:\s*var\(--card\)/.test(r.body)), '.glass -> var(--card)');
  for (const sel of ['.glass-strong', '.glass-strong.glass-overlay']) {
    assert.ok(rulesFor(sel, media).some((r) => /background-color:\s*var\(--popover\)/.test(r.body)), `${sel} -> var(--popover)`);
  }
  const filters = rulesFor('.glass-strong', media).filter((r) => /backdrop-filter/.test(r.body));
  assert.ok(filters.some((r) => /-webkit-backdrop-filter:\s*none/.test(r.body) && /(^|[^-])backdrop-filter:\s*none/.test(r.body)));
  for (const sel of ['.liquid-backdrop .blob', '.liquid-backdrop .grain', '.glass-sheen::after']) {
    assert.ok(rulesFor(sel, media).some((r) => /display:\s*none/.test(r.body)), `${sel} hidden`);
  }
});

test('reduced transparency and more contrast give glass a visible 1px --input edge (not --border, ~1.2:1)', () => {
  const media = inMedia(/\(prefers-reduced-transparency: reduce\)/);
  for (const sel of ['.glass', '.glass-strong']) {
    const borders = rulesFor(sel, media).filter((r) => /border(-color)?:/.test(r.body));
    assert.ok(borders.length > 0, `${sel} has no fallback border`);
    for (const r of borders) {
      assert.match(r.body, /border:\s*1px solid var\(--input\)/, `${sel} fallback border`);
      assert.doesNotMatch(r.body, /var\(--border\)/, `${sel} fallback border must not be the faint --border`);
    }
  }
});

test('without backdrop-filter support, page glass falls back to the strong tint', () => {
  const fallback = rulesFor('.glass', (ctx) => ctx.some((c) => c.startsWith('@supports not')));
  assert.equal(fallback.length, 1, 'one @supports not rule for .glass');
  assert.deepEqual(selectorsOf(fallback[0]), ['.glass', '.glass-strong']);
  assert.match(fallback[0].body, /background-color:\s*var\(--glass-bg-strong\)/);
});

test('forced colours give glass a real 1px CanvasText border, no frost and no backdrop', () => {
  const media = inMedia(/\(forced-colors: active\)/);
  for (const sel of ['.glass', '.glass-strong']) {
    const rules = rulesFor(sel, media);
    assert.ok(rules.some((r) => /border:\s*1px solid CanvasText/.test(r.body)), `${sel} border`);
    assert.ok(rules.some((r) => /-webkit-backdrop-filter:\s*none/.test(r.body) && /(^|[^-])backdrop-filter:\s*none/.test(r.body)), `${sel} backdrop filter off`);
  }
  assert.ok(rulesFor('.liquid-backdrop', media).some((r) => /display:\s*none/.test(r.body)), '.liquid-backdrop hidden');
});

test('dark row hover is visible on near-black glass', () => {
  assert.ok(alpha('.dark', 'glass-hover') >= 0.06);
});

test('native select options use the opaque popover colours', () => {
  const body = rule('select option');
  assert.match(body, /background-color:\s*var\(--popover\)/);
  assert.match(body, /color:\s*var\(--popover-foreground\)/);
});

test('base select and checkbox fills are translucent, not --card', () => {
  assert.match(rule('select'), /background-color:\s*var\(--glass-control\)/);
  assert.match(rule('input[type="checkbox"]'), /background-color:\s*var\(--glass-control\)/);
});

// Component sources: the contrast tests model overlays as scrim + --glass-overlay, and the
// frame-rate budget assumes the only backdrop filters are the .glass ones.
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}
const SRC = sources(new URL('..', import.meta.url).pathname).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

/** Each string or template literal in a file that looks like a class list. */
function classLists(text: string): string[] {
  return [...text.matchAll(/(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2]).filter((s) => /\s/.test(s) || /^[\w:[\]/.-]+$/.test(s));
}

test('every overlay scrim is bg-scrim and every glass-strong panel is overlay, chrome or a sheen card', () => {
  for (const { path, text } of SRC) {
    for (const cls of classLists(text)) {
      const tokens = cls.split(/\s+/);
      if (tokens.includes('glass-strong')) {
        assert.ok(
          tokens.some((t) => t === 'glass-overlay' || t === 'glass-chrome' || t === 'glass-sheen'),
          `${path}: glass-strong without glass-overlay/glass-chrome/glass-sheen: "${cls}"`,
        );
      }
      if (tokens.includes('fixed') && tokens.includes('inset-0') && tokens.some((t) => /^bg-black\//.test(t))) {
        assert.fail(`${path}: full-screen scrim must use bg-scrim (modelled in contrast.test.ts): "${cls}"`);
      }
    }
  }
  const overlays = ['components/ui/dialog.tsx', 'components/ui/modal.tsx', 'components/ui/sheet.tsx', 'components/shared/Layout.tsx'];
  for (const file of overlays) {
    const src = SRC.find((s) => s.path.endsWith(file));
    assert.ok(src, `missing ${file}`);
    assert.match(src.text, /\bbg-scrim\b/, `${file} uses the scrim token`);
    assert.match(src.text, /\bglass-overlay\b/, `${file} uses the overlay tint`);
  }
});

test('no component adds blur, backdrop-blur or blend-mode utilities (each re-runs over the animated backdrop)', () => {
  for (const { path, text } of SRC) {
    for (const cls of classLists(text)) {
      for (const t of cls.split(/\s+/)) {
        const base = t.split(':').pop() ?? t;
        assert.doesNotMatch(base, /^(-?blur|backdrop-blur|mix-blend|bg-blend|backdrop-filter)(-|$)/, `${path}: "${t}"`);
      }
    }
    assert.doesNotMatch(text, /backdropFilter|mixBlendMode|WebkitBackdropFilter/, `${path}: inline backdrop filter or blend mode`);
    // Inline style `filter: '...'` or an SVG/JSX `filter="url(...)"`: inside a glass card the
    // moving highlight repaints it 15 times a second, re-running the filter each time.
    assert.doesNotMatch(text, /(?<![\w-])(Webkit)?[fF]ilter\s*[:=]\s*\{?\s*['"`]/, `${path}: inline filter`);
  }
});

// Solid red fills: dark --negative/--destructive are light (#FECACA), so the default white
// button text on them is ~1.45:1. They must carry the dark text contrast.test.ts checks.
test('every solid bg-negative / bg-destructive surface sets text-card or text-destructive-foreground', () => {
  const RED = /^bg-(negative|destructive)(\/\d+)?$/;
  const DARK_TEXT = new Set(['text-card', 'text-destructive-foreground']);
  let seen = 0;
  for (const { path, text } of SRC) {
    for (const cls of classLists(text)) {
      const bases = cls.split(/\s+/).map((t) => t.split(':').pop() ?? t);
      if (!bases.some((t) => RED.test(t))) continue;
      seen++;
      // The status dot is a bare colour fragment on an aria-hidden, empty span.
      if (path.endsWith('components/ui/status-badge.tsx') && cls === 'bg-negative') {
        assert.match(text, /<span aria-hidden="true" className=\{cn\('[^']*', c\.dot\)\} \/>/, 'status dot stays empty and aria-hidden');
        continue;
      }
      assert.ok(bases.some((t) => DARK_TEXT.has(t)), `${path}: "${cls}" needs text-card or text-destructive-foreground`);
    }
  }
  assert.ok(seen >= 5, `found only ${seen} solid red class lists; is the scan broken?`);
});

// StatCard's emphasis bar used to be drawn with before: utilities on the .glass-sheen element,
// so the fallbacks' `.glass-sheen::before { display: none }` hid it (and it replaced the gloss).
test('no file that renders .glass-sheen draws on ::before with before: utilities', () => {
  let checked = 0;
  for (const { path, text } of SRC) {
    if (!/\bglass-sheen\b/.test(text)) continue;
    checked++;
    // Raw text, not classLists(): an apostrophe in a comment can throw off its quote pairing.
    const hit = /(?<![\w:-])before:[\w[\]/.-]+/.exec(text);
    assert.equal(hit?.[0], undefined, `${path}: before: utility on a .glass-sheen file`);
  }
  assert.ok(checked >= 3, `only ${checked} .glass-sheen files scanned`);
  const stat = SRC.find((s) => s.path.endsWith('components/ui/stat-card.tsx'));
  assert.ok(stat, 'missing stat-card.tsx');
  assert.match(stat.text, /emphasis && <span aria-hidden="true" data-emphasis-bar=""[^>]*\bbg-brand\b/, 'emphasis bar is a child element');
});

// AC1: the Bitcoin orange in CoinIcon is the only lint exception the glass work added, and the
// brand-hex rule it is an exception to still exists.
test('lint exceptions in src are the known ones, and the brand-hex rule is intact', () => {
  const all = readdirSync(new URL('..', import.meta.url).pathname, { recursive: true })
    .map(String)
    .filter((p) => /\.(tsx?|css)$/.test(p));
  const found: string[] = [];
  for (const rel of all) {
    const text = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    for (const m of text.matchAll(/(?:\/\/|\/\*)\s*eslint-disable[\w-]*\s+([^\n*]*)/g)) found.push(`${rel.split('/').pop()}: ${m[1].trim()}`);
  }
  assert.deepEqual(found.sort(), [
    'CheckoutSettingsPage.tsx: no-restricted-syntax',
    'CheckoutSettingsPage.tsx: no-restricted-syntax -- print window: literal brand colours',
    'CoinIcon.tsx: no-restricted-syntax -- official Bitcoin logo orange; coin logos keep their exact brand colours',
  ]);
  const coin = readFileSync(new URL('../components/brand/CoinIcon.tsx', import.meta.url), 'utf8');
  assert.match(coin, /eslint-disable-next-line no-restricted-syntax -- [^\n]+\n\s*btc: \{/, 'the CoinIcon exception covers only the btc line');
  const config = readFileSync(new URL('../../eslint.config.js', import.meta.url), 'utf8');
  assert.match(config, /'no-restricted-syntax':\s*\[\s*'error'/);
  assert.ok(config.includes('#(F7931A|974F23|E8820C)/i]'), 'brand-hex selector still in eslint.config.js');
});

test('no leftovers from the removed refraction path', () => {
  for (const { path, text } of SRC) {
    assert.doesNotMatch(text, /\bglass-lens\b|feDisplacementMap|glass-refraction/, path);
  }
  assert.doesNotMatch(css, /glass-lens/);
});

// Signed-in pages stack ~6 backdrop-filter surfaces over the backdrop; a moving backdrop makes
// every one of them re-blur each frame (measured: 60 fps with animations paused, ~20 fps under
// load with the blobs drifting). So the app shell uses the still variant; only the auth pages
// (one glass card) keep the drift. The "fluid" feel comes from the .glass-sheen highlight.
test('the still backdrop variant stops the blobs (same shapes, no animation, no layer promotion)', () => {
  const body = rule('.liquid-backdrop-still .blob');
  assert.match(body, /animation:\s*none/);
  assert.match(body, /will-change:\s*auto/);
  assert.doesNotMatch(body, /\b(width|height|left|right|top|bottom|background)\s*:/, 'shapes come from the shared .blob-N rules');
  // No other rule (outside media) re-enables an animation on the still variant.
  for (const r of RULES.filter((x) => /\.liquid-backdrop-still\b/.test(x.selector) && !x.context.some((c) => c.startsWith('@media')))) {
    const anim = /animation(?:-name)?:\s*([^;]+)/.exec(r.body);
    if (anim) assert.match(anim[1].trim(), /^none$/, `${r.selector} { ${anim[0]} }`);
  }
});

// Each step of the highlight damages its whole card, so the card's backdrop blur re-runs.
// Continuous (60 Hz) updates over 10 sheen cards cost up to half the frames at 2x (measured:
// /dashboard 30-50 fps running, 60 fps paused, 42-60 fps at 15 updates/s). The sweep is
// slow enough (about 50px/s) that 15 updates/s still reads as smooth motion.
test('the highlight updates at most 15 times a second (steps timing)', () => {
  const m = /animation:\s*glass-flow\s+([\d.]+)s\s+steps\((\d+)\)/.exec(rule('.glass-sheen::after'));
  assert.ok(m, 'glass-flow uses steps(N) timing');
  // `alternate` runs the keyframes once per duration; there are two keyframe segments.
  const hz = Number(m[2]) / (Number(m[1]) / 2);
  assert.ok(hz <= 15 && hz >= 8, `highlight updates ${hz.toFixed(1)} times a second, want 8-15`);
});

// A scrimmed overlay (dialog, modal, sheet) blurs the page under it, so the page's moving
// highlights become its backdrop and it re-blurs every frame (measured: /wallet + Send dialog
// 31-37 fps with them running, 60 fps with them paused). Pause them while a scrim is open.
test('page highlights pause while a scrimmed overlay is open', () => {
  const hits = rulesFor('body:has(.bg-scrim) .glass-sheen::after', outsideMedia);
  assert.equal(hits.length, 1, 'missing body:has(.bg-scrim) .glass-sheen::after');
  assert.match(hits[0].body, /animation-play-state:\s*paused/);
});

test('the app shell renders the still backdrop and only AuthShell renders the drifting one', () => {
  const backdrop = SRC.find((s) => s.path.endsWith('components/brand/LiquidBackdrop.tsx'));
  assert.ok(backdrop, 'missing LiquidBackdrop.tsx');
  assert.match(backdrop.text, /liquid-backdrop-still/, 'LiquidBackdrop maps the still variant to the CSS class');
  const uses = SRC.flatMap(({ path, text }) => [...text.matchAll(/<LiquidBackdrop\b([^>]*)\/>/g)].map((m) => ({ path, props: m[1] })));
  const layout = uses.filter((u) => u.path.endsWith('components/shared/Layout.tsx'));
  assert.equal(layout.length, 1, 'Layout renders one LiquidBackdrop');
  assert.match(layout[0].props, /variant="still"/, 'Layout backdrop is still');
  for (const u of uses) {
    if (/variant="drift"/.test(u.props)) assert.ok(u.path.endsWith('components/brand/AuthShell.tsx'), `${u.path}: drifting backdrop outside the auth pages`);
  }
  assert.ok(uses.some((u) => u.path.endsWith('components/brand/AuthShell.tsx') && /variant="drift"/.test(u.props)), 'AuthShell keeps the drift');
});

test('dark mode removes the grain layer (display: none, so it is not painted at all)', () => {
  const rules = rulesFor('.dark .liquid-backdrop .grain', outsideMedia);
  assert.ok(rules.some((r) => /display:\s*none/.test(r.body)), '.dark .liquid-backdrop .grain { display: none }');
});
