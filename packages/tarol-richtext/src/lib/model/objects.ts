import { allowsKind, limits } from '../form/check.js';
import { levelOf, without } from '../form/lists.js';
import type { Part } from '../form/types.js';
import { isLine, rangeOf, type Change, type State } from './change.js';
import { indexOf, isCaret } from './point.js';

/** Where something comes that is no line: above or below a part, or in its place. */
export interface Gap {
  /** The part beside it. */
  readonly part: string;
  /** Whether it comes above the part; else below it. */
  readonly above: boolean;
  /** Whether the part is an empty paragraph, which was only the place for it. */
  readonly instead: boolean;
}

/**
 * Where an object comes that somebody puts in: in the place of an empty paragraph, else below all of the line. So a picture of a
 * step doesn't tear its sentence apart. From a cell it goes below the table. `start`: above a line if the caret stands at its
 * start.
 */
export function gapOf({ parts, selection, setting }: State, start = false): Gap {
  const { last, to } = rangeOf(parts, selection);
  const part = parts[last];
  const at = { part: part?.id ?? '', above: false, instead: false };
  if (isLine(part, setting) && !part.runs.length) return { ...at, instead: part.kind === 'paragraph' };
  const first = isCaret(selection) && to.at === 0 && to.row === undefined;
  return { ...at, above: first && (start || !isLine(part, setting)) };
}

/** Puts an object into a gap. It belongs to the item that the part there is, or belongs to. */
export function putIn(change: Change, gap: Gap, object: Part): Change {
  const at = change.parts.findIndex((p) => p.id === gap.part);
  const beside = change.parts[at];
  const level = object.level ?? levelOf(beside ?? { kind: '' });
  change.insert((gap.above ? change.parts[at - 1]?.id : beside?.id) ?? null, [
    { ...without(object, 'level'), ...(level ? { level } : {}) },
  ]);
  // the empty paragraph that the caret stood in was the place for it
  if (gap.instead && beside?.kind === 'paragraph' && beside.runs?.length === 0)
    change.remove(indexOf(change.parts, beside.id));
  return change;
}

/** Whether another picture may come into a text. */
export const roomForPicture = (state: State): boolean =>
  allowsKind(state.setting.rules, { kind: 'image' }) &&
  state.parts.filter((p) => p.image !== undefined).length < limits.images;
