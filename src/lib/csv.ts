// Pure CSV builder: RFC 4180 quoting, formula-injection guard, UTF-8 BOM, CRLF.
// No DOM access here; the browser download lives in ./download.ts.

const DECIMAL = /^-?\d+(\.\d+)?$/;

/**
 * A validated numeric cell (plain decimal, optional leading minus). Emitted verbatim and
 * exempt from the formula guard, so the constructor refuses anything else.
 */
export class CsvNumber {
  readonly text: string;
  constructor(text: string) {
    if (!DECIMAL.test(text)) throw new RangeError(`CsvNumber: not a plain decimal: ${JSON.stringify(text)}`);
    this.text = text;
  }
}

export type CsvCell = string | CsvNumber | null | undefined;

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => CsvCell;
}

export const BOM = '\u{FEFF}';
const CRLF = '\r\n';

/**
 * Spreadsheet apps evaluate cells that start with these characters as formulas
 * (OWASP "CSV injection"). A leading apostrophe makes them plain text.
 * Checked after any leading whitespace (incl. NBSP, BOM, LF), since importers that trim
 * would otherwise expose the formula. Full-width = + - @ (U+FF1D, U+FF0B, U+FF0D, U+FF20)
 * count too, as some tools normalise them to ASCII.
 */
const FORMULA_START = /^[\s\u00A0\uFEFF]*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/;

export function guardFormula(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

/** RFC 4180: quote when the field has a comma, quote, CR or LF; double inner quotes. */
export function quoteField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function escapeCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return '';
  // Re-checked here too: the instance could have been forged or mutated past the constructor.
  if (cell instanceof CsvNumber) return DECIMAL.test(cell.text) ? cell.text : '';
  return quoteField(guardFormula(String(cell)));
}

export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[], options: { bom?: boolean } = {}): string {
  const lines = [columns.map((c) => escapeCell(c.header)), ...rows.map((row) => columns.map((c) => escapeCell(c.value(row))))];
  return (options.bom === false ? '' : BOM) + lines.map((cells) => cells.join(',')).join(CRLF) + CRLF;
}

// ---- Column value builders -------------------------------------------------

/** Plain decimal (no grouping, no currency symbol). Invalid or missing → empty cell. */
export function decimal(value: string | number | null | undefined): CsvNumber | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const text = String(value);
    return DECIMAL.test(text) ? new CsvNumber(text) : null; // rejects exponent notation
  }
  const text = value.trim();
  return DECIMAL.test(text) ? new CsvNumber(text) : null;
}

/** Whole number (sats). Invalid, fractional or missing → empty cell. */
export function integer(value: string | number | null | undefined): CsvNumber | null {
  const n = decimal(value);
  return n && !n.text.includes('.') ? n : null;
}

/** ISO 8601 UTC timestamp. Invalid or missing → empty cell. */
export function isoTimestamp(value: string | number | Date | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** bitspenda-<name>-YYYY-MM-DD.csv, using the user's local calendar date. */
export function csvFilename(name: string, date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `bitspenda-${slug}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}
