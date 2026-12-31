import { frozen, normalPart, normalRow, sorted } from '../form/normal.js';
import type { Cell, Column, Json, Line, Part, Row, Run } from '../form/types.js';
import { indexOf, lineAt, samePlace, type Place, type Point } from './point.js';
import { lengthOfRuns, sliceRuns, spliceRuns, textOfRuns } from './runs.js';

/** Members of a part or a line; `null` takes one away. */
export type Members = { readonly [K in Exclude<keyof Part, 'id' | 'runs' | 'rows' | 'columns'>]?: Part[K] | null };

/** Letters go, others come, or only their look changes. */
export interface TextStep extends Place {
  /** Which step it is. */
  readonly do: 'text';
  /** Where it begins. */
  readonly from: number;
  /** Where what goes ends. */
  readonly to: number;
  /** What comes. */
  readonly insert: readonly Run[];
  /** What goes. */
  readonly was: readonly Run[];
}

/** Members of a part or a line change. */
export interface SetStep extends Place {
  /** Which step it is. */
  readonly do: 'set';
  /** The new values; `null` for none. */
  readonly members: Members;
  /** The old ones. */
  readonly was: Members;
}

/** One part becomes two, or two become one. The two steps are each other's way back. */
export interface SplitStep {
  /** Which step it is. */
  readonly do: 'split' | 'join';
  /** The id that is there before and after. */
  readonly part: string;
  /** The id of the other half. */
  readonly id: string;
  /** Which half has the id that stays. */
  readonly keep: 'above' | 'below';
  /** Where the upper half ends. */
  readonly at: number;
  /** What the lower half is besides its text and its id. */
  readonly lower: Omit<Part, 'id' | 'runs'>;
}

/** Whole parts come or go. */
export interface PartsStep {
  /** Which step it is. */
  readonly do: 'insert' | 'remove';
  /** The part above them; `null` at the start. */
  readonly after: string | null;
  /** The parts. */
  readonly parts: readonly Part[];
  /** Where a point goes that stands in the parts when they are taken out, also by undo. */
  readonly to: Point | null;
}

/** Parts beside each other move together. */
export interface MoveStep {
  /** Which step it is. */
  readonly do: 'move';
  /** The parts, in their order. */
  readonly ids: readonly string[];
  /** The part above them afterwards. */
  readonly after: string | null;
  /** The part above them before. */
  readonly wasAfter: string | null;
}

/** Whole lines of a cell are exchanged. */
export interface LinesStep {
  /** Which step it is. */
  readonly do: 'lines';
  /** The table's id. */
  readonly part: string;
  /** The row's id. */
  readonly row: string;
  /** The column's id. */
  readonly column: string;
  /** The first of them. */
  readonly from: number;
  /** The lines that go. */
  readonly was: readonly Line[];
  /** The lines that come. */
  readonly lines: readonly Line[];
}

/** A column with its cells, one for each row. */
export interface ColumnCells {
  /** The column. */
  readonly column: Column;
  /** Its cells, from the first row to the last. */
  readonly cells: readonly Cell[];
}

/** Rows or columns of a table come or go. */
export interface TableStep {
  /** Which step it is. */
  readonly do: 'rows' | 'columns';
  /** Whether they come or go. */
  readonly op: 'in' | 'out';
  /** The table's id. */
  readonly part: string;
  /** The row or column before them; `null` at the start. */
  readonly after: string | null;
  /** The rows. */
  readonly rows?: readonly Row[];
  /** The columns. */
  readonly columns?: readonly ColumnCells[];
  /**
   * What their cells belong to: the ids of the columns for rows, of the rows for columns. The table may have others by now; a
   * cell stands where its id is, and is empty where nobody knew one.
   */
  readonly across: readonly string[];
  /** Where a point in a removed one goes. */
  readonly to: Point | null;
}

