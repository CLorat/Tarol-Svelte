import { errorsOf, isAddress, isNewer, limits } from '../form/check.js';
import { partJson } from '../form/normal.js';
import { clean } from '../form/letters.js';
import { isItem, levelOf, without } from '../form/lists.js';
import { newId } from '../form/ids.js';
import type { Cell, Line, Part, Row, Run } from '../form/types.js';
import { nameOf } from '../form/words.js';
import { kindMembers, linesOfTable, type Lost } from '../model/allowed.js';
import { cellOf, inside, within } from '../model/cells.js';
import { changeOf, isLine, isTable, rangeOf, type Change, type Setting, type State } from '../model/change.js';
import { commands, typeRuns } from '../model/commands.js';
import {
  caret,
  cellAt,
  cellsOf,
  cornersOf,
  indexOf,
  isCaret,
  lineAt,
  samePlace,
  type CellPlace,
  type TextSelection,
} from '../model/point.js';
import { addressIn } from '../model/rules.js';
import { lengthOfRuns, sliceRuns } from '../model/runs.js';
import { emptyCell, growBy, touchedOf, type Touched } from '../model/table.js';
import { readSigns } from './signs.js';
import { readTabs } from './tabs.js';

/** A piece of a text, on its way to another place. */
export interface Slice {
  /** The parts. */
  readonly parts: readonly Part[];
  /** Whether the first and the last part are only a piece of a line. */
  readonly open: readonly [first: boolean, last: boolean];
}

/** What is selected; nothing for a caret. */
export function sliceOf(state: State): Slice | undefined {
  const { selection } = state;
  if (selection.kind === 'cells') return cellsAsTable(state, selection);
  if (cellOf(selection)) {
    // lines of a cell have no ids of their own
    const taken = sliceOf(inside(state));
    return taken && { ...taken, parts: taken.parts.map((p) => ({ ...p, id: '' })) };
  }
  const { from, to, first, last } = rangeOf(state.parts, state.selection);
  const parts: Part[] = [];
  const open: [boolean, boolean] = [false, false];
  for (let i = first; i <= last; i++) {
    const p = state.parts[i];
    if (!p) continue;
    if (!isLine(p, state.setting)) {
      if ((i > first || from.at === 0) && (i < last || to.at === 1)) parts.push(p);
      continue;
    }
    const length = lengthOfRuns(p.runs);
    const a = i === first ? from.at : 0;
    const b = i === last ? to.at : length;
    if (i === first) open[0] = a > 0 || (first === last && b < length);
    if (i === last) open[1] = b < length || (first === last && a > 0);
    if (first === last && a === b) return undefined;
    parts.push(a > 0 || b < length ? { ...p, runs: sliceRuns(p.runs, a, b) } : p);
  }
  return parts.length ? { parts, open } : undefined;
}

/** The selected cells as a table of their own. */
function cellsAsTable(state: State, selection: Extract<TextSelection, { kind: 'cells' }>): Slice | undefined {
  const table = state.parts[indexOf(state.parts, selection.part)];
  if (!table) return undefined;
  const { rows, columns } = cornersOf(table, selection);
  const only = rows[1] - rows[0] === 1 && columns[1] - columns[0] === 1;
  const cell = only ? table.rows?.[rows[0]]?.cells[columns[0]] : undefined;
  // one cell is what stands in it
  if (cell) return linesOf(cell);
  const { head } = table;
  const part: Part = {
    ...without(without(table, 'level'), 'head'),
    id: '',
    columns: table.columns?.slice(...columns) ?? [],
    ...(head && rows[0] === 0 ? { head } : {}),
    rows: (table.rows ?? []).slice(...rows).map((r) => ({ ...r, cells: r.cells.slice(...columns) })),
  };
  return { parts: [part], open: [false, false] };
}

/** Whether a text of these parts could be stored at all. */
export function fits(parts: readonly Part[]): boolean {
  let bytes = 0;
  // the ids are still missing
  for (const p of parts) bytes += new TextEncoder().encode(partJson(p)).length + 9;
  return parts.length <= limits.parts && bytes <= limits.bytes;
}

/** What the end of a change takes away or puts right by itself. */
const mended = 'NotAllowed StyleNotAllowed Address Character Level Alt AltTooLong TooLong'.split(' ');

