import { newId } from '../form/ids.js';
import { builtin, byId, endOf, isItem, levelOf, without } from '../form/lists.js';
import { bareInline, blockOf, isNewer, type Kinds, type TextRules } from '../form/check.js';
import type { Column, Line, Look, Names, Part, Row, Run } from '../form/types.js';
import { runsOf } from '../form/words.js';
import {
  caret,
  cellAt,
  indexOf,
  isCaret,
  lineAt,
  placeOf,
  samePlace,
  samePoint,
  cellsOf,
  type CellPlace,
  type Place,
  type Point,
  type TextSelection,
} from './point.js';
import { lengthOfRuns, sliceRuns } from './runs.js';
import { apply, changes, map, wereOf, type Members, type SplitStep, type Step } from './steps.js';

/** What stays the same while somebody writes: the field's rules, the own kinds, and what is stored. */
export interface Setting {
  /** What the field allows. */
  readonly rules: TextRules;
  /** The own kinds that are registered. */
  readonly kinds: Kinds;
  /** What targets are called. */
  readonly names: Names;
  /** The stored parts by their id: what they have may stay. */
  readonly stored: Pick<ReadonlyMap<string, Part>, 'get'>;
  /** The own inlines of the stored text: they may stand anywhere. */
  readonly inlines: ReadonlySet<string>;
}

/** The setting of a field with a stored text. */
export const settingOf = (rules: TextRules, kinds: Kinds, names: Names, stored: readonly Part[]): Setting => ({
  rules,
  kinds,
  names,
  stored: byId(stored),
  inlines: new Set(
    stored
      .flatMap(runsOf)
      .filter((r) => r.inline !== undefined)
      .map(bareInline),
  ),
});

/** The text and the selection at one moment. */
export interface State {
  /** The parts. */
  readonly parts: readonly Part[];
  /** What is selected. */
  readonly selection: TextSelection;
  /** The look for what is typed next, if somebody chose one. */
  readonly next?: Look | undefined;
  /** The rules, the kinds and what is stored. */
  readonly setting: Setting;
}

/** Where a change comes from. */
export type Origin = 'type' | 'compose' | 'delete' | 'command' | 'paste' | 'drop' | 'undo' | 'rule';

/** Whether a part has a line that can be written in. */
export const isLine = (p: Part | undefined, setting: Setting): p is Part & { readonly runs: readonly Run[] } =>
  p?.runs !== undefined && !isNewer(p, setting.kinds);

/** Whether a part is a table that can be changed. */
export const isTable = (
  p: Part | undefined,
  setting: Setting,
): p is Part & { readonly rows: readonly Row[]; readonly columns: readonly Column[] } =>
  p?.kind === 'table' && !!p.rows?.length && !!p.columns?.length && !isNewer(p, setting.kinds);

/** A part with what belongs to it: from its place to the place behind the last. */
export type Block = readonly [from: number, to: number];

/** A selection from its start to its end, with the parts it touches. */
export interface TextRange {
  /** The first point. */
  readonly from: Point;
  /** The last point. */
  readonly to: Point;
  /** The place of the first part. */
  readonly first: number;
  /** The place of the last part. */
  readonly last: number;
}

/** A selection in the order of the text. A whole part is everything between its two sides. */
export function rangeOf(parts: readonly Part[], selection: TextSelection): TextRange {
  if (selection.kind !== 'text') {
    const at = indexOf(parts, selection.part);
    return { from: { part: selection.part, at: 0 }, to: { part: selection.part, at: 1 }, first: at, last: at };
  }
  const { anchor, head } = selection;
  const a = indexOf(parts, anchor.part);
  const b = anchor.part === head.part ? a : indexOf(parts, head.part);
  // within a cell the lines come before the letters
  const by = (anchor.line ?? 0) - (head.line ?? 0) || anchor.at - head.at;
  return a < b || (a === b && by <= 0)
    ? { from: anchor, to: head, first: a, last: b }
    : { from: head, to: anchor, first: b, last: a };
}

