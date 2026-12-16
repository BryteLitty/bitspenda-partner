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
