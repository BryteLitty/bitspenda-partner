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

test('networkOptions: every provider network for the coin, only the enabled ones selectable', () => {
  const usdt = networkOptions('USDT', ['trc20', 'bep20', 'base']);
  assert.deepEqual(usdt.filter((o) => !o.disabled).map((o) => o.value), ['trc20', 'bep20']);
  assert.deepEqual(usdt.filter((o) => o.disabled).map((o) => o.value), ['ethereum', 'polygon', 'solana', 'arbitrum', 'optimism', 'plasma']);
  assert.equal(usdt.find((o) => o.value === 'polygon')?.label, 'Polygon (not available yet)');
  const usdc = networkOptions('USDC', ['trc20', 'bep20', 'base']);
  assert.deepEqual(usdc.filter((o) => !o.disabled).map((o) => o.value), ['bep20', 'base']);
  // Tron carries USDT only and Base USDC only: never offered for the other coin.
  assert.equal(usdc.some((o) => o.value === 'trc20'), false);
  assert.equal(usdt.some((o) => o.value === 'base'), false);
  // A network becomes selectable as soon as the API returns it.
  assert.equal(networkOptions('USDC', ['base', 'solana']).find((o) => o.value === 'solana')?.disabled, false);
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
