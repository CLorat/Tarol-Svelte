import { limits } from '../form/check.js';
import { newId } from '../form/ids.js';
import type { Cell, Column, Part, Row } from '../form/types.js';
import { allOf, cellOf } from './cells.js';
import { changeOf, isTable, type Change, type State } from './change.js';
import { caret, cellAt, cornersOf, indexOf, type CellPlace, type Point, type TextSelection } from './point.js';

type Table = Part & { readonly rows: readonly Row[]; readonly columns: readonly Column[] };

/** The table with the selection, and which rows and columns it touches. */
export interface Touched {
  readonly table: Table;
  /** The place of the table in the text. */
  readonly at: number;
  readonly rows: readonly [from: number, to: number];
  readonly columns: readonly [from: number, to: number];
  /** The cell in which somebody goes on. */
  readonly head: CellPlace;
}

/** What the selection touches of a table; nothing if it stands in none, or if the whole table is selected as one thing. */
export function touchedOf({ parts, selection, setting }: State): Touched | undefined {
  const cell = selection.kind === 'cells' ? selection : cellOf(selection);
  const at = cell ? indexOf(parts, cell.part) : -1;
  const table = parts[at];
  if (!cell || !isTable(table, setting)) return undefined;
  const corners = 'head' in cell ? cell : { anchor: cell, head: cell };
  return { table, at, ...cornersOf(table, corners), head: { row: corners.head.row, column: corners.head.column } };
}

/** A cell with nothing in it. */
export const emptyCell: Cell = { lines: [{ kind: 'paragraph', runs: [] }] };

const start = (part: string, { row, column }: CellPlace): Point => ({ part, row, column, line: 0, at: 0 });

/** New rows or columns before or after what is touched. Nothing above the limit. */
function add(state: State, touched: Touched, name: 'rows' | 'columns', op: 'before' | 'after'): Change | undefined {
  const { table, head } = touched;
  const [from, to] = touched[name];
  const all = table[name];
  const count = to - from;
  if (all.length + count > limits[name]) return undefined;
  const fresh = Array.from({ length: count }, () => ({ id: newId() }));
  const after = op === 'after' ? all[to - 1]?.id : all[from - 1]?.id;
  const change = growBy(changeOf(state), table, name, fresh, after ?? null, start(table.id, head));
  const [{ id } = { id: '' }] = fresh;
  return change.select(caret(start(table.id, name === 'rows' ? { ...head, row: id } : { ...head, column: id })));
}

/** Puts empty rows or columns behind one of a table. */
export function growBy(
  change: Change,
  table: Table,
  name: 'rows' | 'columns',
  fresh: readonly { readonly id: string }[],
  after: string | null,
  to: Point,
): Change {
  const over = table[name === 'rows' ? 'columns' : 'rows'];
  const step = { op: 'in', part: table.id, after, across: over.map((x) => x.id), to } as const;
  const cells = over.map(() => emptyCell);
  if (name === 'rows') return change.step({ do: name, ...step, rows: fresh.map((r) => ({ ...r, cells })) });
  return change.step({ do: name, ...step, columns: fresh.map((column) => ({ column, cells })) });
}

function takeAway(state: State, touched: Touched, name: 'rows' | 'columns'): Change {
  const { table, head, at } = touched;
  const [from, to] = touched[name];
  const change = changeOf(state);
  if (to - from >= table[name].length) return removeAt(change, at);
  // the first row was the head, not the one that comes to its place
  if (name === 'rows' && from === 0) change.set(table.id, { head: null });
  const { id } = table[name][to] ?? table[name][from - 1] ?? { id: '' };
  const next = start(table.id, name === 'rows' ? { ...head, row: id } : { ...head, column: id });
  const after = table[name][from - 1]?.id ?? null;
  const over = table[name === 'rows' ? 'columns' : 'rows'].map((x) => x.id);
  const step = { op: 'out', part: table.id, after, across: over, to: next } as const;
  if (name === 'rows') change.step({ do: name, ...step, rows: table.rows.slice(from, to) });
  else {
    const columns = table.columns.slice(from, to).map((column, i) => ({
      column,
      cells: table.rows.map((r) => r.cells[from + i] ?? emptyCell),
    }));
    change.step({ do: name, ...step, columns });
  }
  return change.select(caret(next));
}

