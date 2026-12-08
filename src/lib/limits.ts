// Display helpers for the account's daily limits. Amounts are USD decimal strings and are
// formatted as strings, never through a float.
import { formatStablecoin } from './stablecoin.ts';

/** "5000.00" -> "$5,000.00"; null (no limit) -> "No limit". */
export function formatLimitUsd(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'No limit';
  const formatted = formatStablecoin(value);
  return formatted === '—' ? '—' : `$${formatted}`;
}

/** 120 -> "120"; null (no limit) -> "No limit". */
export function formatLimitCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'No limit';
  return value.toLocaleString('en-US');
}
