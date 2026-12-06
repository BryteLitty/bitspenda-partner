import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORTED_COUNTRIES } from './constants.ts';
import { toPayoutAccountNumber, validatePayoutDetails } from './utils.ts';

const country = (code: string) => {
  const found = SUPPORTED_COUNTRIES.find((c) => c.code === code);
  assert.ok(found, `${code} is supported`);
  return found;
};

test('Rwanda and Gambia are payout countries with their networks', () => {
  assert.deepEqual(country('RW').networks, ['mtn', 'airtel']);
  assert.equal(country('RW').currency, 'RWF');
  assert.deepEqual(country('GM').networks, ['afrimoney', 'qmoney']);
  assert.equal(country('GM').currency, 'GMD');
});

test('Rwanda and Gambia numbers are sent in international form', () => {
  assert.equal(toPayoutAccountNumber(country('RW'), '0795452025'), '+250795452025');
  assert.equal(toPayoutAccountNumber(country('GM'), '7123456'), '+2207123456');
});

test("Côte d'Ivoire numbers keep their leading 0 after 225, as the storefront sends them", () => {
  assert.equal(toPayoutAccountNumber(country('CI'), '0171933556'), '2250171933556');
  assert.deepEqual(country('CI').networks, ['orange', 'mtn', 'moov']);
  const ci = country('CI');
  assert.equal(validatePayoutDetails('1000', '0771933556', 'Kouame Yao', '', 'orange', ci), null);
  assert.match(validatePayoutDetails('1000', '0971933556', 'Kouame Yao', '', 'orange', ci) ?? '', /Orange, MTN or Moov/);
  assert.match(validatePayoutDetails('3000000', '0771933556', 'Kouame Yao', '', 'orange', ci) ?? '', /Maximum/);
});

test('countries without a dial code are sent as typed', () => {
  assert.equal(toPayoutAccountNumber(country('GH'), '0241234567'), '0241234567');
  assert.equal(toPayoutAccountNumber(country('UG'), '0771234567'), '0771234567');
});

test('Rwanda accepts MTN and Airtel numbers only', () => {
  const rw = country('RW');
  const check = (number: string) => validatePayoutDetails('1000', number, 'Raymond Tetteh', '', 'mtn', rw);
  assert.equal(check('0795452025'), null);
  assert.equal(check('0725452025'), null);
  assert.match(check('0745452025') ?? '', /Rwanda MTN or Airtel/);
});

test('Gambia needs a 7-digit number and Bitnob limits', () => {
  const gm = country('GM');
  assert.equal(validatePayoutDetails('500', '7123456', 'Awa Jallow', '', 'qmoney', gm), null);
  assert.match(validatePayoutDetails('500', '1234567', 'Awa Jallow', '', 'qmoney', gm) ?? '', /Gambia/);
  assert.match(validatePayoutDetails('5', '7123456', 'Awa Jallow', '', 'qmoney', gm) ?? '', /Minimum/);
  assert.match(validatePayoutDetails('60000', '7123456', 'Awa Jallow', '', 'qmoney', gm) ?? '', /Maximum/);
});
