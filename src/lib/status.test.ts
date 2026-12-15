import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusTone, statusLabel } from './status.ts';

test('maps known statuses to tones', () => {
  assert.equal(statusTone('completed'), 'positive');
  assert.equal(statusTone('PAID'), 'positive');
  assert.equal(statusTone('failed'), 'negative');
  assert.equal(statusTone('awaiting_payment'), 'warning');
  assert.equal(statusTone('processing'), 'info');
  assert.equal(statusTone('expired'), 'neutral');
});

test('unknown or missing statuses are neutral and still readable', () => {
  assert.equal(statusTone('brand_new_state'), 'neutral');
  assert.equal(statusTone(undefined), 'neutral');
  assert.equal(statusLabel('brand_new_state'), 'Brand new state');
  assert.equal(statusLabel(undefined), 'Unknown');
});

test('labels', () => {
  assert.equal(statusLabel('awaiting_payment'), 'Awaiting payment');
  assert.equal(statusLabel('settlement_failed'), 'Settlement failed');
  assert.equal(statusLabel('submitted'), 'In review');
});

test('deposit-funded payout statuses read clearly', () => {
  assert.equal(statusTone('awaiting_deposit'), 'warning');
  assert.equal(statusLabel('awaiting_deposit'), 'Awaiting deposit');
  assert.equal(statusTone('initiated'), 'info');
  assert.equal(statusLabel('expired'), 'Expired');
});

test('webhook delivery states', () => {
  assert.equal(statusTone('delivered'), 'positive');
  assert.equal(statusTone('retrying'), 'warning');
  assert.equal(statusTone('failed'), 'negative');
  assert.equal(statusLabel('retrying'), 'Retrying');
});
