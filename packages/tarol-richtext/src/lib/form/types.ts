/** A value of JSON. */
export type Json = null | boolean | number | string | readonly Json[] | { readonly [name: string]: Json };

/** The data of an own kind: an object that only this kind reads. */
export type Data = Readonly<Record<string, Json>>;

/** How a piece of text looks. */
export interface Look {
  /** Bold, or absent. */
  readonly bold?: true;
  /** Italic, or absent. */
  readonly italic?: true;
  /** The key of a text style. */
  readonly style?: string;
}

/**
 * A piece of a line: text (`text`), something it leads to (`target` and `id`) or something of an application (`inline`).
 * Exactly one of the three. Members of a newer version may stand beside them and are kept.
 */
export interface Run extends Look {
  /** The text; a line feed is a line break. */
  readonly text?: string;
  /** The kind of a target, `asset`. */
  readonly target?: string;
  /** What the target leads to. Never its name. */
  readonly id?: string;
  /** The kind of an own inline, `demo.formula`. */
  readonly inline?: string;
  /** The data of an own inline. */
  readonly data?: Data;
  /** What an own inline says in words. */
  readonly alt?: string;
  /** A web address; only beside `text`. */
  readonly link?: string;
}

/** A line in a cell of a table. */
export interface Line {
  /** `paragraph`, `bullet` or `number`. */
  readonly kind: string;
  /** How deep it stands in a list, 1 to 4. */
  readonly level?: number;
  /** On a number: a new list begins with it. */
  readonly start?: number;
  /** The key of a paragraph style. */
  readonly style?: string;
  /** What stands in it. */
  readonly runs?: readonly Run[];
}

/** A cell of a table. */
export interface Cell {
  /** Its lines, at least one. */
  readonly lines: readonly Line[];
}

/** A row of a table. */
export interface Row {
  /** Its id in the table. */
  readonly id: string;
  /** One cell for each column, in their order. */
  readonly cells: readonly Cell[];
}

/** A column of a table. */
export interface Column {
  /** Its id in the table. */
  readonly id: string;
}

/** One part of a text: a heading, a paragraph, an item of a list, a picture, a table or a block of an application. */
export interface Part extends Line {
  /** Its id in the text; it stays when the part is changed or moved. */
  readonly id: string;
  /** The id of a picture's file. */
  readonly image?: string;
  /** The description of a picture, or what an own block says in words. */
  readonly alt?: string;
  /** A picture's width in percent of the text's, 10 to 100. */
  readonly width?: number;
  /** The columns of a table. */
  readonly columns?: readonly Column[];
  /** Whether the first row of a table is its head. */
  readonly head?: true;
  /** The rows of a table. */
  readonly rows?: readonly Row[];
  /** The data of an own block. */
  readonly data?: Data;
}

/** A formatted text as it is stored: a flat list of parts. */
export interface FormattedText {
  /** The version of the form. Only 1 is understood; a text of another version is kept whole. */
  readonly v: number;
  /** The parts, in their order. */
  readonly parts: readonly Part[];
}

/**
 * What the targets of a text are called: kind, then id. Only what this reader may see. What stands under `""` is said of one
 * that isn't there; without it `[role]`.
 */
export type Names = Readonly<Record<string, Readonly<Record<string, string>>>>;
