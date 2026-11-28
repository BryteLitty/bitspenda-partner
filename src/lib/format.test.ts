import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUsd, formatSats, formatCurrency, formatPercent, formatNumber, formatDate, formatDateTime,
  formatRelative, humanizeEnum, satsToUsd, parseDate, isValidAmountInput, toNumber, calendarDaysBetween,
} from './format.ts';

test('formatUsd', () => {
  assert.equal(formatUsd(1268.48), '$1,268.48');
  assert.equal(formatUsd('20527.08'), '$20,527.08');
  assert.equal(formatUsd(20527), '$20,527.00');
  assert.equal(formatUsd(0), '$0.00');
  assert.equal(formatUsd(0.001), '<$0.01');
  assert.equal(formatUsd(-42.5), '-$42.50');
  assert.equal(formatUsd(42.5, { signed: true }), '+$42.50');
  assert.equal(formatUsd(4000, { compact: true }), '$4K');
  assert.equal(formatUsd(999, { compact: true }), '$999');
  assert.equal(formatUsd(0, { compact: true }), '$0');
  assert.equal(formatUsd(null), '—');
  assert.equal(formatUsd('abc'), '—');
  assert.equal(formatUsd(''), '—');
});

test('formatSats', () => {
  assert.equal(formatSats(4823117), '4,823,117 sats');
  assert.equal(formatSats(120000, { compact: true }), '120K sats');
  assert.equal(formatSats(999950, { compact: true }), '1M sats');
  assert.equal(formatSats(1250000, { compact: true }), '1.3M sats');
  assert.equal(formatSats(9999, { compact: true }), '9,999 sats');
  assert.equal(formatSats(0), '0 sats');
  assert.equal(formatSats(1234, { unit: false }), '1,234');
  assert.equal(formatSats(undefined), '—');
});

test('formatCurrency', () => {
  assert.equal(formatCurrency('1845.99', 'ngn'), 'NGN 1,845.99');
  assert.equal(formatCurrency(12, 'USD'), '$12.00');
  assert.equal(formatCurrency(12, ''), '12.00');
  assert.equal(formatCurrency(null, 'GHS'), '—');
  assert.equal(formatCurrency(50000, 'UGX'), 'UGX 50,000');
});

test('formatPercent and formatNumber', () => {
  assert.equal(formatPercent(0.583), '58.3%');
  assert.equal(formatPercent(0.58), '58%');
  assert.equal(formatPercent(0.125), '12.5%');
  assert.equal(formatPercent('1.5', { fromPercent: true }), '1.5%');
  assert.equal(formatPercent(1, { fromPercent: true }), '1%');
  assert.equal(formatPercent(0.5, { digits: 2 }), '50.00%');
  assert.equal(formatNumber(1234567), '1,234,567');
  assert.equal(formatNumber('12.4', 2), '12.40');
});

test('satsToUsd returns null without a usable rate', () => {
  assert.equal(satsToUsd(100_000_000, 96421.55), 96421.55);
  assert.equal(satsToUsd(100_000_000, 0), null);
  assert.equal(satsToUsd(100_000_000, undefined), null);
  assert.equal(satsToUsd(null, 100), null);
});

test('dates', () => {
  assert.equal(formatDate('2026-11-28T14:04:00'), 'Nov 28, 2026');
  assert.equal(formatDateTime('2026-11-28T15:04:59'), 'Nov 28, 2026, 3:04 PM');
  assert.equal(formatDate(null), '—');
  assert.equal(formatDate('not a date'), '—');
  // Date-only strings stay on the same calendar day in every time zone.
  const d = parseDate('2024-03-01');
  assert.ok(d);
  assert.equal(d.getDate(), 1);
  assert.equal(d.getMonth(), 2);
  assert.equal(formatDate('2024-03-01'), 'Mar 1, 2024');
});

test('formatRelative uses calendar days, not 24-hour blocks', () => {
  const now = new Date(2026, 10, 28, 8, 0);
  assert.equal(formatRelative(new Date(2026, 10, 27, 23, 0), now), 'Yesterday, 11:00 PM');
  assert.equal(formatRelative(new Date(2026, 10, 28, 0, 5), now), 'Today, 12:05 AM');
  assert.equal(formatRelative(new Date(2026, 10, 25, 9, 0), now), '3 days ago');
  assert.equal(formatRelative(new Date(2026, 10, 2, 9, 0), now), 'Nov 2, 2026');
  assert.equal(calendarDaysBetween(new Date(2026, 2, 9, 1), new Date(2026, 2, 7, 23)), 2);
});

test('humanizeEnum', () => {
  assert.equal(humanizeEnum('awaiting_payment'), 'Awaiting payment');
  assert.equal(humanizeEnum('settlement_failed'), 'Settlement failed');
  assert.equal(humanizeEnum('PAID'), 'Paid');
  assert.equal(humanizeEnum(''), '—');
});

test('amount input validation', () => {
  assert.ok(isValidAmountInput('100'));
  assert.ok(isValidAmountInput('100.5'));
  assert.ok(isValidAmountInput('100.50'));
  assert.ok(isValidAmountInput('.5'));
  assert.ok(isValidAmountInput(''));
  assert.ok(!isValidAmountInput('1e3'));
  assert.ok(!isValidAmountInput('100.505'));
  assert.ok(!isValidAmountInput('-1'));
  assert.ok(!isValidAmountInput('1,000'));
});

test('toNumber', () => {
  assert.equal(toNumber('1,234.5'), 1234.5);
  assert.equal(toNumber('NaN'), null);
  assert.equal(toNumber(Infinity), null);
});
