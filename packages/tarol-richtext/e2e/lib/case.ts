import type { Action } from './actions.ts';
import type { Rules } from './lab.ts';
import type { Builder } from './later.ts';

export interface Case {
  readonly name: string;
  /** The text and the caret before, in the notation of notation.ts. */
  readonly from: string;
  readonly do: readonly Action[];
  /** The text and the caret after it. */
  readonly to: string;
  readonly rules?: Rules;
  readonly kinds?: 'demo' | 'none';
  /** Why it has to be so, where Word, Google Docs and Notion differ or the reason isn't plain. */
  readonly why?: string;
  /** Only the text counts: where the caret is afterwards isn't promised. */
  readonly anyCaret?: boolean;
  /** Undo can't lead back to the start, for example because the case undoes more than it did. */
  readonly noUndo?: boolean;
  /** What a paste, a drop or an undo said that it left out; `{}`: nothing. */
  readonly lost?: Readonly<Record<string, number>>;
  /** The pictures that are still on their way in the end: "name state code". */
  readonly left?: readonly string[];
  /** What has to be there before it can run. */
  readonly needs?: readonly Builder[];
}