/** A row or a column moves. */
export interface TableMoveStep {
  /** Which step it is. */
  readonly do: 'rows' | 'columns';
  /** What happens. */
  readonly op: 'move';
  /** The table's id. */
  readonly part: string;
  /** The rows or columns, in their order. */
  readonly ids: readonly string[];
  /** The one before them afterwards. */
  readonly after: string | null;
  /** The one before them before. */
  readonly wasAfter: string | null;
}

/**
 * One change of a text. It is JSON, it can be taken back from itself, and it says where a point goes. It names ids and
 * offsets, never a place counted through the whole text.
 */
export type Step = TextStep | SetStep | SplitStep | PartsStep | MoveStep | LinesStep | TableStep | TableMoveStep;

function fail(step: Step): never {
  throw new RangeError(`The step doesn't fit this text: ${JSON.stringify(step).slice(0, 200)}`);
}

/** Puts things behind one of a list, by its id. */
function put<T extends { readonly id: string }>(list: readonly T[], after: string | null, items: readonly T[]): T[] {
  const at = after === null ? 0 : list.findIndex((x) => x.id === after) + 1;
  if (after !== null && at === 0) throw new RangeError(`"${after}" isn't there`);
  return [...list.slice(0, at), ...items, ...list.slice(at)];
}
const without = <T extends { readonly id: string }>(list: readonly T[], ids: readonly string[]): T[] =>
  list.filter((x) => !ids.includes(x.id));
function pick<T extends { readonly id: string }>(list: readonly T[], ids: readonly string[]): T[] {
  return ids.map((id) => {
    const found = list.find((x) => x.id === id);
    if (!found) throw new RangeError(`"${id}" isn't there`);
    return found;
  });
}

function changeLine(parts: readonly Part[], place: Place, change: (line: Line) => Line): readonly Part[] {
  const i = indexOf(parts, place.part);
  const part = parts[i];
  if (!part) throw new RangeError(`"${place.part}" isn't there`);
  if (place.row === undefined) return parts.with(i, normalPart(change(part) as Part));
  const column = part.columns?.findIndex((c) => c.id === place.column) ?? -1;
  return changeRow(parts, i, place.row, (row) => ({
    ...row,
    cells: row.cells.map((c, x) =>
      x === column ? { ...c, lines: c.lines.map((l, y) => (y === place.line ? change(l) : l)) } : c,
    ),
  }));
}
function changeRow(parts: readonly Part[], i: number, id: string, change: (row: Row) => Row): readonly Part[] {
  const part = parts[i];
  if (!part?.rows) throw new RangeError('There is no table');
  return parts.with(i, normalPart({ ...part, rows: part.rows.map((r) => (r.id === id ? normalRow(change(r)) : r)) }));
}

