import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitsLine, nextStep } from './levels.ts';
import type { TenantLimits } from '../../types/limits.ts';

const lim = (daily: string | null, per: string | null, source = 'verification_level_1'): TenantLimits => ({
  window: 'rolling_24h',
  source,
  as_of: '',
  limits: { daily_amount_usd: daily, per_transaction_usd: per, daily_count: null },
  used: { amount_usd: '0.00', count: 0 },
  remaining: { amount_usd: daily, count: null },
});

test('limits line follows the level defaults or a custom limit', () => {
  assert.equal(limitsLine(lim('500.00', '100.00')), 'Your limits now: $500 a day, $100 per payment.');
  assert.equal(limitsLine(lim('50000.00', null, 'tenant')), 'Your limits, set by BitSpenda: $50,000 a day.');
  assert.equal(limitsLine(lim(null, null)), 'Your account has no payout limits.');
  assert.equal(limitsLine(null), null);
});

test('next step points to identity first, then business', () => {
  assert.match(nextStep(0) ?? '', /identity/);
  assert.match(nextStep(1) ?? '', /business/);
  assert.equal(nextStep(2), null);
});
