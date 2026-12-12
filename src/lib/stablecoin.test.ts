import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareDecimals, formatStablecoin, ghanaPhone, isPositiveDecimal, networkLabel, networkOptions, networksForAsset } from './stablecoin.ts';

test('networksForAsset: only the networks that carry the asset', () => {
  assert.deepEqual(networksForAsset('USDT'), ['trc20', 'bep20']);
  assert.deepEqual(networksForAsset('USDC'), ['bep20', 'base']);
  assert.deepEqual(networksForAsset('USDT', ['base', 'bep20']), ['bep20']);
  assert.deepEqual(networksForAsset('USDC', ['trc20']), []);
  assert.deepEqual(networksForAsset('DAI'), []);
});

test('networkOptions: every provider network for the coin, those of the API first', () => {
  const values = (asset: string, enabled?: string[]) => networkOptions(asset, enabled).map((o) => o.value);
  assert.deepEqual(values('USDT', ['trc20', 'bep20', 'base']), ['trc20', 'bep20', 'ethereum', 'polygon', 'solana', 'arbitrum', 'optimism', 'plasma']);
  assert.deepEqual(values('USDC', ['trc20', 'bep20', 'base']), ['bep20', 'base', 'ethereum', 'polygon', 'solana', 'arbitrum', 'optimism', 'plasma']);
  // Tron carries USDT only and Base USDC only: never offered for the other coin.
  assert.equal(values('USDC').includes('trc20'), false);
  assert.equal(values('USDT').includes('base'), false);
  assert.equal(networkOptions('USDT').find((o) => o.value === 'polygon')?.label, 'Polygon');
  assert.deepEqual(values('DAI'), []);
});

test('networkLabel', () => {
  assert.equal(networkLabel('trc20'), 'Tron (TRC-20)');
  assert.equal(networkLabel('bep20'), 'BNB Smart Chain (BEP-20)');
  assert.equal(networkLabel('base'), 'Base');
  assert.equal(networkLabel('plasma'), 'Plasma');
  assert.equal(networkLabel('newnet'), 'NEWNET');
});

test('compareDecimals is exact, with no float rounding', () => {
  assert.equal(compareDecimals('10.5', '10.500000'), 0);
  assert.equal(compareDecimals('10.500001', '10.5'), 1);
  assert.equal(compareDecimals('9.999999', '10'), -1);
  assert.equal(compareDecimals('0.1', '0.3'), -1);
  // 0.1 + 0.2 !== 0.3 in floats; as strings the values are what they say.
  assert.equal(compareDecimals('0.30000000000000004', '0.3'), 1);
  assert.equal(compareDecimals('900719925474099.300001', '900719925474099.300000'), 1);
  assert.equal(compareDecimals('007', '7.0'), 0);
  assert.equal(compareDecimals('', '1'), null);
  assert.equal(compareDecimals('1.', '1'), null);
  assert.equal(compareDecimals('-1', '1'), null);
  assert.equal(compareDecimals('1e3', '1'), null);
});

test('isPositiveDecimal', () => {
  assert.equal(isPositiveDecimal('0.000001'), true);
  assert.equal(isPositiveDecimal('0'), false);
  assert.equal(isPositiveDecimal('0.000000'), false);
  assert.equal(isPositiveDecimal(''), false);
  assert.equal(isPositiveDecimal('abc'), false);
});

test('formatStablecoin keeps every significant decimal', () => {
  assert.equal(formatStablecoin('12.500000'), '12.50');
  assert.equal(formatStablecoin('12.500000', 'USDT'), '12.50 USDT');
  assert.equal(formatStablecoin('1234567.123456', 'USDC'), '1,234,567.123456 USDC');
  assert.equal(formatStablecoin('0.000000'), '0.00');
  assert.equal(formatStablecoin('10'), '10.00');
  assert.equal(formatStablecoin('0.000001'), '0.000001');
  assert.equal(formatStablecoin('0012.3'), '12.30');
  assert.equal(formatStablecoin(undefined), '—');
  assert.equal(formatStablecoin('abc'), '—');
});

test('ghanaPhone: international form from local or international input', () => {
  assert.equal(ghanaPhone('0241234567'), '+233241234567');
  assert.equal(ghanaPhone('+233241234567'), '+233241234567');
  assert.equal(ghanaPhone('024 123 4567'), '+233241234567');
  assert.equal(ghanaPhone('+233 24-123-4567'), '+233241234567');
  assert.equal(ghanaPhone('241234567'), null);
  assert.equal(ghanaPhone('233241234567'), null);
  assert.equal(ghanaPhone('+2330241234567'), null);
  assert.equal(ghanaPhone('+234801234567'), null);
  assert.equal(ghanaPhone('024123456'), null);
  assert.equal(ghanaPhone(''), null);
});

test('activityLabel: names each balance movement, a payout hold as the payout', async () => {
  const { activityLabel } = await import('./stablecoin.ts');
  assert.equal(activityLabel({ type: 'deposit_credit' }), 'Deposit');
  assert.equal(activityLabel({ type: 'payout_refund_credit', payout_id: 'po_1' }), 'Credited from expired payout');
  assert.equal(activityLabel({ type: 'payout_refund_reversal', payout_id: 'po_1' }), 'Refund reversed — payout completed');
  assert.equal(activityLabel({ type: 'withdrawal_reserve', payout_id: null }), 'Withdrawal');
  assert.equal(activityLabel({ type: 'withdrawal_reserve', payout_id: 'po_2' }), 'Payout paid from balance');
  assert.equal(activityLabel({ type: 'withdrawal_release', payout_id: 'po_2' }), 'Payout returned to balance');
  assert.equal(activityLabel({ type: 'withdrawal_release' }), 'Withdrawal returned');
  assert.equal(activityLabel({ type: 'something_new' }), 'Something new');
  assert.equal(activityLabel({ type: '' }), 'Balance change');
});

test('mobilePhone: Kenya and Uganda numbers in international form, Ghana as before', async () => {
  const { mobilePhone } = await import('./stablecoin.ts');
  assert.equal(mobilePhone('KE', '0712 345 678'), '+254712345678');
  assert.equal(mobilePhone('KE', '+254712345678'), '+254712345678');
  assert.equal(mobilePhone('KE', '0110-123-456'), '+254110123456');
  assert.equal(mobilePhone('UG', '0772 123 456'), '+256772123456');
  assert.equal(mobilePhone('UG', '+256 772 123 456'), '+256772123456');
  assert.equal(mobilePhone('GH', '024 123 4567'), '+233241234567');
  for (const [country, bad] of [['KE', '+256772123456'], ['KE', '712345678'], ['KE', '07123456789'], ['KE', '+2540712345678'], ['UG', '+254712345678'], ['NG', '08012345678'], ['KE', '024 123 4567'], ['KE', '0120 123 456'], ['UG', '0312 345 678']]) {
    assert.equal(mobilePhone(country, bad), null, `${country} ${bad}`);
  }
});