/** The nearest place in a table for a point in one of its cells. */
function inTable({ id, rows, columns }: Part & { rows: readonly Row[]; columns: readonly Column[] }, p: Point): Point {
  const row = rows.find((r) => r.id === p.row) ?? rows[0];
  const x = Math.max(
    0,
    columns.findIndex((c) => c.id === p.column),
  );
  const lines = row?.cells[x]?.lines ?? [];
  const line = Math.min(Math.max(0, p.line ?? 0), Math.max(0, lines.length - 1));
  const at = Math.min(Math.max(0, p.at), lengthOfRuns(lines[line]?.runs ?? []));
  return { part: id, row: row?.id ?? '', column: columns[x]?.id ?? '', line, at };
}

/**
 * The nearest selection that can stand in a text: points in a line, or beside an object. A caret beside an object goes
 * into the line there if there is one. Text from one cell to another is cells; from a cell to somewhere else, the whole table.
 */
export function settle(parts: readonly Part[], selection: TextSelection, setting: Setting): TextSelection {
  const first = parts[0];
  if (!first) return selection;
  const line = (i: number): boolean => isLine(parts[i], setting);
  const point = (p: Point): [Point, number] => {
    const i = indexOf(parts, p.part);
    const part = parts[i];
    if (!part) return [{ part: first.id, at: 0 }, 0];
    if (p.row !== undefined && isTable(part, setting)) return [inTable(part, p), i];
    const most = isLine(part, setting) ? lengthOfRuns(part.runs) : 1;
    return [{ part: part.id, at: Math.min(Math.max(0, p.at), most) }, i];
  };
  if (selection.kind !== 'text') {
    const i = indexOf(parts, selection.part);
    const part = parts[i];
    if (!part) return caret({ part: first.id, at: 0 });
    if (line(i)) return caret({ part: selection.part, at: 0 });
    if (selection.kind === 'cells' && isTable(part, setting)) {
      const [anchor, head] = [selection.anchor, selection.head].map((c): CellPlace => {
        const { row = '', column = '' } = inTable(part, { part: part.id, ...c, at: 0 });
        return { row, column };
      }) as [CellPlace, CellPlace];
      return { kind: 'cells', part: part.id, anchor, head };
    }
    return { kind: 'part', part: selection.part };
  }
  const [from, a] = point(selection.anchor);
  const [to, b] = point(selection.head);
  let [anchor, head] = [from, to];
  if (anchor.row !== undefined || head.row !== undefined) {
    if (a === b && anchor.row !== undefined && head.row !== undefined) {
      const { row, column = '' } = anchor;
      return row === head.row && column === head.column
        ? { kind: 'text', anchor, head }
        : {
            kind: 'cells',
            part: anchor.part,
            anchor: { row, column },
            head: { row: head.row, column: head.column ?? '' },
          };
    }
    if (a === b) return { kind: 'part', part: anchor.part };
    const side = (p: Point, before: boolean): Point => (p.row === undefined ? p : { part: p.part, at: before ? 0 : 1 });
    anchor = side(anchor, a < b);
    head = side(head, b < a);
  }
  if (a === b && !line(a) && anchor.at !== head.at) return { kind: 'part', part: anchor.part };
  if (!samePoint(anchor, head) || line(a)) return { kind: 'text', anchor, head };
  const beside = a + (anchor.at ? 1 : -1);
  const next = parts[beside];
  if (!next) return caret(anchor);
  if (isLine(next, setting)) return caret({ part: next.id, at: anchor.at ? 0 : lengthOfRuns(next.runs) });
  // between two objects there is one place, not two
  return anchor.at ? caret(anchor) : caret({ part: next.id, at: 1 });
}

/** The nearest point beside a part that goes: the end of the line above, else the start of the one below. */
export function beside(parts: readonly Part[], from: number, to: number, setting: Setting): Point | null {
  const above = parts[from - 1];
  if (isLine(above, setting)) return { part: above.id, at: lengthOfRuns(above.runs) };
  const below = parts[to];
  if (isLine(below, setting)) return { part: below.id, at: 0 };
  return above ? { part: above.id, at: 1 } : below ? { part: below.id, at: 0 } : null;
}

