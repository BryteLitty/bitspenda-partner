import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payoutCountries } from './markets.ts';
import type { Market } from '../../api/markets.ts';

const m = (country: string, currency: string, method: string, min: string | null = null, max: string | null = null, direction = 'payout'): Market =>
  ({ direction, country, currency, method, decimals: 2, min_amount: min, max_amount: max });

test('offers only the countries the tenant has a payout market for, in display order', () => {
  const list = payoutCountries([m('KE', 'KES', 'mobile_money'), m('GH', 'GHS', 'mobile_money')]);
  assert.deepEqual(list.map((c) => c.code), ['GH', 'KE']);
});

test('takes the limits from the market, keeping the built-in ones when the market has none', () => {
  const [gh] = payoutCountries([m('GH', 'GHS', 'mobile_money', '5.00', '2500.50')]);
  assert.equal(gh.minAmount, 5);
  assert.equal(gh.maxAmount, 2500.5);
  const [ng] = payoutCountries([m('NG', 'NGN', 'bank')]);
  assert.equal(ng.minAmount, 1000);
  assert.equal(ng.maxAmount, 2000000);
});

test('leaves out collections, other methods, other currencies and countries the form cannot fill in', () => {
  const list = payoutCountries([
    m('GH', 'GHS', 'mobile_money', null, null, 'collection'),
    m('GH', 'GHS', 'bank'),
    m('KE', 'USD', 'mobile_money'),
    m('ZZ', 'ZZZ', 'mobile_money'),
  ]);
  assert.deepEqual(list, []);
});
