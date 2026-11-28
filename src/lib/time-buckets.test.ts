import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucketByLocalDay } from './time-buckets.ts';

const now = new Date(2026, 10, 28, 8, 0); // Sat Nov 28 2026, 08:00 local

test('buckets by calendar day around midnight', () => {
  const items = [
    { at: new Date(2026, 10, 27, 23, 59), v: 10 }, // yesterday, though < 24h ago
    { at: new Date(2026, 10, 28, 0, 1), v: 5 }, // today
    { at: new Date(2026, 10, 22, 12, 0), v: 7 }, // 6 days ago: first bucket
    { at: new Date(2026, 10, 21, 12, 0), v: 99 }, // 7 days ago: outside
    { at: new Date(2026, 10, 29, 1, 0), v: 99 }, // future: ignored
  ];
  const b = bucketByLocalDay(items, 7, (i) => i.at, (i) => i.v, now);
  assert.equal(b.length, 7);
  assert.equal(b[6].total, 5);
  assert.equal(b[6].count, 1);
  assert.equal(b[5].total, 10);
  assert.equal(b[0].total, 7);
  assert.equal(b[6].label, 'Sat');
  assert.equal(b.reduce((s, x) => s + x.count, 0), 3);
});

test('ignores invalid dates and non-finite values', () => {
  const items = [{ at: 'nope', v: 1 }, { at: new Date(2026, 10, 28, 7).toISOString(), v: Number.NaN }];
  const b = bucketByLocalDay(items, 7, (i) => i.at, (i) => i.v, now);
  assert.equal(b[6].count, 1);
  assert.equal(b[6].total, 0);
});

test('spans a DST change without skipping or doubling a day', () => {
  const march = new Date(2026, 2, 10, 12); // after the US spring-forward
  const items = [{ at: new Date(2026, 2, 8, 1, 30), v: 1 }, { at: new Date(2026, 2, 7, 23), v: 1 }];
  const b = bucketByLocalDay(items, 7, (i) => i.at, (i) => i.v, march);
  assert.equal(b[4].count, 1); // Mar 8
  assert.equal(b[3].count, 1); // Mar 7
  assert.deepEqual(b.map((x) => x.date.getDate()), [4, 5, 6, 7, 8, 9, 10]);
});
