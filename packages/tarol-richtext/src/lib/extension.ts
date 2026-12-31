import type { KindCheck, Kinds } from './form/check.js';
import type { Data, Part, Run } from './form/types.js';
import type { Command } from './model/commands.js';
import type { KeyCommand } from './model/keys.js';
import type { InputRule } from './model/rules.js';

/** What an own kind gets to draw. */
export interface Drawn {
  /** The data. */
  readonly data: Data;
  /** What it says in words. */
  readonly alt: string;
  /** The id of the part it is, or stands in. */
  readonly part: string;
  /** Whether it can be changed now. */
  readonly editing: boolean;
  /** Writes the data. It is a step like every other: undo takes it back. */
  set(data: Data | null, alt?: string): void;
}

/** What draws an own kind while it is in the page. */
export interface Drawing {
  /** Draws it for other data. */
  update(drawn: Drawn): void;
  /** Lets everything go. */
  destroy(): void;
  /**
   * Puts the focus on its first control. F2 does it for what is selected, or for the line with the caret; Escape goes back into
   * the text. Without it the controls can't be reached by keys, as Tab leaves the text.
   */
  focus?(): void;
}

/** Draws an own kind into its element. What happens in there is its own: the editor doesn't listen. */
export type Draw = (host: HTMLElement, drawn: Drawn) => Drawing;

/** An own kind of block: a line with something before its text, or one whole object. */
export interface BlockKind extends KindCheck {
  /** Its name: `demo.check`. */
  readonly kind: string;
  /** Whether it has a line of text, or is one thing. */
  readonly place: 'line' | 'object';
  /** Draws it. For a line only what stands before its text. */
  readonly draw: Draw;
}

/** An own kind of thing within a line. */
export interface InlineKind extends KindCheck {
  /** Its name: `demo.formula`. */
  readonly kind: string;
  /** Draws it. */
  readonly draw: Draw;
}

/** Reads elements of pasted HTML that an application knows. The rules of the field count all the same. */
export interface PasteRule {
  /** Which elements, as a CSS selector. */
  readonly selector: string;
  /** What an element is; nothing if it isn't for this rule. */
  read(element: Element): Omit<Part, 'id'> | Run | undefined;
}

/** A button of an application in the toolbar. It is shown where the field allows what it makes. */
export interface ToolbarEntry {
  /** The command it runs. */
  readonly command: string;
  /** Its argument. */
  readonly arg?: unknown;
  /** Its name, already translated. */
  readonly label: string;
  /** The paths of its picture, for a box of 24 by 24, drawn as lines. Without one it stands under "more". */
  readonly icon?: string;
  /** Own kinds it makes: without them in the field's rules it isn't shown. */
  readonly needs?: string;
}

/** What an application adds to the editor. */
export interface Extension {
  /** Its name, for a message. */
  readonly name: string;
  /** Own kinds of blocks. */
  readonly blocks?: readonly BlockKind[];
  /** Own kinds of things within a line. */
  readonly inlines?: readonly InlineKind[];
  /** Own commands, by their name. They are made like the built-in ones. */
  readonly commands?: Readonly<Record<string, Command>>;
  /** Keys and what they do: `Mod+Shift+9`, `Alt+x`. */
  readonly keys?: Readonly<Record<string, string | KeyCommand>>;
  /** Signs at the start of a paragraph that a blank turns into something. */
  readonly inputRules?: readonly InputRule[];
  /** How elements of pasted HTML become own kinds. */
  readonly paste?: readonly PasteRule[];
  /** Buttons for the toolbar of the component. */
  readonly toolbar?: readonly ToolbarEntry[];
}

/** The same extensions, but what throws in them is told and does nothing. The same failure is told once in a row. */
export function guarded(extensions: readonly Extension[], failed: (e: unknown) => void): readonly Extension[] {
  const safe = <A extends unknown[], R>(what: (...a: A) => R, otherwise: R): ((...a: A) => R) => {
    let last = '';
    return (...a) => {
      try {
        const result = what(...a);
        last = '';
        return result;
      } catch (e) {
        if (String(e) !== last) failed(e);
        last = String(e);
        return otherwise;
      }
    };
  };
  const kind = <K extends BlockKind | InlineKind>(k: K): K => ({
    ...k,
    ...(k.check ? { check: safe((data) => k.check?.(data), 'check') } : {}),
    ...(k.alt ? { alt: safe((data) => k.alt?.(data) ?? '', k.kind) } : {}),
    ...(k.targets ? { targets: safe((data) => k.targets?.(data) ?? [], []) } : {}),
  });
  const command = (c: Command): Command => ({
    run: safe((...a) => c.run(...a), undefined),
    ...(c.on ? { on: safe((state, arg) => c.on?.(state, arg) ?? false, false) } : {}),
  });
  return extensions.map((e) => ({
    ...e,
    blocks: (e.blocks ?? []).map(kind),
    inlines: (e.inlines ?? []).map(kind),
    commands: Object.fromEntries(Object.entries(e.commands ?? {}).map(([name, c]) => [name, command(c)])),
    paste: (e.paste ?? []).map((rule) => ({ ...rule, read: safe((element) => rule.read(element), undefined) })),
  }));
}

/** What draws the own kinds, by their name. */
export interface Draws {
  readonly blocks: ReadonlyMap<string, Draw>;
  readonly inlines: ReadonlyMap<string, Draw>;
}

/** The kinds of some extensions, as the check wants them. */
export const kindsOf = (extensions: readonly Extension[]): Kinds => ({
  blocks: Object.fromEntries(extensions.flatMap((e) => (e.blocks ?? []).map((k) => [k.kind, k]))),
  inlines: Object.fromEntries(extensions.flatMap((e) => (e.inlines ?? []).map((k) => [k.kind, k]))),
});

/** What draws them. */
export const drawsOf = (extensions: readonly Extension[]): Draws => ({
  blocks: new Map(extensions.flatMap((e) => (e.blocks ?? []).map((k) => [k.kind, k.draw]))),
  inlines: new Map(extensions.flatMap((e) => (e.inlines ?? []).map((k) => [k.kind, k.draw]))),
});