/**
 * A change that is being made: every call adds a step, and the selection goes along. The commands of the editor and those
 * of an application are made with it alone, so all are checked, normal and can be undone.
 */
export class Change {
  /** The steps so far. */
  readonly steps: Step[] = [];
  /** The state before the change. */
  readonly before: State;
  /** The parts after the steps so far. */
  parts: readonly Part[];
  /** What is selected after the steps so far. */
  selection: TextSelection;
  /** The look for what is typed next. */
  next: Look | undefined;
  /** Where the change comes from. */
  origin: Origin = 'command';
  /** The parts that steps touched. */
  readonly touched = new Set<string>();
  /**
   * What steps touched in tables, by the table's id: a cell as `row/column`, a row as `row/`, a column as `/column`, and `/` for
   * all of it. After a letter in one cell nobody has to look through all of them.
   */
  readonly cells = new Map<string, Set<string>>();
  /** Whether more than the text of lines changed. */
  shape = false;

  constructor(state: State) {
    this.before = state;
    this.parts = state.parts;
    this.selection = state.selection;
    this.next = state.next;
  }

  /** The rules, the kinds and what is stored. */
  get setting(): Setting {
    return this.before.setting;
  }

  /** The state after the steps so far. */
  get after(): State {
    return { parts: this.parts, selection: this.selection, next: this.next, setting: this.setting };
  }

  /** Applies a step. The other methods are shorter ways to make one. */
  step(step: Step): this {
    const was = this.parts;
    this.parts = apply(was, step);
    this.steps.push(step);
    const inside = cellsTouched(step);
    for (const [table, places] of inside) {
      const cells = this.cells.get(table) ?? new Set();
      this.cells.set(table, cells);
      for (const place of places) cells.add(place);
    }
    if (step.do !== 'text' && step.do !== 'lines' && !(step.do === 'set' && inside.length)) this.shape = true;
    if ('ids' in step && step.do === 'move') for (const id of step.ids) this.touched.add(id);
    else if (step.do === 'insert' || step.do === 'remove') for (const p of step.parts) this.touched.add(p.id);
    else {
      this.touched.add((step as { readonly part: string }).part);
      if (step.do === 'split' || step.do === 'join') this.touched.add(step.id);
    }
    const { selection } = this;
    if (selection.kind === 'text') {
      // most lines of a long selection have neither end of it
      const line = step.do === 'text' || step.do === 'set' ? step.part : undefined;
      if (line && line !== selection.anchor.part && line !== selection.head.part) return this;
      const { from } = rangeOf(was, selection);
      const only = isCaret(selection);
      const side = (p: Point): -1 | 1 => (only || p === from ? 1 : -1);
      this.selection = {
        kind: 'text',
        anchor: map(selection.anchor, step, side(selection.anchor)).point,
        head: map(selection.head, step, side(selection.head)).point,
      };
    } else if (step.do === 'remove' && step.to && step.parts.some((p) => p.id === selection.part))
      this.selection = caret(step.to);
    return this;
  }

  /** The part with an id. */
  part(id: string): Part | undefined {
    return this.parts[indexOf(this.parts, id)];
  }

  /** The runs of a line. */
  runs(place: Place): readonly Run[] {
    return lineAt(this.parts, place)?.runs ?? [];
  }

  /** Puts runs in the place of others. */
  text(place: Place, from: number, to: number, insert: readonly Run[]): this {
    if (from === to && insert.length === 0) return this;
    const { part, row, column, line } = place;
    const at = row === undefined ? { part } : { part, row, column: column ?? '', line: line ?? 0 };
    return this.step({ do: 'text', ...at, from, to, insert, was: sliceRuns(this.runs(place), from, to) });
  }

