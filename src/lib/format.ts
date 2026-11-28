// One place for money, sats, percent and date formatting. Locale is pinned to en-US
// so figures look the same for every partner and in tests.

const LOCALE = 'en-US';
const EMPTY = '—';

const usd = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdCompact = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });
const currencyCache = new Map<string, Intl.NumberFormat>();
const dateFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' });

/** Parses numbers that arrive as strings from the API. Returns null for missing or invalid input. */
export function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function normalize(s: string): string {
  // Intl uses narrow no-break spaces in some outputs; keep plain spaces for consistent rendering and tests.
  return s.replace(/[\u202f\u00a0]/g, ' ');
}

/** $1,268.48 · $0.00 · <$0.01 for tiny non-zero values · "—" for missing. */
export function formatUsd(value: number | string | null | undefined, opts: { compact?: boolean; signed?: boolean } = {}): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  if (n !== 0 && Math.abs(n) < 0.005) return n < 0 ? '-<$0.01' : '<$0.01';
  const abs = opts.compact ? usdCompact.format(Math.abs(n)) : usd.format(Math.abs(n));
  const sign = n < 0 ? '-' : opts.signed && n > 0 ? '+' : '';
  return normalize(sign + abs);
}

/** Fiat in a payout currency (GHS, NGN, KES...) with its code: "GHS 1,845.99". */
export function formatCurrency(value: number | string | null | undefined, currency: string | null | undefined): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  const code = (currency || '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return formatNumber(n, 2);
  if (code === 'USD') return formatUsd(n);
  let f = currencyCache.get(code);
  if (!f) {
    // Each currency's own minor units (UGX/XAF have none).
    f = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: code, currencyDisplay: 'code' });
    currencyCache.set(code, f);
  }
  return normalize(f.format(n));
}

/** 4,823,117 sats · 120K sats (compact) · "—" for missing. */
export function formatSats(value: number | string | null | undefined, opts: { compact?: boolean; unit?: boolean } = {}): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  const body = opts.compact && Math.abs(n) >= 10_000 ? compact.format(n) : integer.format(Math.round(n));
  return opts.unit === false ? body : `${body} sats`;
}

/** Converts sats to USD. Returns null when the rate is unknown (missing or zero). */
export function satsToUsd(sats: number | string | null | undefined, btcUsdRate: number | null | undefined): number | null {
  const n = toNumber(sats);
  if (n === null || !btcUsdRate || btcUsdRate <= 0) return null;
  return (n / 100_000_000) * btcUsdRate;
}

/** Plain number with grouping: 1,234 or 1,234.50 with `digits` fraction digits. */
export function formatNumber(value: number | string | null | undefined, digits = 0): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

/** Percent from a ratio (0.125 -> 12.5%) or, with `fromPercent`, from a percentage value ("1.5" -> 1.5%). */
export function formatPercent(value: number | string | null | undefined, opts: { fromPercent?: boolean; digits?: number } = {}): string {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  const ratio = opts.fromPercent ? n / 100 : n;
  const min = opts.digits ?? 0;
  const max = opts.digits ?? 1;
  return new Intl.NumberFormat(LOCALE, { style: 'percent', minimumFractionDigits: min, maximumFractionDigits: max }).format(ratio);
}

/**
 * Parses an API date. Date-only strings (YYYY-MM-DD) are read as local calendar
 * dates, not UTC midnight, so they don't shift a day west of Greenwich.
 */
export function parseDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Nov 28, 2026 */
export function formatDate(value: string | number | Date | null | undefined): string {
  const d = parseDate(value);
  return d ? dateFmt.format(d) : EMPTY;
}

/** Nov 28, 2026, 3:04 PM */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  const d = parseDate(value);
  return d ? normalize(dateTimeFmt.format(d)) : EMPTY;
}

/** Mon, Tue... */
export function formatWeekday(value: Date): string {
  return weekdayFmt.format(value);
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Whole calendar days between two dates in local time (DST-safe). */
export function calendarDaysBetween(later: Date, earlier: Date): number {
  return Math.round((startOfDay(later).getTime() - startOfDay(earlier).getTime()) / 86_400_000);
}

/** "Today, 3:04 PM" · "Yesterday, 9:12 AM" · "3 days ago" · "Nov 2, 2026", by calendar day. */
export function formatRelative(value: string | number | Date | null | undefined, now: Date = new Date()): string {
  const d = parseDate(value);
  if (!d) return EMPTY;
  const days = calendarDaysBetween(now, d);
  if (days === 0) return `Today, ${normalize(timeFmt.format(d))}`;
  if (days === 1) return `Yesterday, ${normalize(timeFmt.format(d))}`;
  if (days > 1 && days < 7) return `${days} days ago`;
  return dateFmt.format(d);
}

/** awaiting_payment -> "Awaiting payment" */
export function humanizeEnum(value: string | null | undefined): string {
  if (!value) return EMPTY;
  const s = value.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Validates a user-typed decimal amount: plain digits, optional dot, at most `maxDecimals` decimals. */
export function isValidAmountInput(value: string, maxDecimals = 2): boolean {
  if (value === '') return true;
  return new RegExp(`^\\d{0,12}(\\.\\d{0,${maxDecimals}})?$`).test(value);
}
