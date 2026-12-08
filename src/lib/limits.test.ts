import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLimitCount, formatLimitUsd } from './limits.ts';

test('limit amounts keep their cents and say when there is no limit', () => {
  assert.equal(formatLimitUsd('5000.00'), '$5,000.00');
  assert.equal(formatLimitUsd('120.50'), '$120.50');
  assert.equal(formatLimitUsd('0.00'), '$0.00');
  assert.equal(formatLimitUsd(null), 'No limit');
  assert.equal(formatLimitUsd('not-a-number'), '—');
});

test('limit counts', () => {
  assert.equal(formatLimitCount(1200), '1,200');
  assert.equal(formatLimitCount(0), '0');
  assert.equal(formatLimitCount(null), 'No limit');
});
