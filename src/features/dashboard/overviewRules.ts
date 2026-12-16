/** Currencies with no minor unit; every other currency has two decimals. */
const NO_MINOR_UNIT = new Set(['UGX', 'RWF', 'XAF', 'XOF']);

/** A collection's amount in its currency's main unit (pesewas to cedis, and so on). */
export function minorToMajor(minor: number, currency: string): number {
  return NO_MINOR_UNIT.has(currency.toUpperCase()) ? minor : minor / 100;
}

/** How many things need attention, across every list. */
export function attentionTotal(lists: { count: number }[]): number {
  return lists.reduce((sum, l) => sum + (l.count > 0 ? l.count : 0), 0);
}

/** "1 failed payout" / "3 failed payouts". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