  /**
   * Changes members of a part or of a line in a cell; `null` takes one away. A line stays a line and an object an object:
   * another `kind` that doesn't fit changes nothing. What the new kind can't have goes when the change comes to its end, and
   * there an own kind says anew what its data says.
   */
  set(place: string | Place, members: Members): this {
    const at = typeof place === 'string' ? { part: place } : place;
    const line = lineAt(this.parts, at);
    const wanted = Object.fromEntries(
      Object.entries(members)
        .filter(([name]) => at.row === undefined || inCells.includes(name))
        .map(([name, value]) => [name, name === 'level' && value === 0 ? null : value]),
    ) as Members;
    if (!line || !changes(line, wanted)) return this;
    if (members.kind && members.kind !== line.kind && !this.canBe({ ...line, ...wanted } as Part, at)) return this;
    return this.step({ do: 'set', ...at, members: wanted, was: wereOf(line, wanted) });
  }

  /** Whether what a part has is what its kind needs. */
  private canBe(p: Part, { row }: Place): boolean {
    const place = blockOf(this.setting.kinds, p)?.place;
    if (row !== undefined) return ['paragraph', 'bullet', 'number'].includes(p.kind);
    if (place === 'object') return !p.runs && !p.rows;
    if (p.kind === 'image') return !!p.image && !p.runs && !p.rows;
    if (p.kind === 'table') return !!p.rows;
    return !!p.runs && (place === 'line' || builtin.includes(p.kind));
  }

  /** Exchanges lines of a cell, from the one at a place. */
  lines({ part, row = '', column = '', line = 0 }: Place, was: readonly Line[], lines: readonly Line[]): this {
    return this.step({ do: 'lines', part, row, column, from: line, was, lines });
  }

  /** Splits a line. In a part the longer half keeps the id; `lower` is what the lower half becomes. */
  split(place: string | Place, at: number, lower?: Members & { readonly kind: string }): this {
    const from = typeof place === 'string' ? { part: place } : place;
    const id = from.part;
    if (from.row !== undefined) {
      const line = lineAt(this.parts, from);
      if (!line?.runs) return this;
      const below = { ...without(line, 'start'), ...lower, runs: sliceRuns(line.runs, at) } as Line;
      return this.lines(from, [line], [{ ...line, runs: sliceRuns(line.runs, 0, at) }, below]);
    }
    const part = this.part(id);
    if (!part?.runs) return this;
    const same = without(part, 'id', 'runs', 'start');
    const keep = lengthOfRuns(part.runs) - at > at ? 'below' : 'above';
    return this.step({ do: 'split', part: id, id: newId(), keep, at, lower: (lower ?? same) as SplitStep['lower'] });
  }

  /** Joins a line with the one below. The upper one keeps its kind; of two parts the one with more text keeps its id. */
  join(place: string | Place): this {
    const from = typeof place === 'string' ? { part: place } : place;
    const upperId = from.part;
    if (from.row !== undefined) {
      const { line = 0 } = from;
      const [one, two] = cellAt(this.parts, from).slice(line, line + 2);
      if (!one?.runs || !two?.runs) return this;
      return this.lines(from, [one, two], [{ ...one, runs: [...one.runs, ...two.runs] }]);
    }
    const i = indexOf(this.parts, upperId);
    const upper = this.parts[i];
    const below = this.parts[i + 1];
    if (!upper?.runs || !below?.runs) return this;
    const { id, runs, ...lower } = below;
    const at = lengthOfRuns(upper.runs);
    const keep = lengthOfRuns(runs) > at ? 'below' : 'above';
    const [part, other] = keep === 'above' ? [upperId, id] : [id, upperId];
    return this.step({ do: 'join', part, id: other, keep, at, lower });
  }

  /** Puts parts below another one, or first with `null`. A part whose id is taken gets a new one. */
  insert(after: string | null, parts: readonly Part[]): this {
    if (parts.length === 0) return this;
    const taken = new Set(this.parts.map((p) => p.id));
    const fresh = parts.map((p) => {
      const id = taken.has(p.id) || !p.id ? newId() : p.id;
      taken.add(id);
      return id === p.id ? p : { ...p, id };
    });
    const at = after === null ? 0 : indexOf(this.parts, after) + 1;
    return this.step({ do: 'insert', after, parts: fresh, to: beside(this.parts, at, at, this.setting) });
  }

