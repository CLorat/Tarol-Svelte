import { limits } from '../form/check.js';
import { isItem, levelOf, levelUnder, without } from '../form/lists.js';
import type { Line, Part, Run } from '../form/types.js';
import { sliceRuns } from '../model/runs.js';
import { readSigns } from './signs.js';

/** A part on its way in. */
export type Found = Part & {
  /** On a number: the one it had where it comes from. Without it it counts on. */
  readonly count?: number;
  /** The list it belongs to, by its name in Word. */
  readonly list?: string;
  /** The words below a picture or a table: they go where it goes. */
  readonly caption?: true;
};

const wordsOf = (runs: readonly Run[] = []): string => runs.map((r) => r.text ?? 'x').join('');

/**
 * Lines whose signs somebody typed become a list, as in plain text, if there are at least two: many a mail has its lists
 * like this, and web pages their steps with a line break between them.
 */
export function readTyped(parts: readonly Found[]): Found[] {
  const plain = (p: Found | undefined): boolean => p?.kind === 'paragraph' && !p.level && p.style === undefined;
  const out: Found[] = [];
  for (let at = 0; at < parts.length;) {
    const first = parts[at];
    if (first && !plain(first)) out.push(first);
    if (!first || !plain(first)) {
      at++;
      continue;
    }
    let to = at;
    while (plain(parts[to])) to++;
    const lines = parts.slice(at, to).flatMap((p): Found[] => {
      const all = wordsOf(p.runs).split('\n');
      const items = readSigns(all)?.filter(isItem).length ?? 0;
      if (items < 2) return [p];
      let from = 0;
      return all
        .map((line) => ({ ...p, runs: sliceRuns(p.runs ?? [], from, (from += line.length + 1) - 1) }))
        .filter((one) => wordsOf(one.runs).trim());
    });
    // only the first of its lines has the sign
    const typed = lines.map((p) => wordsOf(p.runs).split('\n', 1)[0] ?? '');
    const signs = readSigns(typed);
    if (!signs || signs.filter(isItem).length < 2) out.push(...lines);
    else {
      lines.forEach((p, i) => {
        const sign = signs[i];
        if (!sign || !isItem(sign)) return void out.push(p);
        const { start: said, ...like } = without(sign, 'runs');
        // another list may stand right before
        const start = said ?? (i === 0 && sign.kind === 'number' ? 1 : undefined);
        const skip = (typed[i]?.length ?? 0) - wordsOf(sign.runs).length;
        out.push({ ...p, ...like, ...(start ? { count: start } : {}), runs: sliceRuns(p.runs ?? [], skip) });
      });
    }
    at = to;
  }
  return out;
}

const loose = (p: Found | undefined): boolean => !!p && !p.level && (!p.runs || !!p.caption);

/**
 * Brings levels and numbers into the order of the stored form. A picture or a table without a level that stands between
 * two items of one list belongs to the upper one: in Word it is rarely set in, and yet it is a part of that step.
 */
export function inOrder<T extends Line>(found: readonly (T & Found)[]): T[] {
  const parts = [...found];
  const counts = [0, 0, 0, 0, 0];
  let above = 0;
  let item: Found | undefined;
  return parts.map((p, i) => {
    let level = p.kind === 'heading' ? 0 : levelUnder(p, above);
    if (above && item && !level && loose(p)) {
      let j = i + 1;
      while (loose(parts[j])) j++;
      const next = parts[j];
      const goesOn = next?.count !== undefined && next.count > 1 && next.count === (counts[levelOf(next)] ?? 0) + 1;
      if (next && isItem(next) && (goesOn || (next.list !== undefined && next.list === item.list))) level = above;
    }
    counts.fill(0, level + 1);
    above = level;
    const out = without(p, 'count', 'list', 'caption', 'start', 'level') as unknown as T;
    let start = {};
    if (p.kind === 'number') {
      const now = (counts[level] ?? 0) + 1;
      const count = p.count && p.count <= limits.start ? p.count : now;
      counts[level] = count;
      if (count !== now) start = { start: count };
    } else if (isItem(p) || !level) counts[level] = 0;
    if (isItem(p)) item = p;
    else if (!level) item = undefined;
    const rank = p.kind === 'heading' ? { level: p.level } : level ? { level } : {};
    return { ...out, ...rank, ...start };
  });
}
