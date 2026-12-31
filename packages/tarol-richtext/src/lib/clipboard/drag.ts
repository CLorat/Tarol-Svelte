import { isItem, levelOf, without } from '../form/lists.js';
import type { Part } from '../form/types.js';
import type { Lost } from '../model/allowed.js';
import { cellOf, sameCell } from '../model/cells.js';
import { changeOf, type Change, type State } from '../model/change.js';
import { takeOut } from '../model/commands.js';
import type { Gap } from '../model/objects.js';
import { caret, indexOf, isCaret, type Point, type TextSelection } from '../model/point.js';
import { lengthOfRuns } from '../model/runs.js';
import { map } from '../model/steps.js';
import { pasteSlice, takeIn, type Slice } from './slice.js';

/** Where something would drop: between two letters, or between two parts. */
export type Spot = Point | Gap;
export const isGap = (spot: Spot): spot is Gap => 'above' in spot;

/** Whether a piece goes between parts and not between letters: an object, or several lines from the start of the first to the end of the last. */
export const isWhole = ({ parts, open }: Slice): boolean =>
  parts.length > 0 && !open[0] && !open[1] && (parts.length > 1 || !parts[0]?.runs);

/** How deep something comes that drops into a gap: beside an item it belongs to that item, if there is one above. */
export function depthOf({ parts }: Pick<State, 'parts'>, { part, above }: Gap): number {
  const i = indexOf(parts, part);
  const before = parts[above ? i - 1 : i];
  return Math.min(levelOf(parts[i] ?? { kind: '' }), before ? levelOf(before) : 0);
}

/** Puts a part as deep as the others are where it comes to. */
const sink = (p: Part, by: number): Part => {
  const level = Math.max(isItem(p) ? 1 : 0, levelOf(p) + by);
  return { ...without(p, 'level'), ...(level ? { level } : {}) };
};

/** Whether a point lies within what is selected, or at an end of it. */
function isWithin({ parts }: State, spot: Point, selection: TextSelection): boolean {
  if (selection.kind !== 'text') return selection.part === spot.part;
  const { anchor, head } = selection;
  // the lines of one cell, else the parts: what stands in a table is between its two sides
  const inside = cellOf(selection) !== undefined;
  if (inside && !sameCell(anchor, spot)) return false;
  const order = (p: Point): readonly [number, number] =>
    inside ? [p.line ?? 0, p.at] : [indexOf(parts, p.part), p.row === undefined ? p.at : 0.5];
  const by = (a: Point, b: Point): number => {
    const [x, y] = [order(a), order(b)];
    return x[0] - y[0] || x[1] - y[1];
  };
  return by(anchor, spot) * by(head, spot) <= 0;
}

/**
 * What is dropped at a place. `from` says what becomes of what was dragged: `move`: it was selected in this text, and goes there;
 * `copy`: it stays, too. Nothing if it is dropped on itself. All of it is one change, and one undo takes it back.
 */
export function drop(state: State, slice: Slice, spot: Spot, how: 'move' | 'copy', lost: Lost): Change | undefined {
  const { parts, selection } = state;
  const moves = how === 'move';
  // a press in selected cells begins a new selection, so nobody drags them
  if (selection.kind === 'cells') return undefined;
  if (!isGap(spot)) {
    if (isCaret(selection) || (moves && isWithin(state, spot, selection))) return undefined;
    // it begins with what is selected, so that undo selects it again
    const change = changeOf(state);
    if (moves) change.then(takeOut(state, selection));
    let at = spot;
    for (const step of change.steps) at = map(at, step, 1).point;
    const put = pasteSlice({ ...change.after, selection: caret(at) }, slice, moves, lost);
    change.origin = 'paste';
    return change.then(put);
  }
  const first = slice.parts[0];
  if (!first) return undefined;
  const change = changeOf(state);
  change.origin = 'paste';
  const depth = depthOf(state, spot);
  const by = (isItem(first) ? Math.max(1, depth) : depth) - levelOf(first);
  const i = indexOf(parts, spot.part);
  const after = (spot.above ? parts[i - 1]?.id : spot.part) ?? null;
  const show = (ids: readonly string[]): Change => {
    const last = change.part(ids.at(-1) ?? '');
    if (!last) return change;
    if (ids.length === 1 && !last.runs) return change.select({ kind: 'part', part: last.id });
    return change.caret(last.id, last.runs ? lengthOfRuns(last.runs) : 1);
  };
  if (!moves) {
    const fresh = takeIn(state, slice.parts, false, lost).map((p) => sink(p, by));
    change.insert(after, fresh);
    const at = after === null ? 0 : indexOf(change.parts, after) + 1;
    return show(change.parts.slice(at, at + fresh.length).map((p) => p.id));
  }
  const ids = slice.parts.map((p) => p.id);
  const a = indexOf(parts, first.id);
  // lines of a cell are no parts
  if (a < 0) return undefined;
  // over itself nothing happens; right beside it only its depth may be another one
  if (ids.includes(spot.part)) return undefined;
  const stays = after === (parts[a - 1]?.id ?? null) || (after !== null && ids.includes(after));
  if (!stays) change.move([a, a + ids.length], after);
  for (const id of ids) {
    const p = change.part(id);
    if (p) change.set(id, { level: levelOf(sink(p, by)) || null });
  }
  return show(ids);
}