/**
 * A piece may come from anywhere, also from a page that wants to break the text. What is no part becomes its words: a text
 * with it couldn't be saved.
 */
function sound(p: Part, { rules, kinds, names }: Setting, lost: Lost): readonly Part[] {
  const one = { v: 1, parts: [{ ...p, id: 'aaaaaa' }] };
  if (errorsOf(rules, one, { kinds }, (code) => !mended.includes(code)).length === 0) return [p];
  lost.newer++;
  const lines = p.rows ? linesOfTable(p) : p.runs ? [p] : [];
  return lines
    .map(({ runs = [] }) => ({
      id: '',
      kind: 'paragraph',
      runs: runs.map((r) => ({ text: r.text ?? r.alt ?? nameOf(names, r) })),
    }))
    .filter((line) => line.runs.some((r) => r.text));
}

/** What of a piece can come into a text. `keep`: the parts keep their ids. */
export function takeIn(state: State, all: readonly Part[], keep: boolean, lost: Lost): readonly Part[] {
  const { kinds } = state.setting;
  const there = new Set(state.parts.map((p) => p.id));
  return all
    .filter((p) => {
      const stays = !isNewer(p, kinds) || (keep && !there.has(p.id));
      if (!stays) lost.newer++;
      return stays;
    })
    .flatMap((p) => (keep ? [p] : sound(p, state.setting, lost).map((x) => ({ ...x, id: '' }))));
}

/**
 * Puts a piece of a text where the caret is, in the place of what is selected. One line stays in the line. Of more, the
 * first goes on in the line above the caret and the last in the one below it.
 *
 * `keep`: the piece was cut out of this very text, so its parts get their ids again if these are free. A part of a newer
 * version can only be moved like this, never copied.
 */
export function pasteSlice(state: State, { parts: all, open }: Slice, keep: boolean, lost: Lost): Change | undefined {
  const parts = [...takeIn(state, all, keep, lost)];
  const [first] = parts;
  let last = parts.at(-1);
  if (!first || !last) return undefined;
  if (state.selection.kind === 'cells' || cellOf(state.selection)) return intoTable(state, { parts, open }, lost);
  const line = (p: Part | undefined): p is Part & { readonly runs: readonly Run[] } => isLine(p, state.setting);

  const change = changeOf(state);
  if (state.selection.kind === 'text') change.clear();
  const { selection } = change;
  const point = selection.kind === 'text' ? selection.head : { part: selection.part, at: 1 };
  const i = indexOf(change.parts, point.part);
  const here = change.parts[i];
  if (parts.length === 1 && line(first) && (open[0] || (line(here) && here.runs.length > 0))) {
    const runs = typeRuns(state, () => first.runs, 'paste');
    return runs;
  }
  change.origin = 'paste';
  // what comes into the words of a step belongs to the step, up to a heading or to steps of its own
  const depth = here && line(here) ? levelOf(here) : 0;
  if (depth)
    for (const [n, p] of parts.entries()) {
      if (isItem(p) || p.kind === 'heading') break;
      if (!levelOf(p)) parts[n] = { ...p, level: depth };
    }
  let after = point.at ? point.part : (change.parts[i - 1]?.id ?? null);
  if (!line(here)) return end(change, parts, after);

  const length = lengthOfRuns(here.runs);
  const mid = [...parts];
  /** The rest goes as deep as the first item went. A heading ends the list, and has a rank, not a level. */
  const sink = (): void => {
    const by = isItem(here) && isItem(first) ? levelOf(here) - levelOf(first) : 0;
    if (by)
      for (const [n, p] of mid.entries()) {
        if (p.kind === 'heading') break;
        mid[n] = { ...p, level: Math.max(isItem(p) ? 1 : 0, levelOf(p) + by) };
      }
  };
  if (length === 0 && !(open[0] && line(first))) {
    // an empty line was only the place for what comes; a list goes on as deep as the item was
    sink();
    end(change, mid, here.id);
    return change.remove(i);
  }
  const above = point.at > 0 || length === 0;
  const below = point.at < length;
  if (above && below) change.split(here.id, point.at);
  const upper = above ? change.parts[i] : undefined;
  const lower = below ? change.parts[above ? i + 1 : i] : undefined;
  after = upper?.id ?? change.parts[i - 1]?.id ?? null;
  if (upper && line(first)) {
    mid.shift();
    change.text({ part: upper.id }, point.at, point.at, first.runs);
    // what was under the first item stays under it
    sink();
  }
  last = mid.at(-1);
  if (!lower || !line(last)) {
    if (mid.length === 0 && upper) return change.caret(upper.id, lengthOfRuns(change.runs({ part: upper.id })));
    return end(change, mid, after);
  }
  mid.pop();
  change.text({ part: lower.id }, 0, 0, last.runs);
  if (above) {
    change.set(lower.id, kindMembers(last.kind, without(last, 'id', 'kind', 'runs')));
  }
  const at = lengthOfRuns(last.runs);
  return change.insert(after, mid).caret(lower.id, at);
}

