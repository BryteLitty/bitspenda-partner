import { calendarDaysBetween, parseDate, formatWeekday } from './format.ts';

export interface DayBucket {
  /** Local midnight of the bucket's day. */
  date: Date;
  /** Short weekday label, e.g. "Mon". */
  label: string;
  /** Sum of the item values that fell on this day. */
  total: number;
  /** Number of items that fell on this day. */
  count: number;
}

/**
 * Groups items into the last `days` local calendar days, ending today.
 * Items outside the window are ignored. DST-safe (counts calendar days, not 24h blocks).
 */
export function bucketByLocalDay<T>(
  items: T[],
  days: number,
  getDate: (item: T) => string | Date | null | undefined,
  getValue: (item: T) => number,
  now: Date = new Date(),
): DayBucket[] {
  const buckets: DayBucket[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    buckets.push({ date, label: formatWeekday(date), total: 0, count: 0 });
  }
  for (const item of items) {
    const d = parseDate(getDate(item));
    if (!d) continue;
    const ago = calendarDaysBetween(now, d);
    if (ago < 0 || ago >= days) continue;
    const bucket = buckets[days - 1 - ago];
    const value = getValue(item);
    bucket.total += Number.isFinite(value) ? value : 0;
    bucket.count += 1;
  }
  return buckets;
}
