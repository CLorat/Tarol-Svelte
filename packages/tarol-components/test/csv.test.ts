import { describe, expect, it } from 'vitest';
import { toCsv, type Column } from '../src/lib/index.js';

interface Item {
  name: string;
  note: string;
}
const columns: Column<Item>[] = [
  { key: 'name', header: 'Name', text: (r) => r.name },
  { key: 'note', header: 'Note, free', text: (r) => r.note },
  { key: 'actions', header: 'Actions' }, // no text: not in the CSV
];

describe('toCsv', () => {
  it('writes the header and one CRLF line per row; quotes separators, quotes and line breaks (RFC 4180)', () => {
    const csv = toCsv(columns, [
      { name: 'plain', note: 'a "quoted" word' },
      { name: 'two\r\nlines', note: 'x\ny' },
    ]);
    expect(csv).toBe('Name,"Note, free"\r\nplain,"a ""quoted"" word"\r\n"two\r\nlines","x\ny"\r\n');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1'])(
    'puts a quote before a cell a spreadsheet would run as a formula: %j',
    (value) => {
      const line = toCsv(columns, [{ name: value, note: '' }]).split('\r\n')[1] ?? '';
      expect(line.replace(/^"/, '').startsWith(`'${value.slice(0, 1)}`)).toBe(true);
    },
  );

  it('guards a formula inside a quoted cell, and leaves other cells as they are', () => {
    expect(toCsv(columns, [{ name: '=HYPERLINK("x")', note: 'a=b' }])).toBe(
      'Name,"Note, free"\r\n"\'=HYPERLINK(""x"")",a=b\r\n',
    );
  });

  it('writes only the header for no rows', () => {
    expect(toCsv(columns, [])).toBe('Name,"Note, free"\r\n');
  });
});