  /** Takes parts out, from a place to the one behind the last. If nothing is left, an empty paragraph is. */
  remove(from: number, to = from + 1): this {
    if (from >= to) return this;
    if (from === 0 && to >= this.parts.length)
      this.insert(this.parts.at(-1)?.id ?? null, [{ id: newId(), kind: 'paragraph', runs: [] }]);
    return this.step({
      do: 'remove',
      after: this.parts[from - 1]?.id ?? null,
      parts: this.parts.slice(from, to),
      to: beside(this.parts, from, to, this.setting),
    });
  }

  /** Moves parts below another one, or to the start with `null`. */
  move([from, to]: Block, after: string | null): this {
    const wasAfter = this.parts[from - 1]?.id ?? null;
    if (from >= to || after === wasAfter) return this;
    return this.step({ do: 'move', ids: this.parts.slice(from, to).map((p) => p.id), after, wasAfter });
  }

  /** Selects something. */
  select(selection: TextSelection): this {
    this.selection = settle(this.parts, selection, this.setting);
    return this;
  }

  /** Puts the caret somewhere. */
  caret(place: string | Place, at: number): this {
    return this.select(caret({ ...(typeof place === 'string' ? { part: place } : place), at }));
  }

  /** Takes out what is selected. The parts at both ends become one, with the kind of the first; cells are empty then. */
  clear(): this {
    const { selection } = this;
    if (selection.kind === 'cells') {
      const table = this.part(selection.part);
      for (const cell of table ? cellsOf(table, selection) : []) this.empty(cell);
      return this;
    }
    const range = rangeOf(this.parts, this.selection);
    if (!isCaret(this.selection)) this.cut(range);
    return this;
  }

  /** Takes out all that a cell has. */
  empty(cell: Place): this {
    const was = cellAt(this.parts, cell);
    if (was.length === 1 && was[0]?.kind === 'paragraph' && !was[0].style && !was[0].runs?.length) return this;
    return this.lines({ ...cell, line: 0 }, was, [{ kind: 'paragraph', runs: [] }]);
  }

  /** Takes out everything between two points. In a table both have to stand in one cell. */
  cut({ from, to, first, last }: TextRange): this {
    if (from.row !== undefined || to.row !== undefined) {
      if (!samePlace({ ...from, line: 0 }, { ...to, line: 0 })) return this;
      const { line: a = 0 } = from;
      const { line: b = 0 } = to;
      if (a < b) {
        this.text(placeOf(to), 0, to.at, []);
        this.text(placeOf(from), from.at, lengthOfRuns(this.runs(from)), []);
        const was = cellAt(this.parts, from).slice(a, b + 1);
        const runs = [...(was[0]?.runs ?? []), ...(was.at(-1)?.runs ?? [])];
        this.lines(from, was, [{ ...was[0], kind: was[0]?.kind ?? 'paragraph', runs }]);
      } else this.text(placeOf(from), from.at, to.at, []);
      return this.caret(placeOf(from), from.at);
    }
    const above = this.parts[first];
    const below = this.parts[last];
    if (!above || !below) return this;
    const start = isLine(above, this.setting);
    const end = isLine(below, this.setting);
    if (first === last) {
      if (start) return this.text(placeOf(from), from.at, to.at, []).caret(above.id, from.at);
      if (from.at === to.at) return this;
      return this.remove(first).select(this.selection);
    }
    if (end) this.text(placeOf(to), 0, to.at, []);
    if (start) this.text(placeOf(from), from.at, lengthOfRuns(above.runs), []);
    // an object goes if the selection covers it: from before it, or to behind it
    const top = start || from.at === 1 ? first + 1 : first;
    const bottom = end || to.at === 0 ? last : last + 1;
    this.remove(top, bottom);
    if (start && end) {
      const at = from.at;
      const lowerId = below.id;
      this.join(above.id);
      return this.caret(this.part(above.id) ? above.id : lowerId, at);
    }
    if (start) return this.caret(above.id, from.at);
    if (end) return this.caret(below.id, 0);
    return this.select(caret(from.at === 1 ? from : (beside(this.parts, top, top, this.setting) ?? from)));
  }

  /** Goes on with another change, which began where this one is now. */
  then(other: Change | undefined): this {
    if (!other) return this;
    for (const step of other.steps) this.step(step);
    this.next = other.next;
    return this.select(other.selection);
  }

