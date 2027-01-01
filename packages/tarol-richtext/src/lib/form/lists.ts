import type { Line, Part } from './types.js';

/** The kinds that are built in. */
export const builtin: readonly string[] = ['heading', 'paragraph', 'bullet', 'number', 'image', 'table'];

/** Whether a kind is one of an application: `demo.check`. */
export const isOwn = (kind: string): boolean =>
  kind.includes('.') && /^[a-z][a-z0-9-]{0,19}\.[a-z][a-z0-9-]{0,39}$/.test(kind);

/** Whether a line is an item of a list. An own line with a level is one, whoever reads it. */
export const isItem = (p: Line): boolean =>
  p.kind === 'bullet' || p.kind === 'number' || (isOwn(p.kind) && p.runs !== undefined && !!p.level);

/** An object without some of its members. */
export function without<T extends object, K extends keyof T>(from: T, ...names: readonly K[]): Omit<T, K> {
  const out = { ...from };
  for (const name of names) Reflect.deleteProperty(out, name);
  return out;
}

/** How deep a line stands in a list, 0 to 4. */
export const levelOf = (p: Line): number => (p.kind === 'heading' ? 0 : Math.min(4, Math.max(0, p.level ?? 0)));

/** Things by their id. Of two with one id the first counts, as for the server. */
export const byId = <T extends { readonly id: string }>(list: readonly T[]): Map<string, T> =>
  new Map(list.toReversed().map((x) => [x.id, x]));

/** How deep a line may stand under one of level `above`: as deep as it is, if that fits. */
export const levelUnder = (p: Line, above: number): number =>
  isItem(p) ? Math.max(1, Math.min(above + 1, levelOf(p))) : Math.min(above, levelOf(p));

/** The numbers of the numbered items; 0 for every other line. */
export function numbers(lines: readonly Line[]): number[] {
  const counts = [0, 0, 0, 0, 0];
  return lines.map((p) => {
    const at = levelOf(p);
    counts.fill(0, at + 1);
    if (p.kind === 'number') return (counts[at] = p.start ?? (counts[at] ?? 0) + 1);
    if (isItem(p) || at === 0) counts[at] = 0;
    return 0;
  });
}

/**
 * How the numbers of a level are written, as HTML's `type` of a list says it: 1. and under it a. and i., so that "step 2" means
 * one step. The fourth level begins again with 1.
 */
export const typeOf = (level: number): 'a' | 'i' | undefined => (level === 2 ? 'a' : level === 3 ? 'i' : undefined);

/** A list of the outline: its items stand under each other. */
export interface OutlineList {
  /** `number` for a numbered list, else the kind of its items. */
  readonly list: string;
  /** How its numbers are written: 1. if missing. */
  readonly type: 'a' | 'i' | undefined;
  /** The items. */
  readonly items: readonly OutlineItem[];
}

/** An item of a list with what belongs to it. */
export interface OutlineItem {
  /** Where the item stands in the lines; -1 for a level that has no item of its own. */
  readonly at: number;
  /** Its number, 0 in a list without numbers. */
  readonly number: number;
  /** What belongs to it: a line by its place, or a deeper list. */
  readonly under: readonly OutlineNode[];
}

/** A line by its place in the list of lines, or a list. */
export type OutlineNode = number | OutlineList;

/** Nests the flat lines: items become lists, and what belongs to an item stands under it. */
export function outline(lines: readonly Line[]): OutlineNode[] {
  interface Open {
    list: string;
    type: 'a' | 'i' | undefined;
    items: { at: number; number: number; under: OutlineNode[] }[];
  }
  const top: OutlineNode[] = [];
  const count = numbers(lines);
  /** The open list of each level, from 1. */
  let open: Open[] = [];
  const under = (level: number): OutlineNode[] => open[level - 1]?.items.at(-1)?.under ?? top;
  lines.forEach((line, at) => {
    // an item that nobody gave a level is one all the same
    const level = isItem(line) ? Math.max(1, levelOf(line)) : levelOf(line);
    if (!isItem(line)) {
      open = open.slice(0, level);
      under(open.length).push(at);
      return;
    }
    open = open.slice(0, level);
    // a text of somebody else may jump over a level: that one gets an item without a line
    while (open.length < level - 1) {
      const list: Open = { list: 'bullet', type: undefined, items: [{ at: -1, number: 0, under: [] }] };
      under(open.length).push(list);
      open.push(list);
    }
    let list = open[level - 1];
    if (list?.list !== line.kind || line.start !== undefined) {
      open.length = level - 1;
      list = { list: line.kind, type: line.kind === 'number' ? typeOf(level) : undefined, items: [] };
      under(level - 1).push(list);
      open.push(list);
    }
    list.items.push({ at, number: count[at] ?? 0, under: [] });
  });
  return top;
}

/** The place behind a part and all that belongs to it: the deeper items, and what stands under them. */
export function endOf(parts: readonly Part[], at: number): number {
  const part = parts[at];
  if (!part) return at;
  let end = at + 1;
  if (!isItem(part)) return end;
  const level = levelOf(part);
  for (let next = parts[end]; next; next = parts[++end]) {
    const deep = levelOf(next);
    if (isItem(next) ? deep <= level : deep < level) break;
  }
  return end;
}