/** Applies a step. Parts that it doesn't change stay the same objects. */
export function apply(parts: readonly Part[], step: Step): readonly Part[] {
  switch (step.do) {
    case 'text': {
      const line = lineAt(parts, step);
      // a line of a cell may have been stored without its text: that is an empty one
      if (
        (!line?.runs && step.row === undefined) ||
        !line ||
        step.from < 0 ||
        step.to < step.from ||
        step.to > lengthOfRuns(line.runs ?? [])
      )
        fail(step);
      return changeLine(parts, step, (l) => ({
        ...l,
        runs: spliceRuns(l.runs ?? [], step.from, step.to, step.insert),
      }));
    }
    case 'set':
      if (!lineAt(parts, step)) fail(step);
      return changeLine(parts, step, (l) => ({ ...l, ...step.members }) as Line);
    case 'split': {
      const i = indexOf(parts, step.part);
      const part = parts[i];
      if (!part?.runs || step.at < 0 || step.at > lengthOfRuns(part.runs) || indexOf(parts, step.id) >= 0) fail(step);
      const [above, below] = step.keep === 'above' ? [step.part, step.id] : [step.id, step.part];
      const upper = normalPart({ ...part, id: above, runs: sliceRuns(part.runs, 0, step.at) });
      const lower = normalPart({ ...step.lower, id: below, runs: sliceRuns(part.runs, step.at) });
      return [...parts.slice(0, i), upper, lower, ...parts.slice(i + 1)];
    }
    case 'join': {
      const [above, below] = step.keep === 'above' ? [step.part, step.id] : [step.id, step.part];
      const i = indexOf(parts, above);
      const upper = parts[i];
      const lower = parts[i + 1];
      if (!upper?.runs || !lower?.runs || lower.id !== below || lengthOfRuns(upper.runs) !== step.at) fail(step);
      const joined = normalPart({ ...upper, id: step.part, runs: [...upper.runs, ...lower.runs] });
      return [...parts.slice(0, i), joined, ...parts.slice(i + 2)];
    }
    case 'insert':
      if (step.parts.some((p) => indexOf(parts, p.id) >= 0)) fail(step);
      return put(parts, step.after, step.parts.map(normalPart));
    case 'remove': {
      const i = indexOf(parts, step.parts[0]?.id ?? '');
      if (step.parts.some((p, n) => parts[i + n]?.id !== p.id)) fail(step);
      return [...parts.slice(0, i), ...parts.slice(i + step.parts.length)];
    }
    case 'move':
      return put(without(parts, step.ids), step.after, pick(parts, step.ids));
    case 'lines': {
      const i = indexOf(parts, step.part);
      const column = parts[i]?.columns?.findIndex((c) => c.id === step.column) ?? -1;
      if (column < 0) fail(step);
      return changeRow(parts, i, step.row, (row) => ({
        ...row,
        cells: row.cells.map((c, x) =>
          x === column
            ? {
                ...c,
                lines: [...c.lines.slice(0, step.from), ...step.lines, ...c.lines.slice(step.from + step.was.length)],
              }
            : c,
        ),
      }));
    }
    case 'rows':
    case 'columns':
      return changeTable(parts, step);
  }
}

function changeTable(parts: readonly Part[], step: TableStep | TableMoveStep): readonly Part[] {
  const i = indexOf(parts, step.part);
  const table = parts[i];
  if (!table?.rows || !table.columns) fail(step);
  const { rows, columns } = table;
  const empty: Cell = { lines: [] };
  const across = step.op === 'in' ? step.across : [];
  const under = (cells: readonly Cell[], ids: readonly { readonly id: string }[]): Cell[] =>
    ids.map(({ id }) => cells[across.indexOf(id)] ?? empty);
  if (step.do === 'rows') {
    const now =
      step.op === 'move'
        ? put(without(rows, step.ids), step.after, pick(rows, step.ids))
        : step.op === 'in'
          ? put(
              rows,
              step.after,
              (step.rows ?? []).map((r) => ({ ...r, cells: under(r.cells, columns) })),
            )
          : without(
              rows,
              (step.rows ?? []).map((r) => r.id),
            );
    return parts.with(i, normalPart({ ...table, rows: now }));
  }
  const items: { readonly id: string; readonly column: Column; readonly cells: readonly Cell[] }[] = columns.map(
    (column, x) => ({ id: column.id, column, cells: rows.map((r) => r.cells[x] ?? empty) }),
  );
  const now =
    step.op === 'move'
      ? put(without(items, step.ids), step.after, pick(items, step.ids))
      : step.op === 'in'
        ? put(
            items,
            step.after,
            (step.columns ?? []).map((c) => ({ id: c.column.id, column: c.column, cells: under(c.cells, rows) })),
          )
        : without(
            items,
            (step.columns ?? []).map((c) => c.column.id),
          );
  return parts.with(
    i,
    normalPart({
      ...table,
      columns: now.map((c) => c.column),
      rows: rows.map((r, y) => normalRow({ ...r, cells: now.map((c) => c.cells[y] ?? empty) })),
    }),
  );
}

