// What ScreenApp hands down to its default pages (list, detail, forms): set once per app, read by each page.
import type { Form } from '@clorat/tarol-svelte';
import { getContext, setContext, type Snippet } from 'svelte';
import type { TextRules } from '@clorat/tarol-richtext/check';
import type { Column } from './column.js';
import type { ScreenRichText } from './formatted.js';
import type { ScreenPlans } from './plans/screen-plans.js';
import type { ScreenApi, ScreenAppModel, ScreenModel, ValueFormat } from './screens.js';

/** A cell of a default list: the row and its column. */
export type CellSnippet = Snippet<
  [row: Readonly<Record<string, unknown>>, column: Column<Readonly<Record<string, unknown>>>]
>;

/** A field of a default detail: the view's value of the field, its name and the whole view. */
export type ValueSnippet = Snippet<[value: unknown, field: string, view: Readonly<Record<string, unknown>>]>;

/** A form field the app provides: the form, the field's path and its label. */
export type InputSnippet = Snippet<[form: Form<Record<string, unknown>, unknown>, path: string, label: string]>;

/**
 * The overrides of a screen app; each replaces the default at one level, so the generated default is never a dead end.
 * Keys name the model's parts: a screen by its name (`SystemsScreen`), a read or a command by its request (`systems`,
 * `systemDetails`, `planSystem`), and a column, field or input as `<request>.<name>` or just `<name>` (every read).
 */
export interface ScreenOverrides {
  /** Replaces a screen's page at its route (`SystemsScreen`); its other routes (a detail) stay default. */
  readonly screens?: Readonly<Record<string, Snippet<[screen: ScreenModel]>>> | undefined;
  /** Replaces a read's page (`systemDetails` gets `{ id }`, a list `{}`). */
  readonly pages?: Readonly<Record<string, Snippet<[params: Readonly<Record<string, string>>]>>> | undefined;
  /** Renders a list cell (`systems.name` or `name`). */
  readonly cells?: Readonly<Record<string, CellSnippet>> | undefined;
  /** Renders a detail field (`systemDetails.owner` or `owner`). */
  readonly values?: Readonly<Record<string, ValueSnippet>> | undefined;
  /** A section beside a detail's fields (related lists, a history): per view request. */
  readonly asides?: Readonly<Record<string, Snippet<[view: Readonly<Record<string, unknown>>]>>> | undefined;
  /** A form field the app provides (`planSystem.owner` or `owner`), e.g. for a record the default doesn't edit. */
  readonly inputs?: Readonly<Record<string, InputSnippet>> | undefined;
  /** What a formatted text allows whose rules the model leaves to code (`writeGuide.text` or `text`). */
  readonly rules?: Readonly<Record<string, TextRules>> | undefined;
}

/** The screen app's context. */
export interface ScreenContext {
  /** Tarol-Language's `app`. */
  readonly app: ScreenAppModel;
  /** tarol-codegen's `requests`, `rules` and `shapes`. */
  readonly api: ScreenApi;
  /** The caller's roles (to show or hide; the server decides). */
  readonly roles: readonly string[];
  /** The model's texts for the current language (Tarol-Language's `messages.ts`). */
  readonly texts: Readonly<Record<string, string>>;
  /** The app's overrides. */
  readonly overrides: ScreenOverrides;
  /** What the app gives for formatted texts. */
  readonly richtext?: ScreenRichText | undefined;
  /** What the app gives for plans. */
  readonly plans?: ScreenPlans | undefined;
  /** Whether the form of a command asks before somebody leaves it with something unsaved. Default: each does. */
  readonly ask?: ((command: string) => boolean) | undefined;
  /** The screens the caller may open (`navigation(roles)` with the hidden ones too, for detail links). */
  readonly open: readonly ScreenModel[];
  /** The hash link to an aggregate's record, or `undefined` when no screen shows it. */
  href(aggregate: string, id: string): string | undefined;
  /** The hash link of a route (`/rentals/1` → `#/rentals/1`, below the app's `base`). */
  link(route: string): string;
  /** Goes to a hash link from `href` or `link` (`#/rentals/1`). */
  go(link: string): void;
  /** How the pages write values: the app's locale and notation, and the names of users (S-13, S-15). */
  readonly format?: ValueFormat | undefined;
  /** Asks for the names of these users; `format.user` answers once they are read. ScreenApp batches a page's ids. */
  readonly wantUsers?: ((ids: readonly string[]) => void) | undefined;
}

const key = Symbol('tarol-screens');

/** Puts the screen app's context in place (ScreenApp does it). */
export function setScreenContext(c: ScreenContext): ScreenContext {
  return setContext(key, c);
}

/** The screen app's context; the default pages need a ScreenApp around them. */
export function getScreenContext(): ScreenContext {
  const c = getContext<ScreenContext | undefined>(key);
  if (!c) throw new Error('A default screen needs a ScreenApp around it');
  return c;
}

/** The override for `<scope>.<name>`, else for `<name>`. */
export function overrideOf<T>(
  map: Readonly<Record<string, T>> | undefined,
  scope: string,
  name: string,
): T | undefined {
  return map?.[`${scope}.${name}`] ?? map?.[name];
}
