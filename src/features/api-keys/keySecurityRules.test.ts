import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIPList, expiryToISO, isoToDateInput } from './keySecurityRules.ts';

test('allowed IPs: one per line, commas or spaces, no duplicates or blanks', () => {
  assert.deepEqual(parseIPList(' 203.0.113.7\n\n198.51.100.0/24, 203.0.113.7  2001:db8::1 '), ['203.0.113.7', '198.51.100.0/24', '2001:db8::1']);
  assert.deepEqual(parseIPList('   \n'), []);
});

test('expiry: a date is the end of that day in UTC; anything else is no expiry', () => {
  assert.equal(expiryToISO('2027-03-01'), '2027-03-01T23:59:59Z');
  assert.equal(expiryToISO(''), null);
  assert.equal(expiryToISO('03/01/2027'), null);
  assert.equal(isoToDateInput('2027-03-01T23:59:59Z'), '2027-03-01');
  assert.equal(isoToDateInput(undefined), '');
});
