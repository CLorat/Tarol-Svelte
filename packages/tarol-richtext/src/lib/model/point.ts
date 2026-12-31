import { without } from '../form/lists.js';
import type { Line, Part } from '../form/types.js';

/** A line of text: that of a part, or one in a cell of a table. */
export interface Place {
  /** The part's id. */
  readonly part: string;
  /** The row's id, in a table. */
  readonly row?: string;
  /** The column's id, in a table. */
  readonly column?: string;
  /** Which line of the cell, from 0. */
  readonly line?: number;
}

/**
 * A place in the text: an id and an offset, so a change in one part moves nothing in another. The offset counts UTF-16
 * units, and 1 for a target or an own inline. In an object 0 is before it and 1 behind it.
 */
export interface Point extends Place {
  /** The offset. */
  readonly at: number;
}

/** A cell, by its row and column. */
export interface CellPlace {
  /** The row's id. */
  readonly row: string;
  /** The column's id. */
  readonly column: string;
}

/**
 * What is selected: text (a caret if both ends are the same), one whole part, or cells of a table. In a cell nobody can
 * select yet: `select` refuses it.
 */
export type TextSelection =
  | { readonly kind: 'text'; readonly anchor: Point; readonly head: Point }
  | { readonly kind: 'part'; readonly part: string }
  | { readonly kind: 'cells'; readonly part: string; readonly anchor: CellPlace; readonly head: CellPlace };

/** A caret at a point. */
export const caret = (point: Point): TextSelection => ({ kind: 'text', anchor: point, head: point });

/** Whether two places are the same line. */
export const samePlace = (a: Place, b: Place): boolean =>
  a.part === b.part && a.row === b.row && a.column === b.column && a.line === b.line;

/** Whether two points are the same. */
export const samePoint = (a: Point, b: Point): boolean => a.at === b.at && samePlace(a, b);

/** Whether two selections are the same. */
export function sameSelection(a: TextSelection, b: TextSelection): boolean {
  if (a.kind === 'text' && b.kind === 'text') return samePoint(a.anchor, b.anchor) && samePoint(a.head, b.head);
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Whether nothing is selected, only a caret stands somewhere. */
export const isCaret = (s: TextSelection): s is Extract<TextSelection, { kind: 'text' }> =>
  s.kind === 'text' && samePoint(s.anchor, s.head);

/** The place of a point, without its offset. */
export const placeOf = (point: Point): Place => without(point, 'at');

/** Where a part stands; -1 if it is gone. */
export function indexOf(parts: readonly Part[], id: string): number {
  // a change goes from one part to the next: a long text would be searched from its start for each
  for (const at of [near, near + 1]) if (parts[at]?.id === id) return (near = at);
  const at = parts.findIndex((p) => p.id === id);
  if (at >= 0) near = at;
  return at;
}
let near = 0;

/** The lines of the cell that a place stands in. */
export function cellAt(parts: readonly Part[], place: Place): readonly Line[] {
  const part = parts[indexOf(parts, place.part)];
  const column = part?.columns?.findIndex((c) => c.id === place.column) ?? -1;
  return part?.rows?.find((r) => r.id === place.row)?.cells[column]?.lines ?? [];
}

/** The line at a place. */
export const lineAt = (parts: readonly Part[], place: Place): Line | undefined =>
  place.row === undefined ? parts[indexOf(parts, place.part)] : cellAt(parts, place)[place.line ?? 0];