  /**
   * Makes sure that there is a line to write in. Selected text goes; beside a selected object a paragraph begins, because
   * a picture isn't lost by one key.
   */
  line(): Point {
    if (this.selection.kind !== 'part') this.clear();
    if (this.selection.kind === 'cells')
      this.caret({ part: this.selection.part, ...this.firstCell(this.selection), line: 0 }, 0);
    const { selection } = this;
    const at = selection.kind === 'text' ? selection.head : { part: selection.part, at: 1 };
    const i = indexOf(this.parts, at.part);
    const part = this.parts[i];
    if (!part || at.row !== undefined || isLine(part, this.setting)) return at;
    const id = newId();
    const level = levelOf(part);
    this.insert(at.at ? part.id : (this.parts[i - 1]?.id ?? null), [
      { id, kind: 'paragraph', ...(level ? { level } : {}), runs: [] },
    ]);
    this.caret(id, 0);
    return { part: id, at: 0 };
  }

  private firstCell(selection: Extract<TextSelection, { kind: 'cells' }>): CellPlace {
    const table = this.part(selection.part);
    const [{ row, column } = selection.head] = table ? cellsOf(table, selection) : [];
    return { row, column };
  }
}

/** The cells, rows or columns that a step brings or changes, by their table. */
function cellsTouched(step: Step): [table: string, places: readonly string[]][] {
  if (step.do === 'insert') return step.parts.filter((p) => p.rows).map((p) => [p.id, ['/']]);
  if (step.do === 'text' || step.do === 'set' || step.do === 'lines')
    return step.row === undefined ? [] : [[step.part, [`${step.row}/${step.column ?? ''}`]]];
  if ((step.do !== 'rows' && step.do !== 'columns') || step.op !== 'in') return [];
  const { rows = [], columns = [] } = step;
  return [[step.part, [...rows.map((r) => `${r.id}/`), ...columns.map((c) => `/${c.column.id}`)]]];
}

/** What a line of a cell may have besides its text. */
export const inCells = ['kind', 'level', 'start', 'style'];

/** Begins a change of a state. */
export const changeOf = (state: State): Change => new Change(state);

/** The blocks that a selection touches, each with all that belongs to it, as one piece. */
export function blockOfSelection(state: State): Block {
  const { from, to, first, last } = rangeOf(state.parts, state.selection);
  // up to the very start of a part doesn't touch it
  const end = last > first && to.at === 0 && from.part !== to.part ? last - 1 : last;
  let behind = first;
  while (behind <= end) behind = endOf(state.parts, behind);
  return [first, behind];
}

/** The lines that a selection touches, by their place. */
export function linesOfSelection(state: State): (Part & { readonly runs: readonly Run[] })[] {
  const { to, first, last } = rangeOf(state.parts, state.selection);
  const end = last > first && to.at === 0 ? last - 1 : last;
  return state.parts.slice(first, end + 1).filter((p) => isLine(p, state.setting));
}

/** The stretches of letters that a selection covers, line by line. */
export function stretches(
  state: State,
): { part: Part & { readonly runs: readonly Run[] }; from: number; to: number }[] {
  const { from, to, first, last } = rangeOf(state.parts, state.selection);
  return state.parts
    .slice(first, last + 1)
    .map((part, n) => ({ part, n: n + first }))
    .filter((x): x is { part: Part & { readonly runs: readonly Run[] }; n: number } => isLine(x.part, state.setting))
    .map(({ part, n }) => ({
      part,
      from: n === first ? from.at : 0,
      to: n === last ? to.at : lengthOfRuns(part.runs),
    }));
}

/** The item that a line belongs to: the nearest one above that isn't deeper. */
export function ownerOf(parts: readonly Part[], at: number): Part | undefined {
  const level = levelOf(parts[at] ?? { kind: '' });
  if (!level) return undefined;
  for (let i = at - 1; i >= 0; i--) {
    const p = parts[i];
    if (p && isItem(p) && levelOf(p) <= level) return p;
    if (p && levelOf(p) === 0) return undefined;
  }
  return undefined;
}
