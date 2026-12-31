import { limits } from '../form/check.js';
import { has, says, type Tag } from './read-html.js';
import type { Styles } from './read-style.js';

/** A cell of a pasted table, in the place where it begins. */
export interface Spot {
  readonly tag: Tag;
  /** Whether it covered more than one cell. */
  readonly merged: boolean;
}

/** A pasted table as rows of cells. A place that another cell covered is empty. */
export interface Grid {
  readonly rows: readonly (readonly (Spot | undefined)[])[];
  readonly columns: number;
  /** How many more rows there were. */
  readonly more: number;
  /** Whether the first row is said to be the head. */
  readonly head: boolean;
  /** Rows and columns that nobody saw, although something stands in them. */
  readonly hidden: number;
  /** What stands above it: its caption, and words in it that stand in no cell. A browser shows them there. */
  readonly captions: readonly Tag[];
}

/** No cell covers more, whatever it says of itself. */
const widest = 1000;

/** Reads the first 200 rows of a table and takes merged cells apart: the first gets what stands in them. */
export function gridOf(table: Tag, styles: Styles): Grid {
  const rows: Tag[] = [];
  const captions: Tag[] = [];
  const unseen = new Set<number>();
  let hidden = 0;
  let head = false;
  let column = 0;
  const stray = (what: Tag | string): void => {
    const div: Tag = { name: 'div', attributes: new Map(), inner: [what] };
    if (says(div)) captions.push(div);
  };
  const read = (tag: Tag): void => {
    for (const inner of tag.inner) {
      if (typeof inner === 'string') stray(inner);
      else if (inner.name === 'caption') captions.push(inner);
      else if (inner.name === 'col') {
        const span = Math.min(widest, Number(inner.attributes.get('span')) || 1);
        for (let i = 0; i < span; i++, column++) if (styles.of(inner).get('display') === 'none') unseen.add(column);
      } else if (inner.name !== 'tr') {
        if (inner.name === 'thead' && !rows.length) head = has(inner, (t) => typeof t !== 'string' && t.name === 'tr');
        if (/^(thead|tbody|tfoot|colgroup)$/.test(inner.name)) read(inner);
        else stray(inner);
      } else if (styles.of(inner).get('display') !== 'none' && inner.attributes.get('height') !== '0') rows.push(inner);
      else if (says(inner)) hidden++; // a row without words and height is Word's, for the widths
    }
  };
  read(table);

  /** How many rows a column is still covered. */
  const covered: number[] = [];
  const begins = new Set<number>();
  const cells: { tag: Tag; x: number; y: number; wide: number; high: number }[] = [];
  const filled = new Set<number>();
  let more = 0;
  rows.forEach((row, y) => {
    if (filled.size >= limits.rows) {
      if (row.inner.length) more++;
      return;
    }
    let x = 0;
    for (const tag of row.inner) {
      if (typeof tag === 'string' || (tag.name !== 'td' && tag.name !== 'th')) {
        stray(tag);
        continue;
      }
      while ((covered[x] ?? 0) > y) x++;
      if (x >= widest) break;
      const size = (name: string): number => Math.max(1, Math.trunc(Number(tag.attributes.get(name))) || 1);
      // Excel writes a long text over the empty cells beside it, as if they were merged
      const over = styles.of(tag).get('mso-ignore')?.includes('colspan');
      const wide = Math.min(size('colspan'), widest - x);
      const high = Math.min(size('rowspan'), rows.length - y, widest);
      for (let i = x; i < x + wide; i++) covered[i] = y + high;
      if (unseen.has(x) || styles.of(tag).get('display') === 'none') {
        if (says(tag)) hidden++;
      } else {
        begins.add(x);
        filled.add(y);
        cells.push({ tag, x, y, wide: over ? 1 : wide, high });
      }
      x += wide;
    }
  });

  // Word has columns in which no cell begins, only to get the widths right
  const xs = [...begins].sort((a, b) => a - b);
  const ys = [...filled].sort((a, b) => a - b);
  const column0 = new Map(xs.map((x, i) => [x, i]));
  const row0 = new Map(ys.map((y, i) => [y, i]));
  const covers = (all: ReadonlyMap<number, number>, from: number, size: number): boolean => {
    for (let i = from + 1; i < from + size; i++) if (all.has(i)) return true;
    return false;
  };
  const out = ys.map(() => Array<Spot | undefined>(xs.length).fill(undefined));
  for (const { tag, x, y, wide, high } of cells) {
    const row = out[row0.get(y) ?? 0];
    if (row) row[column0.get(x) ?? 0] = { tag, merged: covers(column0, x, wide) || covers(row0, y, high) };
  }
  return { rows: out, columns: xs.length, more, head, hidden, captions };
}
