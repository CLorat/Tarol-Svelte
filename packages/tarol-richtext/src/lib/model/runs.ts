import { normalRuns } from '../form/normal.js';
import type { Look, Run } from '../form/types.js';

/** Stands for a target or an own inline in the text of a line. No text can hold it (contract 1.3). */
export const atom = '\ufffc';

const sizeOf = (r: Run): number => r.text?.length ?? 1;

/** The length of a line: UTF-16 units, and 1 for each target and own inline. */
export const lengthOfRuns = (runs: readonly Run[]): number => runs.reduce((n, r) => n + sizeOf(r), 0);

/** The text of a line, one sign for each thing in it that isn't text. */
export const textOfRuns = (runs: readonly Run[]): string => runs.map((r) => r.text ?? atom).join('');

/** The runs between two places of a line. */
export function sliceRuns(runs: readonly Run[], from: number, to = Infinity): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const r of runs) {
    const end = at + sizeOf(r);
    if (end > from && at < to) {
      if (at >= from && end <= to) out.push(r);
      else out.push({ ...r, text: (r.text ?? '').slice(Math.max(0, from - at), to - at) });
    }
    at = end;
  }
  return out;
}

/** The runs of a line with something else between two places, in normal form. */
export const spliceRuns = (runs: readonly Run[], from: number, to: number, insert: readonly Run[]): readonly Run[] =>
  normalRuns([...sliceRuns(runs, 0, from), ...insert, ...sliceRuns(runs, to)]);

/** The run that the sign behind a place stands in. */
export function runAt(runs: readonly Run[], at: number): Run | undefined {
  let end = 0;
  if (at >= 0) for (const r of runs) if ((end += sizeOf(r)) > at) return r;
  return undefined;
}

/** Bold, italic and the style of a run, nothing else. */
export const lookOf = (r: Run): Look => ({
  ...(r.bold ? { bold: true } : {}),
  ...(r.italic ? { italic: true } : {}),
  ...(r.style === undefined ? {} : { style: r.style }),
});

/** Whether two looks are the same. */
export const sameLook = (a: Look | undefined, b: Look | undefined): boolean =>
  a === b || (!!a && !!b && !!a.bold === !!b.bold && !!a.italic === !!b.italic && a.style === b.style);

/**
 * What is typed looks like the letter before it; at a line's start, like the one behind; over other letters, like the
 * first of them. An address goes on only inside a link: behind its last letter it doesn't.
 */
export function lookForText(runs: readonly Run[], from: number, to: number, next?: Look): Look & Pick<Run, 'link'> {
  const before = runAt(runs, from - 1);
  const behind = runAt(runs, to);
  const like = (to > from ? runAt(runs, from) : undefined) ?? before ?? behind;
  const link = before?.link !== undefined && before.link === behind?.link ? { link: before.link } : {};
  if (next) return { ...next, ...link };
  if (!like) return link;
  const { style, ...rest } = lookOf(like);
  return { ...rest, ...(style === undefined || like.text === undefined ? {} : { style }), ...link };
}

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const words = new Intl.Segmenter(undefined, { granularity: 'word' });

/** Where the letter, the word or the line before or behind a place ends. */
export function nextPlace(text: string, at: number, unit: 'letter' | 'word' | 'line', back: boolean): number {
  if (back ? at <= 0 : at >= text.length) return at;
  if (unit === 'letter') {
    const letter = letters.segment(text).containing(back ? at - 1 : at);
    if (!letter) return at;
    return back ? letter.index : letter.index + letter.segment.length;
  }
  if (unit === 'line') {
    const end = back ? text.lastIndexOf('\n', at - 1) + 1 : text.indexOf('\n', at);
    // at the line's end already: the line break itself
    return end === at ? at + (back ? -1 : 1) : end < 0 ? text.length : end;
  }
  let place = at;
  while (back ? place > 0 : place < text.length) {
    const word = words.segment(text).containing(back ? place - 1 : place);
    if (!word) return place;
    const blank = !word.segment.trim();
    place = back ? word.index : word.index + word.segment.length;
    if (!blank) break;
  }
  return place;
}

/** Changes the look of the runs between two places. */
export const dressRuns = (runs: readonly Run[], from: number, to: number, change: (r: Run) => Run): readonly Run[] =>
  normalRuns(sliceRuns(runs, from, to).map(change));