/** The lines of a cell as a piece of text. */
const linesOf = ({ lines }: Cell): Slice => ({
  parts: lines.map((l) => ({ runs: [], ...l, id: '' })),
  open: [true, true],
});

/** Puts a piece into a cell, or into those that are selected. */
function intoTable(state: State, { parts, open }: Slice, lost: Lost): Change | undefined {
  const { selection } = state;
  const touched = touchedOf(state);
  if (!touched) return undefined;
  const { table } = touched;
  const [first] = parts;
  const grid = parts.length === 1 ? first?.rows : undefined;
  if (grid && (grid.length > 1 || (grid[0]?.cells.length ?? 0) > 1)) return fillCells(state, touched, grid, lost);
  const cells = selection.kind === 'cells' ? cellsOf(table, selection) : [];
  const piece = grid?.[0]?.cells[0] ? linesOf(grid[0].cells[0]) : { parts, open };
  // no pictures and no objects in a cell: they come below the table
  const apart = piece.parts.filter((p) => !p.runs && !p.rows);
  const words: Slice = { ...piece, parts: piece.parts.filter((p) => p.runs ?? p.rows) };
  const paste = (s: State): Change | undefined => pasteSlice(s, words, false, lost);
  const change = changeOf(state);
  change.origin = 'paste';
  if (words.parts.length) {
    if (cells.length > 1) {
      // one value for all of them
      change.clear();
      for (const cell of cells) {
        const caretThere = caret({ ...cell, line: 0, at: 0 });
        const did = within({ ...change.after, selection: caretThere }, paste, { lost });
        for (const step of did?.steps ?? []) change.step(step);
      }
      change.select(selection);
    } else {
      if (selection.kind === 'cells') change.clear().caret({ part: table.id, ...selection.head, line: 0 }, 0);
      change.then(within(change.after, paste, { lost }));
    }
  }
  if (apart.length) {
    const level = levelOf(table);
    end(
      change,
      apart.map((p) => ({ ...without(p, 'level'), ...(level ? { level } : {}) })),
      table.id,
    );
  }
  return change;
}

/** Fills cells from the first selected one to the right and down. What is missing is added, up to the limits. */
function fillCells(state: State, touched: Touched, grid: readonly Row[], lost: Lost): Change {
  const { table, rows, columns } = touched;
  const change = changeOf(state);
  change.origin = 'paste';
  const wide = Math.max(...grid.map((r) => r.cells.length));
  const at = { part: table.id, ...touched.head, line: 0, at: 0 };
  const grow = (name: 'rows' | 'columns', from: number, count: number): number => {
    const now = change.part(table.id);
    if (!isTable(now, state.setting)) return 0;
    const there = now[name].length;
    const missing = Math.max(0, Math.min(limits[name], from + count) - there);
    if (missing) {
      const fresh = Array.from({ length: missing }, () => ({ id: newId() }));
      growBy(change, now, name, fresh, now[name].at(-1)?.id ?? null, at);
    }
    const fits = Math.min(count, there + missing - from);
    lost.cut += count - fits;
    return fits;
  };
  const across = grow('columns', columns[0], wide);
  const down = grow('rows', rows[0], grid.length);
  const now = change.part(table.id);
  const place = (y: number, x: number): CellPlace => ({
    row: now?.rows?.[rows[0] + y]?.id ?? '',
    column: now?.columns?.[columns[0] + x]?.id ?? '',
  });
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++) {
      const cell = { part: table.id, ...place(y, x) };
      const lines = grid[y]?.cells[x]?.lines ?? emptyCell.lines;
      change.lines({ ...cell, line: 0 }, cellAt(change.parts, cell), lines);
    }
  return change.select({ kind: 'cells', part: table.id, anchor: place(0, 0), head: place(down - 1, across - 1) });
}

