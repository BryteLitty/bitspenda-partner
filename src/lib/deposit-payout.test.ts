import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainCarries, defaultChainFor, depositChainLabel, depositCreditLabel, depositNetworkWarning } from './deposit-payout.ts';

test('USDC is only offered on BSC; USDT on both networks', () => {
  assert.equal(chainCarries('TRON', 'USDT'), true);
  assert.equal(chainCarries('TRON', 'USDC'), false);
  assert.equal(chainCarries('BSC', 'USDC'), true);
  assert.equal(defaultChainFor('USDT'), 'TRON');
  assert.equal(defaultChainFor('USDC'), 'BSC');
});

test('network labels accept the names the API answers with', () => {
  assert.equal(depositChainLabel('tron'), 'TRON (TRC-20)');
  assert.equal(depositChainLabel('TRC20'), 'TRON (TRC-20)');
  assert.equal(depositChainLabel('bsc'), 'BSC (BEP-20)');
  assert.equal(depositChainLabel('BEP20'), 'BSC (BEP-20)');
  assert.equal(depositChainLabel('polygon'), 'POLYGON');
  assert.equal(depositChainLabel(undefined), '—');
});

test('the network warning names the one coin and network', () => {
  assert.equal(depositNetworkWarning('USDT', 'tron'), 'Send only USDT on TRON (TRC-20) to this address. Any other coin or network is lost.');
});

test('deposit credits read as what happened to the money', () => {
  assert.equal(depositCreditLabel({ status: 'credited', kind: 'expired' }), 'Credited from expired payout');
  assert.equal(depositCreditLabel({ status: 'reversed', kind: 'expired' }), 'Refund reversed — payout completed');
  assert.equal(depositCreditLabel({ status: 'credited', kind: 'overpaid' }), 'Overpayment credited');
  assert.equal(depositCreditLabel({ status: 'manual_review', kind: 'late' }), 'Being checked by our team');
  assert.equal(depositCreditLabel({ status: 'something_new', kind: 'expired' }), 'Deposit refund');
});

test('depositPayoutAssets: the coins switched on for paying on-chain', async () => {
  const { depositPayoutAssets } = await import('./deposit-payout.ts');
  assert.deepEqual(depositPayoutAssets([{ asset: 'USDT', deposit_payout_enabled: true }, { asset: 'USDC', deposit_payout_enabled: false }]), ['USDT']);
  assert.deepEqual(depositPayoutAssets([{ asset: 'USDT', deposit_payout_enabled: false }, { asset: 'USDC', deposit_payout_enabled: true }]), ['USDC']);
  assert.deepEqual(depositPayoutAssets([{ asset: 'USDT', deposit_payout_enabled: false }, { asset: 'USDC', deposit_payout_enabled: false }]), []);
  // An older API without the flag: both stay on, and the quote's answer decides.
  assert.deepEqual(depositPayoutAssets([{ asset: 'USDT' }, { asset: 'USDC' }]), ['USDT', 'USDC']);
  assert.deepEqual(depositPayoutAssets([]), []);
});
