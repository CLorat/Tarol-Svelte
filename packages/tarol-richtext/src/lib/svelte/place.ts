import { cellAt, samePlace, type Place, type Point, type TextSelection } from '../model/point.js';
import { runAt, sliceRuns, textOfRuns } from '../model/runs.js';
import type { Line, Part, Run } from '../form/types.js';

/** The web address at the caret or in the selection, and the words that it stands or would stand on. */
export interface LinkHere {
  /** The address; empty if there is none yet. */
  readonly address: string;
  /** Where it begins. */
  readonly at?: Point;
  /** The words; nothing if the selection goes over more than one line, so they can't be changed. */
  readonly words?: string;
}

const lineOf = (parts: readonly Part[], place: Place): Line | undefined =>
  place.row === undefined ? parts.find((p) => p.id === place.part) : cellAt(parts, place)[place.line ?? 0];

/** What the dialog of an address begins with. */
export function linkHere(parts: readonly Part[], selection: TextSelection): LinkHere {
  if (selection.kind !== 'text') return { address: '' };
  const { anchor, head } = selection;
  const runs = lineOf(parts, head)?.runs ?? [];
  if (!samePlace(anchor, head)) return { address: '' };
  let [from, to] = [Math.min(anchor.at, head.at), Math.max(anchor.at, head.at)];
  const address = runAt(runs, from)?.link ?? (from === to ? runAt(runs, from - 1)?.link : undefined);
  if (address !== undefined && from === to) {
    while (runAt(runs, from - 1)?.link === address) from--;
    while (runAt(runs, to)?.link === address) to++;
  }
  return { address: address ?? '', at: { ...head, at: from }, words: say(sliceRuns(runs, from, to)) };
}
const say = (runs: readonly Run[]): string => textOfRuns(runs).replaceAll('\ufffc', '');
