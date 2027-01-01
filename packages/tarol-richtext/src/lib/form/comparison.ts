import type { Part, Run } from './types.js';

// The answer of the server's comparison (`TextComparer`), under the names it has there. A member with nothing to say is left out;
// a client that was generated from its description may still say `null`.

/** What became of a part, a row, a cell, a column or a run. `look`: a run with another look. `moved`: a column at another place. */
export type TextChange = 'same' | 'added' | 'removed' | 'changed' | 'look' | 'moved';

/** What became of a piece of a line. */
export interface TextRunChange {
  /** `same`, `added`, `removed` or `look`. */
  readonly op: TextChange;
  /** The piece; for another look the one with the new look. */
  readonly run: Run;
}

/** What became of a column. */
export interface TextColumnChange {
  /** `same`, `moved`, `added` or `removed`. */
  readonly op: TextChange;
  /** The new id, of a removed column the old one. */
  readonly id: string;
  /** The old id, if it was another one. */
  readonly was?: string | null | undefined;
}

/** What became of a cell. */
export interface TextCellChange {
  /** `same`, `added`, `removed` or `changed`. */
  readonly op: TextChange;
  /** What is different beside the words. */
  readonly what?: readonly string[] | null | undefined;
  /** The words of a changed cell as one line: each further line begins with a line feed, an item with `• ` or `# `. */
  readonly words?: readonly TextRunChange[] | null | undefined;
}

/** What became of a row. */
export interface TextRowChange {
  /** `same`, `added`, `removed` or `changed`. */
  readonly op: TextChange;
  /** The new id, of a removed row the old one. */
  readonly id: string;
  /** The old id, if it was another one. */
  readonly was?: string | null | undefined;
  /** Whether it stands at another place. */
  readonly moved?: boolean | null | undefined;
  /** One for each of the columns, in their order. */
  readonly cells: readonly TextCellChange[];
}

/** What became of a part. */
export interface TextPartChange {
  /** `same`, `added`, `removed` or `changed`. */
  readonly op: TextChange;
  /** Whether it stands at another place, beside `same` or `changed`. */
  readonly moved?: boolean | null | undefined;
  /** The old part, if it was changed or removed. */
  readonly before?: Part | null | undefined;
  /** The new part; none if it was removed. */
  readonly after?: Part | null | undefined;
  /** What is different beside the words: `kind level start style image alt width head columns rows data other`. */
  readonly what?: readonly string[] | null | undefined;
  /** The words of a changed line. */
  readonly words?: readonly TextRunChange[] | null | undefined;
  /** The columns of a changed table. */
  readonly columns?: readonly TextColumnChange[] | null | undefined;
  /** The rows of a changed table. */
  readonly rows?: readonly TextRowChange[] | null | undefined;
}

/** The difference between two texts, as the server's `TextComparer` says it. */
export interface TextComparison {
  /** How many parts aren't as they were. */
  readonly changed: number;
  /** Not everything that is different is said. Nothing changed only if `changed` is 0 and this is false. */
  readonly rough: boolean;
  /** The parts in the order of the new text; a removed one stands behind the one it stood behind. */
  readonly parts: readonly TextPartChange[];
}
