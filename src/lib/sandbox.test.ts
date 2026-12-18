import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IS_SANDBOX, passFromHash } from './sandbox.ts';

test('reads the pass from the URL fragment', () => {
  assert.equal(passFromHash('#pass=v1.abc.def'), 'v1.abc.def');
  assert.equal(passFromHash('pass=v1.a%2Bb.c'), 'v1.a+b.c');
});

test('refuses a missing, empty or oversized pass', () => {
  assert.equal(passFromHash(''), null);
  assert.equal(passFromHash('#other=1'), null);
  assert.equal(passFromHash('#pass='), null);
  assert.equal(passFromHash('#pass=' + 'x'.repeat(4097)), null);
});

test('a build without VITE_SANDBOX is live', () => {
  assert.equal(IS_SANDBOX, false);
});

test('reads build settings by name, never the whole import.meta.env object', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('./sandbox.ts', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  // A bare `import.meta.env` (not followed by `.VITE_…`) makes Vite inline every VITE_* variable.
  assert.doesNotMatch(source, /import\.meta(\s+as\s+[^)]*\))?\.env(?!\.VITE_)/);
  assert.doesNotMatch(source, /\(import\.meta\b[^.]/);
});