/** Puts whole parts below another one, and the caret behind the last. */
function end(change: Change, parts: readonly Part[], after: string | null): Change {
  change.insert(after, parts);
  const from = after === null ? 0 : indexOf(change.parts, after) + 1;
  const last = change.parts[from + parts.length - 1];
  if (!last) return change;
  return change.caret(last.id, isLine(last, change.setting) ? lengthOfRuns(last.runs) : 1);
}

/** The address that some words are, and nothing else. */
function addressOf(typed: string): string | undefined {
  const found = isAddress(typed) ? typed : addressIn(typed)?.address;
  return found === typed || found === `https://${typed}` ? found : undefined;
}

/** An address that is pasted alone: words that are selected get it, and at a caret it is written with a link. */
function linked(state: State, typed: string): Change | undefined {
  const found = addressOf(typed);
  if (!found || !state.setting.rules.webLinks) return undefined;
  const { selection } = state;
  const words = selection.kind === 'text' && samePlace(selection.anchor, selection.head) && !isCaret(selection);
  const arg = words ? found : { address: found, words: typed };
  // in a link somebody writes on
  if (!words && isCaret(selection) && commands['link']?.on?.(state)) return undefined;
  const change = commands['link']?.run(state, arg);
  if (change) change.origin = 'paste';
  return change;
}

/**
 * Puts plain text where the caret is. Each line becomes a part, or an item if the caret stands in a list or the line begins
 * with the sign of one: "1. ", "- ". Nothing of it if no text could have so much.
 */
export function pasteText(state: State, text: string, lost: Lost): Change | undefined {
  if (new TextEncoder().encode(text).length > limits.bytes) {
    lost.tooLong = 1;
    return undefined;
  }
  const lines = clean(text.replace(/\r\n?/g, '\n').normalize('NFC')).split('\n');
  // what is copied from a table or an editor often ends with a line break that nobody meant
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  if (lines.length === 1) {
    if (!lines[0]) return undefined;
    const typed = lines[0];
    if (state.selection.kind === 'cells') {
      const link = state.setting.rules.webLinks ? addressOf(typed.trim()) : undefined;
      const runs = [{ text: link ? typed.trim() : typed, ...(link ? { link } : {}) }];
      return pasteSlice(state, { parts: [{ id: '', kind: 'paragraph', runs }], open: [true, true] }, false, lost);
    }
    return (
      linked(state, typed.trim()) ??
      typeRuns(state, ({ link, ...look }) => [{ text: typed, ...look, ...(link ? { link } : {}) }], 'paste')
    );
  }
  const here = rangeStart(state);
  const put = (slice: Slice): Change | undefined => {
    if (fits(slice.parts)) return pasteSlice(state, slice, false, lost);
    lost.tooLong = 1;
    return undefined;
  };
  const table = state.setting.rules.tables ? readTabs(lines, lost) : undefined;
  if (table) return put({ parts: [table], open: [false, false] });
  // where the field has no lists, the signs stay as they were typed
  const list = state.setting.rules.lists ? readSigns(lines, here && isText(here) ? here : undefined) : undefined;
  if (list) return put({ parts: list, open: [!isItem(list[0] ?? { kind: '' }), true] });
  const like =
    here && isText(here)
      ? { kind: here.kind, level: levelOf(here), ...(here.style ? { style: here.style } : {}) }
      : { kind: 'paragraph' };
  const parts = lines.map((typed): Part => ({ id: '', ...like, runs: typed ? [{ text: typed }] : [] }));
  return put({ parts, open: [true, true] });
}
const isText = (p: Line): boolean => ['bullet', 'number', 'paragraph'].includes(p.kind);

/** The line that a selection begins in. */
function rangeStart({ parts, selection }: State): Line | undefined {
  if (selection.kind === 'cells') return undefined;
  const { from } = rangeOf(parts, selection);
  return lineAt(parts, from);
}
