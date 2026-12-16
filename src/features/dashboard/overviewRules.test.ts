import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attentionTotal, minorToMajor, plural } from './overviewRules.ts';

test('minor units: two decimals except currencies without them', () => {
  assert.equal(minorToMajor(1550, 'GHS'), 15.5);
  assert.equal(minorToMajor(1000, 'kes'), 10);
  assert.equal(minorToMajor(5000, 'UGX'), 5000);
  assert.equal(minorToMajor(700, 'XOF'), 700);
});

test('attention total ignores empty lists', () => {
  assert.equal(attentionTotal([{ count: 2 }, { count: 0 }, { count: 1 }]), 3);
  assert.equal(attentionTotal([]), 0);
});

test('plural', () => {
  assert.equal(plural(1, 'failed payout', 'failed payouts'), '1 failed payout');
  assert.equal(plural(4, 'failed payout', 'failed payouts'), '4 failed payouts');
});
