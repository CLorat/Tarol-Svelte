import { limits } from '../form/check.js';
import { clean } from '../form/letters.js';
import type { Part } from '../form/types.js';
import type { Lost } from '../model/allowed.js';

/** The cells of plain text. Excel puts a cell with a line break or a tab in it into quotes. */
function cellsOf(text: string): string[][] {
  const rows: string[][] = [[]];
  for (let at = 0; at <= text.length;) {
    let cell: string | undefined;
    if (text[at] === '"') {
      const end = /"(?:[^"]|"")*"(?=[\t\n]|$)/y;
      end.lastIndex = at;
      const quoted = end.exec(text)?.[0];
      const inner = quoted?.slice(1, -1).replaceAll('""', '"');
      if (quoted !== undefined && inner !== undefined && /[\t\n]/.test(inner)) {
        cell = inner;
        at += quoted.length;
      }
    }
    if (cell === undefined) {
      const from = at;
      while (at < text.length && text[at] !== '\t' && text[at] !== '\n') at++;
      cell = text.slice(from, at);
    }
    rows.at(-1)?.push(cell.trim());
    if (text[at] === '\n') rows.push([]);
    at++;
  }
  return rows;
}

/** The sign of an item, which Word also puts before a tab. */
const sign = /^([-*•·◦▪‣§o]|\(?(\d+(\.\d+)*|[a-z]|[ivx]+)[.)])$/i;

/**
 * Lines of plain text with tabs between their columns, as a table: what a keyboard's clipboard has of Excel. At least two
 * lines, and the same number of columns in each. What is above the limits goes, and is counted.
 */
export function readTabs(lines: readonly string[], lost?: Lost): Part | undefined {
  if (!lines.some((line) => line.includes('\t'))) return undefined;
  const rows = cellsOf(lines.join('\n'));
  while (rows.length > 1 && rows.at(-1)?.join('') === '') rows.pop();
  const columns = rows[0]?.length ?? 0;
  if (rows.length < 2 || columns < 2 || rows.some((row) => row.length !== columns)) return undefined;
  // a tab at the start sets a line in, and behind a sign it belongs to a list
  const first = rows.map((row) => row[0] ?? '');
  if (first.every((cell) => !cell) || first.every((cell) => sign.test(cell))) return undefined;
  const [x, y] = [Math.min(columns, limits.columns), Math.min(rows.length, limits.rows)];
  if (lost) lost.cut += columns - x + rows.length - y;
  const id = (what: string, i: number): string => `${what}${String(i + 1).padStart(3, '0')}`;
  return {
    id: '',
    kind: 'table',
    columns: Array.from({ length: x }, (_, i) => ({ id: id('column', i) })),
    rows: rows.slice(0, y).map((row, i) => ({
      id: id('row', i),
      cells: row.slice(0, x).map((cell) => {
        const text = clean(cell);
        return { lines: [{ kind: 'paragraph', runs: text ? [{ text }] : [] }] };
      }),
    })),
  };
}
