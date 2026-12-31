import { hadOf, type TextRules } from '../form/check.js';
import { without } from '../form/lists.js';
import type { Line, Part } from '../form/types.js';
import type { Lost } from './allowed.js';
import { changeOf, inCells, type Change, type Setting, type State } from './change.js';
import { finish } from './normalise.js';
import { cellAt, cellsOf, indexOf, samePlace, type Place, type Point, type TextSelection } from './point.js';
import { lengthOfRuns } from './runs.js';
import { apply } from './steps.js';

/** The lines of a cell, or of several, as a text of their own, and the way back into the table. */
interface Inside {
  /** The lines as parts, and what of them is selected. */
  readonly state: State;
  /** The change of the table that is the same as one of these lines. */
  lift(change: Change): Change;
}

const line = (id: string, l: Line): Part => ({ ...l, id, runs: l.runs ?? [] });
/** The line that a part is in a cell: what only parts have, such as the data of an own kind, stays outside. */
const bare = (p: Part): Line =>
  Object.fromEntries(
    Object.entries(p).filter(([name]) => name === 'runs' || inCells.includes(name)),
  ) as unknown as Line;

const were = new WeakMap<Part, Part>();
/** What a line of a stored table may keep: what the table had anywhere. It never was a table itself. */
function storedLine(table: Part | undefined): Part | undefined {
  if (!table) return undefined;
  let was = were.get(table);
  if (!was) {
    const { rows = [] } = table;
    const runs = rows.flatMap((r) => r.cells.flatMap((c) => c.lines.flatMap((l) => l.runs ?? [])));
    were.set(table, (was = { id: '', kind: 'paragraph', runs }));
  }
  return was;
}

/** What a cell may have: lines of text and lists, no headings, no pictures and no blocks. */
function settingIn(setting: Setting, table: Part): Setting {
  const old = setting.stored.get(table.id);
  const had = hadOf(old);
  const { rules: all } = setting;
  const rules: TextRules = {
    ...without(all, 'blocks'),
    headings: [],
    tables: false,
    images: false,
    lists: !!all.lists || had.lists,
    paragraphStyles: [...(all.paragraphStyles ?? []), ...[...had.styles].filter((s) => s !== undefined)],
  };
  const was = storedLine(old);
  return { ...setting, rules, stored: { get: () => was } };
}

/** The cell that a selection stands in, if it is text in one. */
export const cellOf = (s: TextSelection): Omit<Required<Place>, 'line'> | undefined =>
  s.kind === 'text' && s.anchor.row !== undefined && s.anchor.column !== undefined
    ? { part: s.anchor.part, row: s.anchor.row, column: s.anchor.column }
    : undefined;

/** The text of one cell. */
function one(state: State, selection: TextSelection): Inside | undefined {
  const at = cellOf(selection);
  const table = at && state.parts[indexOf(state.parts, at.part)];
  if (!table || selection.kind !== 'text') return undefined;
  const parts = cellAt(state.parts, at).map((l, i) => line(String(i), l));
  const into = ({ line: i = 0, at: offset }: Point): Point => ({ part: String(i), at: offset });
  const outer = { ...state, parts, setting: settingIn(state.setting, table) };
  return {
    state: { ...outer, selection: { kind: 'text', anchor: into(selection.anchor), head: into(selection.head) } },
    lift(change) {
      const out = changeOf(state);
      let now = change.before.parts;
      for (const step of change.steps) {
        const was = now;
        now = apply(was, step);
        if (step.do === 'text' || step.do === 'set') {
          const place = { ...at, line: indexOf(was, step.part) };
          if (step.do === 'text') out.text(place, step.from, step.to, step.insert);
          else out.set(place, step.members);
          continue;
        }
        // the lines from the first that is another one to the last
        let from = 0;
        while (from < Math.min(was.length, now.length) && was[from] === now[from]) from++;
        let behind = 0;
        const most = Math.min(was.length, now.length) - from;
        while (behind < most && was.at(-1 - behind) === now.at(-1 - behind)) behind++;
        out.lines(
          { ...at, line: from },
          was.slice(from, was.length - behind).map(bare),
          now.slice(from, now.length - behind).map(bare),
        );
      }
      const back = (p: Point): Point => ({ ...at, line: Math.max(0, indexOf(change.parts, p.part)), at: p.at });
      const { selection: s } = change;
      out.selection =
        s.kind === 'text'
          ? { kind: 'text', anchor: back(s.anchor), head: back(s.head) }
          : { kind: 'text', anchor: back({ part: s.part, at: 0 }), head: back({ part: s.part, at: 0 }) };
      return carry(change, out);
    },
  };
}
function carry(from: Change, to: Change): Change {
  to.origin = from.origin;
  to.next = from.next;
  return to;
}