/** The step that takes another one back. */
export function invert(step: Step): Step {
  switch (step.do) {
    case 'text':
      return { ...step, to: step.from + lengthOfRuns(step.insert), insert: step.was, was: step.insert };
    case 'set':
      return { ...step, members: step.was, was: step.members };
    case 'split':
      return { ...step, do: 'join' };
    case 'join':
      return { ...step, do: 'split' };
    case 'insert':
      return { ...step, do: 'remove' };
    case 'remove':
      return { ...step, do: 'insert' };
    case 'move':
      return { ...step, after: step.wasAfter, wasAfter: step.after };
    case 'lines':
      return { ...step, was: step.lines, lines: step.was };
    case 'rows':
    case 'columns':
      if (step.op === 'move') return { ...step, after: step.wasAfter, wasAfter: step.after };
      return { ...step, op: step.op === 'in' ? 'out' : 'in' };
  }
}

/** Where a point is after a step, and whether the place it stood in is gone. */
export interface Mapped {
  /** The point. */
  readonly point: Point;
  /** Whether its place is gone, and this is only the nearest one. */
  readonly gone: boolean;
}

/** Whether a step on a line changes only how its letters look. */
export const isLook = (step: TextStep): boolean => textOfRuns(step.insert) === textOfRuns(step.was);

/**
 * Where a point is after a step. `side` says to which side it belongs when something comes exactly where it stands:
 * -1 it stays before it, 1 it goes behind it.
 */
export function map(point: Point, step: Step, side: -1 | 1): Mapped {
  const stay = { point, gone: false };
  const move = (to: Point | null): Mapped => ({ point: to ?? point, gone: true });
  switch (step.do) {
    case 'text': {
      if (!samePlace(point, step) || point.at < step.from || isLook(step)) return stay;
      const end = step.from + lengthOfRuns(step.insert);
      if (point.at > step.to) return { point: { ...point, at: point.at - step.to + end }, gone: false };
      const inside = point.at > step.from && point.at < step.to;
      const front = step.from === step.to ? side < 0 : point.at === step.from || (inside && side < 0);
      return { point: { ...point, at: front ? step.from : end }, gone: inside };
    }
    case 'set':
    case 'move':
      return stay;
    case 'split': {
      if (point.part !== step.part) return stay;
      const [above, below] = step.keep === 'above' ? [step.part, step.id] : [step.id, step.part];
      const under = point.at > step.at || (point.at === step.at && side > 0);
      return {
        point: { ...point, part: under ? below : above, at: under ? point.at - step.at : point.at },
        gone: false,
      };
    }
    case 'join': {
      if (point.part !== step.part && point.part !== step.id) return stay;
      const under = (point.part === step.part) === (step.keep === 'below');
      return { point: { ...point, part: step.part, at: point.at + (under ? step.at : 0) }, gone: false };
    }
    case 'insert':
      return stay;
    case 'remove':
      return step.parts.some((p) => p.id === point.part) ? move(step.to) : stay;
    case 'lines': {
      const { line = 0 } = point;
      if (point.part !== step.part || point.row !== step.row || point.column !== step.column || line < step.from)
        return stay;
      const end = step.from + step.was.length;
      if (line >= end) return { point: { ...point, line: line - step.was.length + step.lines.length }, gone: false };
      const now = step.lines[line - step.from];
      if (now) return { point: { ...point, at: Math.min(point.at, lengthOfRuns(now.runs ?? [])) }, gone: false };
      return move({ ...point, line: Math.max(0, step.from + step.lines.length - 1), at: 0 });
    }
    case 'rows':
    case 'columns': {
      if (step.op !== 'out' || point.part !== step.part) return stay;
      const gone =
        step.do === 'rows'
          ? step.rows?.some((r) => r.id === point.row)
          : step.columns?.some((c) => c.column.id === point.column);
      return gone ? move(step.to) : stay;
    }
  }
}

/** The members of a part before a change: the way back of a set step. */
export function wereOf(line: Line, members: Members): Members {
  const now = line as unknown as Readonly<Record<string, Json | undefined>>;
  return Object.fromEntries(Object.keys(members).map((name) => [name, now[name] ?? null]));
}

/** Whether members would change a line at all. */
export const changes = (line: Line, members: Members): boolean =>
  sorted(wereOf(line, members)) !== sorted(frozen({ ...(members as Record<string, Json>) }));
