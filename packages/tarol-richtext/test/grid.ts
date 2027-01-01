import type { Line, Part, Run } from '../src/lib/form/types.js';
import type { Point, TextSelection } from '../src/lib/model/point.js';

export const row = (y: number): string => `row${String(y).padStart(5, '0')}`;
export const column = (x: number): string => `col${String(x).padStart(5, '0')}`;

const lineOf = (said: string): Line => {
  const [, signs = '', words = ''] = /^((?:-+|#+) )?(.*)$/s.exec(said) ?? [];
  const runs: Run[] = words
    .split('*')
    .map((text, i) => ({ text, ...(i % 2 ? { bold: true as const } : {}) }))
    .filter((r) => r.text);
  const level = signs.trim().length;
  if (!level) return { kind: 'paragraph', runs };
  return { kind: signs.startsWith('-') ? 'bullet' : 'number', level, runs };
};

/** A table on one line: `a ¦ b ‖ c ¦ d`; `/` between the lines of a cell, `- ` and `# ` before an item, `*` around bold words. */
export function grid(said: string, more: Partial<Part> = {}, id = 'tttttt'): Part {
  const rows = said.split('‖').map((r) => r.split('¦').map((c) => c.trim().split('/').map(lineOf)));
  return {
    id,
    kind: 'table',
    columns: (rows[0] ?? []).map((_, x) => ({ id: column(x) })),
    rows: rows.map((cells, y) => ({ id: row(y), cells: cells.map((lines) => ({ lines })) })),
    ...more,
  };
}

/** The same line for a table. */
export const saidOf = (table: Part | undefined): string =>
  (table?.rows ?? [])
    .map((r) =>
      r.cells
        .map((c) =>
          c.lines
            .map((l) => {
              const sign = l.kind === 'paragraph' ? '' : `${(l.kind === 'bullet' ? '-' : '#').repeat(l.level ?? 0)} `;
              return sign + (l.runs ?? []).map((r2) => (r2.bold ? `*${r2.text ?? ''}*` : (r2.text ?? '@'))).join('');
            })
            .join('/'),
        )
        .join(' ¦ '),
    )
    .join(' ‖ ');

export const inCell = (y: number, x: number, at = 0, line = 0): Point => ({
  part: 'tttttt',
  row: row(y),
  column: column(x),
  line,
  at,
});
export const cells = (y: number, x: number, toY = y, toX = x): TextSelection => ({
  kind: 'cells',
  part: 'tttttt',
  anchor: { row: row(y), column: column(x) },
  head: { row: row(toY), column: column(toX) },
});

/** Where a selection is, in words: `1,0:2` is the third place of the first cell in the second row; new rows and columns count too. */
export function whereIs(parts: readonly Part[], s: TextSelection): string {
  const place = (p: { part?: string; row?: string; column?: string; line?: number; at?: number }): string => {
    const table = parts.find((x) => x.rows?.some((r) => r.id === p.row));
    if (p.row === undefined) return `${p.part ?? ''}:${String(p.at)}`;
    const [y, x] = [table?.rows?.findIndex((r) => r.id === p.row), table?.columns?.findIndex((c) => c.id === p.column)];
    return `${String(y)},${String(x)}${p.line ? `/${String(p.line)}` : ''}${p.at === undefined ? '' : `:${String(p.at)}`}`;
  };
  if (s.kind === 'part') return `[${s.part}]`;
  const [a, b] = [place(s.anchor), place(s.head)];
  return s.kind === 'cells' ? `[${a} ${b}]` : a === b ? a : `${a} ${b}`;
}