function shift(state: State, touched: Touched, name: 'rows' | 'columns', by: -1 | 1): Change | undefined {
  const { table } = touched;
  const [from, to] = touched[name];
  const all = table[name];
  if (by < 0 ? from === 0 : to >= all.length) return undefined;
  const change = changeOf(state);
  // the head has another row above it now, or went below one: it isn't the first row any more
  if (name === 'rows' && from + Math.min(by, 0) === 0) change.set(table.id, { head: null });
  return change.step({
    do: name,
    op: 'move',
    part: table.id,
    ids: all.slice(from, to).map((x) => x.id),
    after: (by < 0 ? all[from - 2] : all[to])?.id ?? null,
    wasAfter: all[from - 1]?.id ?? null,
  });
}

/** What happens to the rows or the columns that the selection touches. */
export function reshape(state: State, name: 'rows' | 'columns', op: unknown): Change | undefined {
  const touched = touchedOf(state);
  if (!touched) return undefined;
  if (op === 'before' || op === 'after') return add(state, touched, name, op);
  if (op === 'remove') return takeAway(state, touched, name);
  return op === 'back' || op === 'on' ? shift(state, touched, name, op === 'back' ? -1 : 1) : undefined;
}

/** Takes a part out as a whole, and puts the caret where it stood. */
export const removeAt = (change: Change, at: number): Change => {
  const id = change.parts[at]?.id ?? '';
  // what is selected stands in it, and goes where the step says
  return change.select({ kind: 'part', part: id }).remove(at).select(change.selection);
};

/** The table that is selected as a whole, or that the selection stands in. */
export function tableOf(state: State): { readonly table: Part; readonly at: number } | undefined {
  const { parts, selection } = state;
  const at = indexOf(parts, selection.kind === 'text' ? selection.head.part : selection.part);
  const table = parts[at];
  const inTable = selection.kind !== 'text' || selection.head.row !== undefined;
  return inTable && isTable(table, state.setting) ? { table, at } : undefined;
}

/** An empty table. */
export const emptyTable = (rows: number, columns: number, head: boolean): Part => {
  const list = (length: number): { readonly id: string }[] => Array.from({ length }, () => ({ id: newId() }));
  const across = list(columns);
  return {
    id: newId(),
    kind: 'table',
    columns: across,
    ...(head ? { head: true as const } : {}),
    rows: list(rows).map((r) => ({ ...r, cells: across.map(() => emptyCell) })),
  };
};

/** The cell beside another one, row by row; nothing past the first or the last. */
export function cellBeside(table: Part, { row, column }: CellPlace, by: -1 | 1): CellPlace | undefined {
  const { rows = [], columns = [] } = table;
  const n = columns.length;
  const next = rows.findIndex((r) => r.id === row) * n + columns.findIndex((c) => c.id === column) + by;
  const [r, c] = [rows[Math.floor(next / n)], columns[((next % n) + n) % n]];
  return r && c && { row: r.id, column: c.id };
}

/** The next cell with its text selected. Behind the last there is a new row, unless the last one is still empty. */
export function nextCell(state: State, back: boolean): Change | undefined {
  const touched = touchedOf(state);
  if (!touched) return undefined;
  const { table, head } = touched;
  const next = cellBeside(table, head, back ? -1 : 1);
  if (next) {
    const cell = { part: table.id, ...next };
    return changeOf(state).select(allOf(cell, cellAt(state.parts, cell)));
  }
  const last = table.rows.length - 1;
  const isEmpty = table.rows[last]?.cells.every((c) => c.lines.every((l) => l.kind === 'paragraph' && !l.runs?.length));
  if (back || isEmpty || table.rows.length >= limits.rows) return undefined;
  const id = newId();
  const change = growBy(changeOf(state), table, 'rows', [{ id }], table.rows[last]?.id ?? null, start(table.id, head));
  return change.select(caret(start(table.id, { row: id, column: table.columns[0]?.id ?? '' })));
}

/** The cell with all its text, then the table, then nothing more: who asks again wants the whole text. */
export function widen(state: State): TextSelection | undefined {
  const { selection, parts } = state;
  if (selection.kind === 'cells') return { kind: 'part', part: selection.part };
  const cell = cellOf(selection);
  if (!cell) return undefined;
  const all = allOf(cell, cellAt(parts, cell));
  const [a, b] = [selection, all].map((s) => (s.kind === 'text' ? [s.anchor, s.head].map(placeInCell).sort() : []));
  return String(a) === String(b) ? { kind: 'part', part: cell.part } : all;
}
const placeInCell = ({ line = 0, at }: Point): string =>
  `${String(line).padStart(6, '0')}/${String(at).padStart(9, '0')}`;
