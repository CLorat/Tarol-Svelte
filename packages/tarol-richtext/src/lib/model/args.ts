import type { Data, Part } from '../form/types.js';
import type { Point, TextSelection } from './point.js';

/** What happens to the rows or the columns that are selected, or to the one with the caret: `back` and `on` move them. */
export interface TableOp {
  /** As many come `before` or `after` as are selected. */
  readonly op: 'before' | 'after' | 'remove' | 'back' | 'on';
}

/** The commands of the editor and what each takes. `undefined`: nothing. */
export interface CommandArgs {
  /** Writes text in the look of what stands there. */
  insertText: { readonly text: string };
  /** What Enter does. */
  enter: undefined;
  /** What Shift+Enter does. */
  lineBreak: undefined;
  /** Takes something out. */
  delete: { readonly unit?: 'letter' | 'word' | 'line'; readonly back?: boolean };
  /** Another kind of line; the one that it has already makes a paragraph of it. */
  kind: { readonly kind: string; readonly level?: number; readonly start?: number; readonly data?: Data };
  /** One deeper, with all that belongs to it. */
  indent: undefined;
  /** One up. */
  outdent: undefined;
  /** What Tab does: in a table the next cell (or the one before), elsewhere one deeper (or one up). */
  tab: { readonly back?: boolean } | undefined;
  /** The list begins anew with a number, or counts on. */
  start: { readonly at: number } | null;
  /** Past its neighbour. */
  move: { readonly by: -1 | 1 };
  /** The style of a paragraph. */
  style: string | null;
  /** The style of letters. */
  textStyle: string | null;
  /** Bold, or no longer. */
  bold: undefined;
  /** Italic, or no longer. */
  italic: undefined;
  /** Without any look. */
  plain: undefined;
  /** A web address for what is selected, or for the link with the caret. With `words` it writes them, linked. */
  link: string | null | { readonly address: string; readonly words: string };
  /** Something that the text leads to; in the place of what was typed behind an open `@`. */
  insertTarget: { readonly target: string; readonly id: string };
  /** Asks for a target, as if `@` had been typed. */
  ask: undefined;
  /** An own block. */
  insertBlock: { readonly kind: string; readonly data?: Data; readonly alt?: string };
  /** An own thing within a line. */
  insertInline: { readonly kind: string; readonly data?: Data; readonly alt?: string };
  /** An empty table below the caret; the caret stands in its first cell. */
  insertTable: { readonly rows: number; readonly columns: number; readonly head?: boolean };
  /** The rows with the selection. */
  row: TableOp;
  /** The columns with the selection. */
  column: TableOp;
  /** The first row is the head, or no longer. */
  head: undefined;
  /** A picture that is stored already. */
  insertImage: { readonly image: string; readonly alt?: string; readonly width?: number };
  /** Members of the picture that is selected; `null` takes one away. */
  image: { readonly image?: string; readonly alt?: string | null; readonly width?: number | null };
  /** Takes out the object that is selected, or the table with the selection. */
  remove: undefined;
  /** Takes out the paragraphs that the selection touches, or the items with all that belongs to them. */
  removePart: undefined;
  /** Selects something. */
  select: TextSelection;
  /** The cell, then the table, then everything. */
  selectAll: undefined;
  /** Takes the last change back. */
  undo: undefined;
  /** Does it again. */
  redo: undefined;
}

/** A thing in the page whose place somebody wants to know. `row` or `column` alone: all of it. */
export type BoxOf =
  | 'caret'
  | 'selection'
  | 'asked'
  | Point
  | { readonly part: Part['id']; readonly row?: string; readonly column?: string };

/** The keys that a list of targets may use. */
export type AskedKey = 'ArrowDown' | 'ArrowUp' | 'Enter' | 'Tab' | 'Escape';

/** What somebody asks for by a key. */
export type Opened = 'toolbar' | 'link' | 'picture' | 'table';
