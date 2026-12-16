/** Splits the allowed-IPs box into entries: one per line, commas and spaces also separate. */
export function parseIPList(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];
}

/** A YYYY-MM-DD date input as the end of that day in UTC, or null for no expiry. */
export function expiryToISO(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return `${date}T23:59:59Z`;
}

/** An expiry for a date input (YYYY-MM-DD, UTC); empty for none. */
export function isoToDateInput(iso?: string): string {
  return iso ? iso.slice(0, 10) : '';
}
