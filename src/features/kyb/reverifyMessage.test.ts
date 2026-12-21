import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reverifyMessage, reverifyStatusCard } from './reverifyMessage.ts';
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

test('a reason of only a full stop is left out, not shown as ": ."', () => {
  const m = reverifyMessage({ ...base, reverification: { requested_at: at, reason: '.', mode: 'grace', deadline: '2027-01-02T10:00:00Z', live_active: true } });
  assert.match(m?.text ?? '', /^BitSpenda needs you to verify your business again\. Live payments stay on until/);
});

test('status card: says verification is needed again, not "pending"', () => {
  assert.equal(reverifyStatusCard(base), null);
  const c = reverifyStatusCard({ ...base, reverification: { requested_at: at, reason: 'Approved without documents.', mode: 'grace', deadline: '2027-01-02T10:00:00Z', live_active: true } });
  assert.equal(c?.title, 'Verification needed again');
  assert.match(c?.text ?? '', /again: Approved without documents\. Live payments stay on until .+\. Start with Your identity below\.$/);
  const paused = reverifyStatusCard({ ...base, status: 'submitted', reverification: { requested_at: at, reason: 'x', mode: 'pause', live_active: false } });
  assert.equal(paused?.title, 'Re-verification under review');
  assert.match(paused?.text ?? '', /paused until you are verified again/);
});

test('submitted: thanks the business', () => {
  const m = reverifyMessage({ ...base, status: 'submitted', reverification: { requested_at: at, reason: 'x', mode: 'pause', live_active: false } });
  assert.match(m?.text ?? '', /we're reviewing/);
  assert.equal(m?.action, 'See verification');
});