/** All lines of the selected cells, one below the other: for what changes lines and leaves them where they are. */
function many(state: State): Inside | undefined {
  const { selection } = state;
  if (selection.kind !== 'cells') return undefined;
  const table = state.parts[indexOf(state.parts, selection.part)];
  if (!table) return undefined;
  const places: Place[] = [];
  const parts: Part[] = [];
  for (const cell of cellsOf(table, selection))
    cellAt(state.parts, cell).forEach((l, i) => {
      parts.push(line(String(places.length), l));
      places.push({ ...cell, line: i });
    });
  // a selection up to the start of a line doesn't touch it: behind the last there is one more, so that all are touched
  const end = 'end';
  parts.push({ id: end, kind: 'paragraph', runs: [] });
  return {
    state: {
      parts,
      selection: { kind: 'text', anchor: { part: '0', at: 0 }, head: { part: end, at: 0 } },
      setting: settingIn(state.setting, table),
    },
    lift(change) {
      const out = changeOf(state);
      for (const step of change.steps) {
        const place = 'part' in step ? places[Number(step.part)] : undefined;
        if (!place) continue;
        if (step.do === 'text') out.text(place, step.from, step.to, step.insert);
        else if (step.do === 'set') out.set(place, step.members);
      }
      return carry(change, out);
    },
  };
}

/**
 * A cell is a small text of its own: whoever changes text there gets its lines as parts, and what they do is done in the
 * table. So everything that works in a paragraph works in a cell, and is written once. Outside of a table it is the text itself.
 */
export function within(
  state: State,
  make: (inside: State) => Change | undefined,
  o: { readonly selection?: TextSelection; readonly lost?: Lost } = {},
): Change | undefined {
  const { selection = state.selection } = o;
  const inside = selection.kind === 'cells' ? many(state) : one(state, selection);
  if (!inside) return make(state);
  const change = make(inside.state);
  if (!change) return undefined;
  // where lists begin and how deep they are is right again in the cell, too
  return inside.lift(selection.kind === 'cells' ? change : finish(change, o.lost));
}

/** The lines that a selection is about, as a text of their own if they stand in a table. */
export const inside = (state: State): State => (many(state) ?? one(state, state.selection))?.state ?? state;

/** Does the same in every selected cell, each with all of its text selected. */
export function eachCell(state: State, make: (inside: State) => Change | undefined): Change | undefined {
  const { selection, parts } = state;
  const table = parts[indexOf(parts, selection.kind === 'cells' ? selection.part : '')];
  if (selection.kind !== 'cells' || !table) return within(state, make);
  const change = changeOf(state);
  for (const cell of cellsOf(table, selection)) {
    const did = within(state, make, { selection: allOf(cell, cellAt(parts, cell)) });
    for (const step of did?.steps ?? []) change.step(step);
  }
  return change.steps.length ? change : undefined;
}

/** All of the text of a cell. */
export function allOf(cell: Place, lines: readonly Line[]): TextSelection {
  const last = lines.length - 1;
  return {
    kind: 'text',
    anchor: { ...cell, line: 0, at: 0 },
    head: { ...cell, line: last, at: lengthOfRuns(lines[last]?.runs ?? []) },
  };
}

/** Whether two places are in one cell. */
export const sameCell = (a: Place, b: Place): boolean => samePlace({ ...a, line: 0 }, { ...b, line: 0 });
