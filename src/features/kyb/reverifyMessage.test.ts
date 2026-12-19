import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reverifyMessage } from './reverifyMessage.ts';
import type { KYBStatusResponse } from '../../types/kyb.ts';

const base: KYBStatusResponse = { status: 'pending', can_transact: true };
const at = '2026-12-19T10:00:00Z';

test('no message without a re-verification request', () => {
  assert.equal(reverifyMessage(base), null);
});

test('grace: gives the reason and the deadline', () => {
  const m = reverifyMessage({ ...base, reverification: { requested_at: at, reason: 'Approved without documents.', mode: 'grace', deadline: '2027-01-02T10:00:00Z', live_active: true } });
  assert.match(m?.text ?? '', /Approved without documents\./);
  assert.match(m?.text ?? '', /Live payments stay on until/);
  assert.equal(m?.action, 'Verify now');
});

test('pause: says live payments are paused', () => {
  const m = reverifyMessage({ ...base, can_transact: false, reverification: { requested_at: at, reason: 'Suspected misuse.', mode: 'pause', live_active: false } });
  assert.match(m?.text ?? '', /Live payments are paused until you do\./);
});

test('submitted: thanks the business', () => {
  const m = reverifyMessage({ ...base, status: 'submitted', reverification: { requested_at: at, reason: 'x', mode: 'pause', live_active: false } });
  assert.match(m?.text ?? '', /we're reviewing/);
  assert.equal(m?.action, 'See verification');
});
