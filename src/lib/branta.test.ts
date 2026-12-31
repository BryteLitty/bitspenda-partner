import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depositQRValue } from './branta.ts';

const branta = { qr: { USDT: 'tron:TQ?token=x&branta_id=a&branta_secret=b' } };

test("depositQRValue: Branta's QR for the coin", () => {
  assert.equal(depositQRValue('TQ', 'usdt', branta), branta.qr.USDT);
});

test('depositQRValue: falls back to the address', () => {
  assert.equal(depositQRValue('TQ', 'USDC', branta), 'TQ');
  assert.equal(depositQRValue('TQ', 'USDT', undefined), 'TQ');
  assert.equal(depositQRValue(undefined, 'USDT', null), '');
});
