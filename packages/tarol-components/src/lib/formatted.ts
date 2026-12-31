// What a screen app needs for its formatted texts, and what the editor and the reading view both ask of it. The package
// with both is loaded only where a text is shown: only types here.
import type {
  Extension,
  FormattedText,
  Names,
  Picture,
  PictureLimits,
  SendPicture,
  Styles,
} from '@clorat/tarol-richtext/editor';
import type { Search } from '@clorat/tarol-richtext/svelte';

/** Something a text leads to: its kind and its id. */
export interface TextTarget {
  /** The kind (`guide`), one of the rules' `targets`. */
  readonly target: string;
  /** Its id. */
  readonly id: string;
}

/** What the app gives for the formatted texts of its forms and details (ScreenApp's `richtext`); each is optional. */
export interface ScreenRichText {
  /** Looks for what `@` can lead to. Without it no target can be put in. */
  readonly search?: Search | undefined;
  /** What the targets are called for this reader (`{ guide: { '0193…': 'Change a tube' } }`). */
  readonly names?: Names | undefined;
  /** Asks for the names of these targets of a text that is shown, each once; put them into `names`. */
  readonly wantNames?: ((targets: readonly TextTarget[]) => void) | undefined;
  /** Where a target leads (`#/guides/0193…`); without an answer it is words. */
  readonly href?: ((target: string, id: string) => string | undefined) | undefined;
  /** Where a picture is. */
  readonly image?: ((id: string) => Promise<Picture>) | undefined;
  /** Stores a picture and gives its id. Without it no picture can be put in. */
  readonly upload?: SendPicture | undefined;
  /** How large a picture may be when it is sent. */
  readonly pictures?: PictureLimits | undefined;
  /** The app's own kinds, commands and buttons. */
  readonly kinds?: readonly Extension[] | undefined;
  /** What the styles look like, by their key. */
  readonly styles?: Styles | undefined;
  /** Words for the codes of the app, such as those of its `upload`. */
  readonly problem?: ((code: string) => string | undefined) | undefined;
}

/** A text with nothing in it. */
export const noText: FormattedText = { v: 1, parts: [] };

/** Asks for the names of a text's targets, each once. */
export function namesFor(want: (targets: readonly TextTarget[]) => void): (text: FormattedText) => void {
  const asked = new Set<string>();
  return (text) => {
    const found: TextTarget[] = [];
    const lines = text.parts.flatMap((p) => [p, ...(p.rows ?? []).flatMap((r) => r.cells.flatMap((c) => c.lines))]);
    for (const { target, id } of lines.flatMap((l) => l.runs ?? [])) {
      if (target === undefined || id === undefined || asked.has(`${target}:${id}`)) continue;
      asked.add(`${target}:${id}`);
      found.push({ target, id });
    }
    if (found.length > 0) want(found);
  };
}
