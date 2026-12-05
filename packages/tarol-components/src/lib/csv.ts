import type { Column } from './column.js';

// a cell a spreadsheet would run as a formula starts with = + - @, a tab or a carriage return (OWASP "CSV injection")
const formula = /^[=+\-@\t\r]/;

const cell = (value: string): string => {
  const safe = formula.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/**
 * The rows as CSV (RFC 4180: comma, CRLF after every line, a cell with a comma, quote or line break quoted, quotes
 * doubled): a header line of the columns' headers, then each row's `text` per column. Columns without `text` (e.g.
 * actions) are left out. A cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'`, so a
 * spreadsheet shows it as text instead of running it as a formula (also a negative number: `'-5`).
 */
export function toCsv<T>(columns: readonly Column<T>[], rows: readonly T[]): string {
  const shown = columns.filter((c) => c.text !== undefined);
  return [shown.map((c) => cell(c.header)), ...rows.map((r) => shown.map((c) => cell(c.text?.(r) ?? '')))]
    .map((line) => `${line.join(',')}\r\n`)
    .join('');
}
