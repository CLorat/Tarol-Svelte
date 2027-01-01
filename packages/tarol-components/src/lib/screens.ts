// The model of a screen app: what tarol-codegen's `shapes` (from the OpenAPI document) and Tarol-Language's `app` (from
// the model, screens.ts) say, and the pure functions the default screens render from. No Svelte here: unit-tested in Node.
import type { ChangeRequest, Created } from '@clorat/tarol-client';
import type { TextRules } from '@clorat/tarol-richtext/check';
import type { ReadRequest, Rules } from '@clorat/tarol-svelte';
import { noText } from './formatted.js';
import { placeWord, type WordsFor } from './place-words.js';

/**
 * One field as tarol-codegen's `shapes` writes it: `text`, `number`, `integer`, `boolean`, `date`, `datetime`, `time`,
 * `duration` (a `TimeSpan`, `1.02:03:04`), `uuid`, `id` (an id of the aggregate `id`), `enum` (named `enum` in
 * `shapes.enums`, or inline `values`), `list` (of `of`), `record` (its `fields`), `formatted` (a formatted text), `plan` (the sheets of a plan), `place` (a place on one) or `unknown`; and `user`, which the default
 * screens give a member the model types `User` (`ReadModel.users`). `nullable`: null is a value; `optional`: the member may
 * be absent.
 */
export interface FieldShape {
  /** The kind of value, one of those listed above. */
  readonly type: string;
  /** Null is a value of the field. */
  readonly nullable?: true;
  /** The member may be absent. */
  readonly optional?: true;
  /** The name of the enum in `shapes.enums`. */
  readonly enum?: string;
  /** The values of an enum without a name. */
  readonly values?: readonly (string | number)[];
  /** The aggregate an `id` refers to (`x-tarol-id`). */
  readonly id?: string;
  /** The item of a `list`. */
  readonly of?: FieldShape;
  /** The members of a `record`. */
  readonly fields?: Readonly<Record<string, FieldShape>>;
  /** A `record`'s name in the model (its schema's): its members' labels are `field.<record>.<member>`. */
  readonly record?: string;
  /** Of a `place`: the things whose plan it may be on. The default screens add it, from `ReadModel.places`. */
  readonly on?: readonly PlanThingModel[];
  /** Of a `place`: the names of the sheets that the page shows itself, by their ids. The default screens add it. */
  readonly sheets?: Readonly<Record<string, string>>;
}

/** A change in `shapes.changes`: its kind, its path values (the aggregate's id) and its body fields. */
export interface ChangeShape {
  /** `creation` or `change` (`x-tarol-kind`). */
  readonly kind: string;
  /** The path values (the aggregate's id). */
  readonly params: Readonly<Record<string, FieldShape>>;
  /** The body's fields. */
  readonly fields: Readonly<Record<string, FieldShape>>;
  /** The files the change takes (Tarol-Net `[File] FileRef` members), sent as parts beside the body. */
  readonly files?: Readonly<Record<string, FileShape>>;
}

/** A file of a change in `shapes.changes` (`x-tarol-files`). */
export interface FileShape {
  /** The content types the backend takes (`image/jpeg`). */
  readonly types: readonly string[];
  /** The largest file in bytes. */
  readonly maxBytes: number;
  /** The member is a `FileRef?`. */
  readonly optional?: true;
}

/** A read in `shapes.reads`: a view, row or list; its path values, its fields, a list's filters and sort members. */
export interface ReadShape {
  /** `view`, `row` or `list` (`x-tarol-kind`). */
  readonly kind: string;
  /** The path values. */
  readonly params: Readonly<Record<string, FieldShape>>;
  /** A view's fields, or a list row's. */
  readonly fields: Readonly<Record<string, FieldShape>>;
  /** A list's filter parameters. */
  readonly filters?: Readonly<Record<string, FieldShape>>;
  /** A list's sort members (`StartedAt`). */
  readonly sort?: readonly string[];
  /** The filters a list counts its rows by (`?facets=`, Tarol-Net queries.md §28). */
  readonly facets?: readonly string[];
}

/** tarol-codegen's `shapes` export. */
export interface Shapes {
  /** The values of each named enum. */
  readonly enums: Readonly<Record<string, readonly (string | number)[]>>;
  /** Each change's shape, by request name. */
  readonly changes: Readonly<Record<string, ChangeShape>>;
  /** Each read's shape, by request name. */
  readonly reads: Readonly<Record<string, ReadShape>>;
}

/** A read of a screen in Tarol-Language's manifest: the request's name, its aggregate and its route in the app. */
export interface ScreenReadModel {
  /** A view of one record or a list. */
  readonly kind: 'view' | 'list';
  /** The read's request name (`myRentals`). */
  readonly request: string;
  /** The aggregate it reads. */
  readonly aggregate: string;
  /** `/rentals`, `/rentals/:id`, `/systems/vendors`; the only parameter is `:id`. */
  readonly route: string;
  /** A list's tabs: the list with fixed query values (`tab "unlinked" Sensors where openLink = false`). */
  readonly tabs?: readonly ListTabModel[];
}

/** A tab of a list's page: its key, its label (a message id, `tab.<Screen>.<key>`) and the query values it fixes. */
export interface ListTabModel {
  /** The tab's key, kebab-case. */
  readonly key: string;
  /** A message id. */
  readonly label: string;
  /** The query values, as the endpoint reads them (a set filter as a set). */
  readonly query: Readonly<Record<string, unknown>>;
}

/** An action of a screen: the command's request, its label (a message id), its aggregate, and create or change. */
export interface ScreenActionModel {
  /** The command's request name (`startRental`). */
  readonly request: string;
  /** Its label, a message id (`command.StartRental`). */
  readonly label: string;
  /** The aggregate it changes or creates. */
  readonly aggregate: string;
  /** `create` for a creating command, else `change`. */
  readonly kind: 'create' | 'change';
  /** The states of the aggregate it can be called in (`Active`); left out when it can in any, or it has none. */
  readonly states?: readonly string[];
}

/** A screen of the manifest. */
export interface ScreenModel {
  /** The screen's name in the model (`MyRentalsScreen`). */
  readonly name: string;
  /** Its route (`/rentals`). */
  readonly route: string;
  /** A message id (`screen.<Name>`). */
  readonly title: string;
  /** What it shows, in the model's order. */
  readonly reads: readonly ScreenReadModel[];
  /** The commands it offers. */
  readonly actions: readonly ScreenActionModel[];
  /**
   * Whether the navigation hides it, its group, and the screen whose page it is a tab of (Tarol-Language's
   * `navigation under ProcessesScreen`, D-81): then it has no entry of its own.
   */
  readonly navigation: { readonly hidden: boolean; readonly group?: string; readonly under?: string };
  /** The app writes the page (`implemented in code`, Tarol-Language D-82): ScreenApp's `routes` or `screens` render it. */
  readonly code?: true;
  /** Its navigation entry's icon, a kebab-case name the app maps to a picture (`icon "server"`, Tarol-Language D-60). */
  readonly icon?: string;
  /** The figures it shows above what it reads (a start page: counts of lists, without their rows). */
  readonly figures?: readonly FigureModel[];
}

/**
 * A figure of a screen (Tarol-Language's `figures { count Sites where state == Open by categories }`): the rows of a list
 * with fixed query values, counted by the backend (`count`), or per value of one of its filters (`facets`); it links to the
 * list, on its tab when it names one.
 */
export interface FigureModel {
  /** The figure's key, kebab-case (`open-sites`). */
  readonly key: string;
  /** Its label, a message id (`figure.<Screen>.<key>`). */
  readonly label: string;
  /** The list's request name (`sites`). */
  readonly request: string;
  /** The query values it fixes, as the endpoint reads them (`{ state: 'Open' }`; a set filter as a set). */
  readonly query?: Readonly<Record<string, unknown>>;
  /** The filter it counts by (`categories`): a count per value besides the total. */
  readonly by?: string;
  /** The key of the list's tab its link opens (`open`). */
  readonly tab?: string;
}

/** A list's column of which the model says more than its name (`columns name, mayCreate hidden`). */
export interface ColumnModel {
  /** The column's name, a field of the row. */
  readonly name: string;
  /** The row carries it, the default list doesn't show it. It hides nothing from who reads the list. */
  readonly hidden?: true;
}

/** What the model says about a read beyond its schema: a list's columns, its reference and copied columns. */
export interface ReadModel {
  /** A view or a list. */
  readonly kind: 'view' | 'list';
  /** The aggregate it reads. */
  readonly aggregate: string;
  /** A list's columns, in order: the name, or with it that the column isn't shown. */
  readonly columns?: readonly (string | ColumnModel)[];
  /**
   * The columns a list is searched in (`search name, key`): it takes a part of a text as `q` and answers the rows that have it in one of
   * them. Without it the list has no search.
   */
  readonly search?: readonly string[];
  /** Column → the aggregate it refers to. */
  readonly references?: Readonly<Record<string, string>>;
  /** Copied column → the reference column it was copied through. */
  readonly copies?: Readonly<Record<string, string>>;
  /** A view's commands on the rows of a list of records it shows. */
  readonly rowActions?: readonly RowActionModel[];
  /** A view's lists of the rows that refer to it: the list's request, its reference column, the heading (a message id). */
  readonly related?: readonly RelatedModel[];
  /** A view's lists of records that stand on the plan of what it shows (`damages on plan`). */
  readonly entries?: readonly EntriesModel[];
  /** The members that are a place on a plan → which one it is, a key of `PlansModel.places`; in a list of records `damages.place`. */
  readonly places?: Readonly<Record<string, string>>;
  /** The members (a list's columns, a view's fields) whose model type is `User`: shown by the person's name (S-15). */
  readonly users?: readonly string[];
  /** A view's member that names its record (`title` in the model): the detail's heading (S-16). */
  readonly title?: string;
  /**
   * A view's photos (Tarol-Language `Photo` fields, D-69): left out of the view's JSON, each is read through its file view
   * (`request`, a tarol-codegen read of kind `file`) that signs a link to it.
   */
  readonly photos?: readonly PhotoModel[];
  /** A view's formatted texts (Tarol-Language `FormattedText` fields, D-95): shown as such. */
  readonly texts?: readonly string[];
}

/** A view's list of the rows that refer to it (`related Cameras by room`). */
export interface RelatedModel {
  /** The list's request name (`cameras`). */
  readonly request: string;
  /** Its reference column. */
  readonly column: string;
  /** The heading, a message id. */
  readonly label: string;
  /** Its rows stand on the plan of what the view shows (`related Cameras on plan by room`). */
  readonly plan?: OnPlanModel;
}

/** A view's list of records that stand on the plan of what it shows. */
export interface EntriesModel {
  /** The view's field holding them (`damages`). */
  readonly field: string;
  /** What they are called, a message id. Without a text for it they are called as the field is. */
  readonly label: string;
  /** How they stand there. */
  readonly plan: OnPlanModel;
}

/** How the rows of a list, or the records of a view, stand on the plan of what the view shows. */
export interface OnPlanModel {
  /** The member that is the place (`place`). A list can be asked by its `placeOf`. */
  readonly place: string;
  /** Which thing of `PlansModel.places` the view shows, by its position. */
  readonly on: number;
  /** For each of those things the column with its id, for records the view's member; `id` is the view's own. */
  readonly things: readonly string[];
  /** The records' member that names one. */
  readonly name?: string;
  /** The command that puts one on the plan. */
  readonly put?: string;
  /** The command that takes one off. */
  readonly takeOff?: string;
  /** The input of both with the record's id. */
  readonly entry?: string;
}

/** One step from a record to another that it names. */
export interface PlanStepModel {
  /** The member with the id. */
  readonly field: string;
  /** The views that show it, in the model's order: the page reads the first that the roles may read. */
  readonly views: readonly string[];
}

/** Where sheets are stored. */
export interface PlanSheetsModel {
  /** The aggregate that stores them (`TrailerModel`). */
  readonly aggregate: string;
  /** Its field (`drawings`). */
  readonly field: string;
  /** The steps to it from the thing whose plan they are; none: the thing itself stores them. */
  readonly at: readonly PlanStepModel[];
  /** The views that show them. */
  readonly views: readonly string[];
}

/** One of the things whose plan a place may be on. */
export interface PlanThingModel {
  /** Its aggregate (`Trailer`). */
  readonly aggregate: string;
  /** What `kind` of the place says, where the things are of several aggregates. */
  readonly kind?: string;
  /** The steps to it from the record that has the place; none: it is that record. */
  readonly at: readonly PlanStepModel[];
  /** Its sheets. */
  readonly sheets: PlanSheetsModel;
}

/** What the model says about plans and places (Tarol-Language's `PlanSheets` and `PlaceOnPlan`). */
export interface PlansModel {
  /**
   * Per stored place (`Camera.place`, in a record of a list `Trailer.damages.place`) what it may be on, the nearest first; `code`:
   * the app says it (ScreenApp's `plans.on`).
   */
  readonly places: Readonly<Record<string, 'code' | readonly PlanThingModel[]>>;
  /** Per command and input: which place it is, or whose sheets and how many there may be. */
  readonly inputs: Readonly<Record<string, Readonly<Record<string, PlanInputModel>>>>;
}

/** An input that is a place, or the sheets of a plan. */
export type PlanInputModel =
  | {
      /** A key of `PlansModel.places`. */
      readonly place: string;
      /** The input with the id of the record that is placed. */
      readonly entry?: string;
    }
  | {
      /** The aggregate that stores the sheets. */
      readonly aggregate: string;
      /** Its field. */
      readonly field: string;
      /** The most sheets. */
      readonly max: number;
    };

/** A photo of a view: its field and the file view's request (`{ field: 'photo', request: 'rentalDetailsPhoto' }`). */
export interface PhotoModel {
  /** The view's field (its JSON name), labelled like the view's other fields. */
  readonly field: string;
  /** The file view's request name; its path with `?link` answers a signed link (`fileLink`). */
  readonly request: string;
}

/**
 * A command on each row of a view's records (`on placements when startConflict: ResolveStartConflict { … }`): the view's
 * field, the command's request, the Bool member that offers it on a row, the inputs a row fills and those it offers a
 * choice for.
 */
export interface RowActionModel {
  /** The view's field holding the records. */
  readonly field: string;
  /** The command's request name (`resolveStartConflict`). */
  readonly request: string;
  /** The Bool member: the command is offered on the rows where it is true; on every row without it. */
  readonly when?: string;
  /** Input → the row's member that fills it. */
  readonly fill?: Readonly<Record<string, string>>;
  /** Input → the row's members offered as its only choice. */
  readonly choose?: Readonly<Record<string, readonly string[]>>;
}

/**
 * Tarol-Language's `app` (screens.ts): the screens, what the model says about each read, the list each aggregate is picked
 * from, input hints, the input a coded refusal belongs to, and the role filters `navigation(roles)` and `actions(screen, roles)`.
 */
export interface ScreenAppModel<S extends ScreenModel = ScreenModel> {
  /** The screens, in the model's order. */
  readonly screens: readonly S[];
  /** What the model says about each read, by request name. */
  readonly reads: Readonly<Record<string, ReadModel>>;
  /**
   * Per aggregate: the list a reference is picked from, and the column naming its rows; `labelRef` when that column is
   * itself a reference, to the aggregate whose picker names it (S-19).
   */
  readonly pickers: Readonly<
    Record<string, { readonly list: string; readonly label: string; readonly labelRef?: string | undefined }>
  >;
  /** Input hints per command and field (`multiline`; `scan`: typed or scanned; `formatted`: a formatted text). */
  readonly hints: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * Per command and scanned input: the barcode formats the camera looks for, `[]` for every format (Tarol-Language D-68;
   * absent when the model scans nothing).
   */
  readonly scans?: Readonly<Record<string, Readonly<Record<string, { readonly formats: readonly string[] }>>>>;
  /**
   * Per command and formatted text what it allows (Tarol-Language D-95; `TextRules` of `@clorat/tarol-richtext`), or `code`:
   * the app gives the rules (ScreenApp's `rules`).
   */
  readonly texts?: Readonly<Record<string, Readonly<Record<string, TextRules | 'code'>>>>;
  /** What a place may be on, whose sheets a form changes and how many there may be. Absent when the model has no plan. */
  readonly plans?: PlansModel;
  /** Per command: the field a coded refusal belongs to. */
  readonly errorFields: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** The screens the roles may open. */
  navigation(roles: readonly string[]): readonly S[];
  /** The screen's commands the roles may run. */
  actions(screen: S, roles: readonly string[]): readonly ScreenActionModel[];
  /** Whether the roles may run or read an operation (by request name); a detail shows a related list only then. */
  may?(request: string, roles: readonly string[]): boolean;
}

/** tarol-codegen's request builders, by name: reads give a `ReadRequest`, changes a `ChangeRequest`. */
export type Requests = Readonly<Record<string, (input: never) => ReadRequest | ChangeRequest<Created | undefined>>>;

/** The generated client as a screen app takes it: `requests`, `rules` and `shapes` of tarol-codegen's module. */
export interface ScreenApi {
  /** tarol-codegen's `requests`. */
  readonly requests: object;
  /** tarol-codegen's `rules`. */
  readonly rules: Readonly<Record<string, Rules>>;
  /** tarol-codegen's `shapes`. */
  readonly shapes: Shapes;
}

/** How a form edits one field. */
export type FieldKind =
  | 'text'
  | 'textarea'
  | 'scan'
  | 'number'
  | 'date'
  | 'datetime'
  | 'time'
  | 'checkbox'
  | 'select'
  | 'reference'
  | 'references'
  | 'choices'
  | 'texts'
  | 'record'
  | 'records'
  | 'formatted'
  | 'plan'
  | 'place'
  | 'unsupported';

/**
 * The input for a field shape: text (with its client rules from `rules`), a number, a date, a date-time or a time; a box
 * for a boolean; a select for an enum; a reference picker (`Combobox`) for an id with a picker list, several for a list
 * of them; boxes for a list of enum values; a list of texts; one input per member for a record, one row of them per entry
 * for a list of records (S-7); the editor for a formatted text; the sheets of a plan, and a place on one. A list of ids without a picker list, or of anything else, is `unsupported`: the app
 * provides that field.
 */
export function fieldKind(shape: FieldShape, hint?: string, picker = true): FieldKind {
  // the hint too: a client generated before the type was known says `unknown`
  if (shape.type === 'formatted' || hint === 'formatted') return 'formatted';
  switch (shape.type) {
    case 'text':
    case 'uuid':
    case 'duration':
    case 'user':
      return hint === 'multiline' ? 'textarea' : hint === 'scan' ? 'scan' : 'text';
    case 'number':
    case 'integer':
      return 'number';
    case 'date':
    case 'datetime':
    case 'time':
      return shape.type;
    case 'boolean':
      return 'checkbox';
    case 'enum':
      return 'select';
    case 'id':
      return picker ? 'reference' : 'text';
    case 'list': {
      const of = shape.of;
      if (of?.type === 'id') return picker ? 'references' : 'unsupported';
      if (of?.type === 'enum') return 'choices';
      if (of?.type === 'text') return 'texts';
      if (of?.type === 'record' && of.fields) return 'records';
      return 'unsupported';
    }
    case 'record':
      return shape.fields ? 'record' : 'unsupported';
    case 'plan':
    case 'place':
      return shape.type;
    default:
      return 'unsupported';
  }
}

/** The values of an enum field: its inline `values`, or the named enum's. */
export function enumValues(shape: FieldShape | undefined, shapes: Shapes): readonly (string | number)[] {
  if (!shape) return [];
  return shape.values ?? (shape.enum ? (shapes.enums[shape.enum] ?? []) : []);
}

/** An entry of the navigation: the screen its link opens, and the screens of its page's tabs (the entry's own first). */
export interface MenuEntry {
  /** The screen the entry opens: the one the others are under, or the first of them the caller may open. */
  readonly screen: ScreenModel;
  /** The page's tabs in the model's order, the entry's screen first; it alone when no screen is under it. */
  readonly tabs: readonly ScreenModel[];
}

/** The entries of the screens a caller may open: a screen under another one is a tab of that entry (D-81). */
export function menuOf(open: readonly ScreenModel[]): MenuEntry[] {
  const families = new Map<string, ScreenModel[]>();
  for (const s of open) {
    const key = s.navigation.under ?? s.name;
    const family = families.get(key);
    if (!family) families.set(key, [s]);
    else if (s.name === key) family.unshift(s);
    else family.push(s);
  }
  return [...families.values()].flatMap((tabs) => (tabs[0] ? [{ screen: tabs[0], tabs }] : []));
}

/** The screen a path is a page of: the one with the longest route the path is or is below (`/map/ham` of `/map`). */
export function screenAt(screens: readonly ScreenModel[], path: string): ScreenModel | undefined {
  return screens
    .filter((s) => path === s.route || path.startsWith(`${s.route}/`))
    .reduce<ScreenModel | undefined>((a, b) => (a && a.route.length >= b.route.length ? a : b), undefined);
}

/** `startedAt` → `Started at`: the last resort for a label the model's messages don't have. */
export function humanize(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The text of a message id from the model's catalogue (Tarol-Language's `messages.ts`), trying each key in order, or the
 * fallback. The design system's translator falls back to a generic error text, which is no label, so labels look up here.
 */
export function text(texts: Readonly<Record<string, string>>, keys: readonly string[], fallback: string): string {
  for (const k of keys) {
    const v = texts[k];
    if (v !== undefined) return v;
  }
  return fallback;
}

/** The empty value a form starts a field with: `null` when the field is required, nothing when it may be absent. */
function emptyValue(shape: FieldShape): unknown {
  if (shape.type === 'list') return [];
  if (shape.type === 'record' && shape.fields && !shape.nullable) return blankRecord(shape);
  if (shape.type === 'boolean' && !shape.nullable) return false;
  if (shape.type === 'formatted' && !shape.nullable) return noText;
  if (shape.type === 'plan' && !shape.nullable) return { sheets: [] };
  return null;
}

/** A new entry of a record: each member empty (`null`, a list `[]`, a required box `false`, a record its own members). */
export function blankRecord(record: FieldShape): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record.fields ?? {}).map(([m, s]) => [m, emptyValue(s)]));
}

/**
 * The initial input of a form: each body field from the view where the names match (a change opened on its detail),
 * else empty. A record or an unsupported field keeps the view's value or starts `null`.
 */
export function initialInput(
  change: ChangeShape,
  from: Readonly<Record<string, unknown>> | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, shape] of Object.entries(change.fields)) {
    const v = from?.[name];
    // a copy the form may change: the view is JSON from the backend, often a Svelte proxy (`query`), which
    // structuredClone refuses
    if (v !== undefined) out[name] = JSON.parse(JSON.stringify(v)) as unknown;
    else if (!shape.optional || shape.type === 'list') out[name] = emptyValue(shape);
  }
  // a file starts unchosen; the view never holds one (it names a stored file, which is not sent back)
  for (const name of Object.keys(change.files ?? {})) out[name] = null;
  return out;
}

/**
 * The body as the backend reads it: an empty text is `null` where null is a value and left out where the member may be
 * absent; an absent member stays absent; a required text stays `''` so the backend answers `Required` too. The members of
 * a record, and of each record in a list, are sent the same way.
 */
export function cleanInput(change: ChangeShape, input: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const record = (shape: FieldShape | undefined, v: unknown): unknown =>
    shape?.fields && v !== null && typeof v === 'object'
      ? cleanInput({ ...change, fields: shape.fields }, v as Record<string, unknown>)
      : v;
  for (const [name, v] of Object.entries(input)) {
    const shape = change.fields[name];
    const empty = v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
    if (shape && empty) {
      if (shape.nullable) out[name] = null;
      else if (!shape.optional) out[name] = v ?? null;
      continue;
    }
    out[name] = Array.isArray(v) ? v.map((x) => record(shape?.of, x)) : record(shape, v);
  }
  return out;
}

/** The path value of a change that names the aggregate (`rental` for `/rentals/{rental}/return`), or none. */
export function idParam(change: ChangeShape | ReadShape, aggregate: string): string | undefined {
  const params = Object.entries(change.params);
  return (params.find(([, p]) => p.id === aggregate) ?? (params.length === 1 ? params[0] : undefined))?.[0];
}

/** A route of the app: its pattern and what it shows. */
export interface Route {
  /** The pattern (`/rentals/:id`). */
  readonly pattern: string;
  /** The screen it belongs to. */
  readonly screen: ScreenModel;
  /** The read it shows. */
  readonly read: ScreenReadModel;
}

/** Every read's route of the screens, static routes before those with `:id`, in the screens' order otherwise. */
export function routesOf(screens: readonly ScreenModel[]): Route[] {
  const all = screens.flatMap((screen) => screen.reads.map((read) => ({ pattern: read.route, screen, read })));
  const seen = new Set<string>();
  return [...all.filter((r) => !r.pattern.includes(':')), ...all.filter((r) => r.pattern.includes(':'))].filter((r) => {
    if (seen.has(r.pattern)) return false;
    seen.add(r.pattern);
    return true;
  });
}

/** Matches a path (`/rentals/0193…`) against a pattern (`/rentals/:id`): the parameters, or `undefined`. */
export function matchRoute(pattern: string, path: string): Readonly<Record<string, string>> | undefined {
  const want = pattern.split('/').filter(Boolean);
  const got = path.split('/').filter(Boolean);
  if (want.length !== got.length) return undefined;
  const params: Record<string, string> = {};
  for (const [i, w] of want.entries()) {
    const g = got[i] ?? '';
    if (w.startsWith(':')) params[w.slice(1)] = decodeURIComponent(g);
    else if (w !== g) return undefined;
  }
  return params;
}

/**
 * The path of the route in the URL's hash (`#/rentals/1` → `/rentals/1`); `/` when there is none. With a `base`
 * (`/admin`), the path below it (`#/admin/rentals/1` → `/rentals/1`), and `/` for a hash outside it.
 */
export function hashPath(hash: string, base = ''): string {
  // the query cut at its first `?` by position: a regular expression here is slow on a hash of many `?` (CodeQL)
  const at = hash.indexOf('?');
  let p = (at < 0 ? hash : hash.slice(0, at)).replace(/^#/, '');
  if (base) p = p === base || p.startsWith(`${base}/`) ? p.slice(base.length) : '';
  return p.startsWith('/') ? p : '/';
}

/** The query values of the route in the URL's hash (`#/sites?tab=open` → `tab=open`, Tarol Atlas 48). */
export function hashQuery(hash: string): URLSearchParams {
  const at = hash.indexOf('?');
  return new URLSearchParams(at < 0 ? '' : hash.slice(at + 1));
}

/** The route of a list read (the first screen's that shows it), with its tab (`/sites?tab=open`); `undefined` for none. */
export function listRoute(screens: readonly ScreenModel[], request: string, tab?: string): string | undefined {
  const read = screens.flatMap((s) => s.reads).find((r) => r.kind === 'list' && r.request === request);
  if (!read) return undefined;
  return tab && read.tabs?.some((x) => x.key === tab) ? `${read.route}?tab=${encodeURIComponent(tab)}` : read.route;
}

/** The query of a figure: its fixed values, one row, the backend's count, and the facet it counts by. */
export function figureQuery(figure: FigureModel): Record<string, unknown> {
  return { ...figure.query, count: true, limit: 1, ...(figure.by ? { facets: [figure.by] } : {}) };
}

/**
 * The detail route of an aggregate's record for a caller: the first screen they may open that shows a view of it by id,
 * else any screen that does (the server decides on the read). `undefined` when no screen shows one.
 */
export function detailRoute(
  app: Pick<ScreenAppModel, 'screens'>,
  open: readonly ScreenModel[],
  aggregate: string,
  id: string,
): string | undefined {
  const find = (list: readonly ScreenModel[]): string | undefined =>
    list
      .flatMap((s) => s.reads)
      .find((r) => r.kind === 'view' && r.aggregate === aggregate && r.route.includes(':id'))
      ?.route.replace(':id', encodeURIComponent(id));
  return find(open) ?? find(app.screens);
}

/**
 * The actions a list page offers: the screen's creating actions for the list's aggregate; on the screen's first list
 * also those for aggregates no list of the screen shows (a keyed command such as `CountRide`).
 */
export function createActions(
  screen: ScreenModel,
  read: ScreenReadModel,
  allowed: readonly ScreenActionModel[],
): ScreenActionModel[] {
  const listed = new Set(screen.reads.filter((r) => r.kind === 'list').map((r) => r.aggregate));
  const first = screen.reads.find((r) => r.kind === 'list') === read;
  return allowed.filter(
    (a) => a.kind === 'create' && (a.aggregate === read.aggregate || (first && !listed.has(a.aggregate))),
  );
}

/**
 * The actions a detail offers: the screen's changing actions on the view's aggregate, of them those that can be called in
 * the record's `state` (the view's member of that name); all when it isn't known.
 */
export function changeActions(
  read: ScreenReadModel,
  allowed: readonly ScreenActionModel[],
  state?: unknown,
): ScreenActionModel[] {
  return allowed.filter(
    (a) =>
      a.kind === 'change' &&
      a.aggregate === read.aggregate &&
      (typeof state !== 'string' || (a.states?.includes(state) ?? true)),
  );
}

/** A sort member of a list for a column: the column's name in PascalCase (`startedAt` → `StartedAt`), or none. */
export function sortOf(read: ReadShape, column: string): string | undefined {
  const pascal = column.charAt(0).toUpperCase() + column.slice(1);
  return read.sort?.includes(pascal) ? pascal : undefined;
}

/** A value as plain text: an object as JSON, anything else as `String` does. */
function plain(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return value.toString();
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : '';
}

/** Translates a message id with parameters (tarol-design's `Translate`). */
type T = WordsFor;

/**
 * How an app writes its values (ThermoSphere S-13): `Intl` options for dates and instants, the style of durations. What
 * is not given is the locale's default.
 */
export interface Notation {
  /**
   * A date (`2026-12-07`): `Intl.DateTimeFormat` options, e.g. `{ dateStyle: 'long' }` for "7 December 2026" in `en-GB`.
   * Default: the locale's numeric date (`12/7/2026`, `7.12.2026`).
   */
  readonly date?: Intl.DateTimeFormatOptions | undefined;
  /**
   * An instant: `Intl.DateTimeFormat` options, e.g. `{ dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23' }`.
   * Default: the locale's numeric date and time with seconds, as `toLocaleString` writes it.
   */
  readonly dateTime?: Intl.DateTimeFormatOptions | undefined;
  /**
   * A duration (`1.02:03:04`): its two largest units from the first that is not zero, in words of the locale: `short`
   * (default: "1 hr 10 min", "1 Std. 10 Min."; en-GB writes "10 mins"), `long` ("1 hour, 10 minutes"), `narrow`
   * ("1h 10m"), `digital` (as the backend writes it), or the app's own unit texts (`DurationUnits`; "h" and "min" write
   * "1 h 10 min", the number in the locale).
   */
  readonly duration?: 'short' | 'long' | 'narrow' | 'digital' | DurationUnits | undefined;
}

/**
 * A notation's own texts for a duration's units, written after the number with a space ("1 h 10 min"), the same for one
 * and many: abbreviations, as a design's notation writes them. A notation is per locale, so is each text.
 */
export interface DurationUnits {
  /** Days, e.g. "d". */
  readonly day: string;
  /** Hours, e.g. "h". */
  readonly hour: string;
  /** Minutes, e.g. "min". */
  readonly minute: string;
  /** Seconds, e.g. "s". */
  readonly second: string;
}

/** What `formatValue` writes values with: the locale (`Intl`), the app's notation, and the names of users. */
export interface ValueFormat {
  /** The locale (`de`, `en-GB`). Default: the browser's. */
  readonly locale?: string | undefined;
  /** The app's notation of dates, instants and durations. */
  readonly notation?: Notation | undefined;
  /** The name of a user by id, or `undefined` while it loads or is unknown (the id is shown then). */
  readonly user?: ((id: string) => string | undefined) | undefined;
}

// the formatters of a locale and options, made once: a list formats every cell with the same few
const formats = new Map<string, unknown>();
function cached<F>(Make: new (locale?: string, options?: object) => F, locale: string | undefined, options: object): F {
  const key = `${Make.name} ${locale ?? ''} ${JSON.stringify(options)}`;
  let f = formats.get(key) as F | undefined;
  if (!f) formats.set(key, (f = new Make(locale, options)));
  return f;
}
const dateFormat = (locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  cached(Intl.DateTimeFormat, locale, options);
const numberFormat = (locale: string | undefined, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat =>
  cached(Intl.NumberFormat, locale, options);
// `toLocaleString`'s fields: numeric date and time with seconds
const allFields: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
};
const timeSpan = /^(-)?(?:(\d+)\.)?(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/;
const spanUnits = ['day', 'hour', 'minute', 'second'] as const;

/**
 * A .NET `TimeSpan` as the backend writes it (`[-][d.]hh:mm:ss[.fffffff]`) in words: its largest unit that is not zero and
 * the next one when that is not zero either, fractions of a second left out ("2 days 3 hr", "1 Std. 10 Min.", "45 sec";
 * zero is "0 min"), with the locale's unit names in a style, or with the app's own (`DurationUnits`, "1 h 10 min").
 * `undefined` for a text of another form.
 */
export function formatDuration(
  value: string,
  locale?: string,
  style: 'short' | 'long' | 'narrow' | DurationUnits = 'short',
): string | undefined {
  const m = timeSpan.exec(value);
  if (!m) return undefined;
  const parts = [m[2], m[3], m[4], m[5]].map((p) => Number(p ?? 0));
  const first = parts.findIndex((p) => p !== 0);
  const shown = first < 0 ? [2] : first < 3 && parts[first + 1] !== 0 ? [first, first + 1] : [first];
  const texts = shown.map((i, n) => {
    const amount = (n === 0 && m[1] ? -1 : 1) * (parts[i] ?? 0);
    const unit = spanUnits[i] ?? 'minute';
    return typeof style === 'object'
      ? `${numberFormat(locale).format(amount)} ${style[unit]}`
      : numberFormat(locale, { style: 'unit', unit, unitDisplay: style }).format(amount);
  });
  return style === 'long'
    ? new Intl.ListFormat(locale, { type: 'unit', style: 'long' }).format(texts)
    : texts.join(' ');
}

/**
 * A value as text, by its shape: an enum by its label (`enum.<Enum>.<value>`), a boolean as yes or no; numbers, dates,
 * instants and durations in `format`'s locale and notation (by default the browser's locale and its defaults); a
 * reference by the name `name` finds (else the id), a user by the name `format.user` finds (else the id); a list joined
 * with commas, a record as `member: value` pairs with the model's labels (`field.<Record>.<member>`); a place on a plan by
 * its sheet, or by the name of what it is on; the sheets of a plan by their names; nothing is `—`. The text of a list cell, its
 * search text and its CSV value.
 */
export function formatValue(
  value: unknown,
  shape: FieldShape | undefined,
  texts: Readonly<Record<string, string>>,
  t: T,
  name: (aggregate: string, id: string) => string | undefined = () => undefined,
  format: ValueFormat = {},
): string {
  if (value === null || value === undefined || value === '')
    return shape?.type === 'place' ? placeWord(t, 'plan.unplaced') : '—';
  if (Array.isArray(value)) return value.map((v) => formatValue(v, shape?.of, texts, t, name, format)).join(', ');
  const { locale, notation = {} } = format;
  switch (shape?.type) {
    case 'enum':
      return shape.enum ? text(texts, [`enum.${shape.enum}.${plain(value)}`], plain(value)) : plain(value);
    case 'boolean':
      return t(value === true ? 'ui.yes' : 'ui.no');
    case 'number':
    case 'integer':
      return typeof value === 'number' ? numberFormat(locale).format(value) : plain(value);
    case 'date': {
      // a date has no time zone: read and written in UTC, so it is the same day everywhere
      const d = typeof value === 'string' ? new Date(`${value}T00:00:00Z`) : undefined;
      return d && !isNaN(d.getTime())
        ? dateFormat(locale, { ...(notation.date ?? {}), timeZone: 'UTC' }).format(d)
        : plain(value);
    }
    case 'datetime': {
      const d = typeof value === 'string' ? new Date(value) : undefined;
      return d && !isNaN(d.getTime()) ? dateFormat(locale, notation.dateTime ?? allFields).format(d) : plain(value);
    }
    case 'duration':
      return (
        (typeof value === 'string' && notation.duration !== 'digital'
          ? formatDuration(value, locale, notation.duration)
          : undefined) ?? plain(value)
      );
    case 'user':
      return format.user?.(plain(value)) ?? plain(value);
    case 'id':
      return (shape.id ? name(shape.id, plain(value)) : undefined) ?? plain(value);
    case 'place': {
      const at = targetOf(value, shape);
      return (
        shape.sheets?.[plain((value as { sheet?: unknown }).sheet)] ??
        (at && name(at.aggregate, at.id)) ??
        placeWord(t, 'plan.somewhere')
      );
    }
    case 'plan':
      return Object.values(sheetNames(value)).join(', ') || '—';
    case 'record':
      return typeof value === 'object'
        ? Object.entries(value)
            .map(
              ([k, v]) =>
                `${memberLabel(shape, k, texts)}: ${formatValue(v, shape.fields?.[k], texts, t, name, format)}`,
            )
            .join('; ')
        : plain(value);
    default:
      return plain(value);
  }
}

/** The label of a record's member: the model's text `field.<Record>.<member>`, else the member's name in words. */
export function memberLabel(record: FieldShape, member: string, texts: Readonly<Record<string, string>>): string {
  return text(texts, record.record ? [`field.${record.record}.${member}`] : [], humanize(member));
}

/** A field's shape with the model's reference added (list rows carry no `x-tarol-id`: Tarol-Svelte BC-29). */
export function withReference(shape: FieldShape | undefined, aggregate: string | undefined): FieldShape | undefined {
  if (!shape || !aggregate) return shape;
  if (shape.type === 'list' && shape.of) return { ...shape, of: { ...shape.of, type: 'id', id: aggregate } };
  return { ...shape, type: 'id', id: aggregate };
}

/** A place's shape with the things it may be on, and the sheets that the page shows itself: `formatValue` names it by them. */
export function withPlace(
  shape: FieldShape | undefined,
  things: 'code' | readonly PlanThingModel[] | undefined,
  sheets: Readonly<Record<string, string>> = {},
): FieldShape {
  return { ...shape, type: 'place', sheets, ...(things && things !== 'code' ? { on: things } : {}) };
}

/** The names of the sheets in a plan, by their ids. */
export function sheetNames(plan: unknown): Readonly<Record<string, string>> {
  const all = (plan as { sheets?: unknown } | null | undefined)?.sheets;
  return Object.fromEntries(
    (Array.isArray(all) ? (all as readonly { id: string; name: string }[]) : []).map((s) => [s.id, s.name]),
  );
}

/**
 * What a value leads to: the record a reference names, or the thing whose plan a place is on, unless that is the record with the
 * place itself.
 */
export function targetOf(
  value: unknown,
  shape: FieldShape | undefined,
): { readonly aggregate: string; readonly id: string } | undefined {
  if (shape?.type === 'id')
    return shape.id && typeof value === 'string' ? { aggregate: shape.id, id: value } : undefined;
  const { of, kind } = (value ?? {}) as { readonly of?: unknown; readonly kind?: unknown };
  const thing = typeof of === 'string' ? shape?.on?.find((o) => (o.kind ?? null) === (kind ?? null)) : undefined;
  return thing && thing.at.length > 0 ? { aggregate: thing.aggregate, id: of as string } : undefined;
}

/** A field's shape as a user's (S-15): a member the model types `User` (`ReadModel.users`), or a list of them. */
export function withUser(shape: FieldShape | undefined): FieldShape {
  if (shape?.type === 'list') return { ...shape, of: { ...(shape.of ?? {}), type: 'user' } };
  return { ...(shape ?? {}), type: 'user' };
}

/** The user ids in a value of a user member: a text, or a list of them. */
export function userIds(value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string' && v !== '');
}

/**
 * The aggregates a set of fields refers to (`id`, lists of them, and those inside records and lists of records), with the
 * model's references added.
 */
export function referencedAggregates(
  fields: Readonly<Record<string, FieldShape>>,
  references: Readonly<Record<string, string>> = {},
): string[] {
  const out = new Set<string>(Object.values(references));
  const visit = (f: FieldShape | undefined): void => {
    if (!f) return;
    if (f.type === 'id' && f.id) out.add(f.id);
    // what a place is on; the record itself needs no name on its own page
    for (const o of f.on ?? []) if (o.at.length > 0) out.add(o.aggregate);
    visit(f.of);
    for (const m of Object.values(f.fields ?? {})) visit(m);
  };
  for (const f of Object.values(fields)) visit(f);
  return [...out].sort();
}

/** Values as the endpoint of a list reads them: a set filter's as a set. */
export const asQuery = (shape: ReadShape, values: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, shape.filters?.[k]?.type === 'list' && !Array.isArray(v) ? [v] : v]),
  );

/** One finding of Tarol-Net's `GET /findings`: its code, severity, the aggregate and id it is about, and its values. */
export interface Finding {
  /** The model's code (`asset-non-compliant`). */
  readonly code: string;
  /** `Error`, `Warning` or `Info`. */
  readonly severity: string;
  /** The aggregate it is about (`Asset`). */
  readonly aggregate: string;
  /** The aggregate's id. */
  readonly id: string;
  /** The values its message reads, as text (an instant as `yyyy-MM-ddTHH:mm:ssZ`). */
  readonly values: Readonly<Record<string, string>>;
}

const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;

/**
 * A finding's message: the model's text `finding.<code>` with its `{values}` filled in, an instant in the locale (short
 * date and time, or the app's `dateTime` options), any other value as written; the code when the texts don't have the
 * message.
 */
export function findingText(
  f: Finding,
  texts: Readonly<Record<string, string>>,
  locale?: string,
  dateTime: Intl.DateTimeFormatOptions = { dateStyle: 'short', timeStyle: 'short' },
): string {
  const shown = (v: string): string => (instant.test(v) ? dateFormat(locale, dateTime).format(new Date(v)) : v);
  return text(texts, [`finding.${f.code}`], f.code).replace(/\{(\w+)\}/g, (_, k: string) => shown(f.values[k] ?? ''));
}

const severities = ['Error', 'Warning', 'Info'];
const ordinal = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Whether a finding passes a findings filter as the backend applies it: `code`, `severity`, `aggregate` (a value or a set), `id`. */
export function findingPasses(f: Finding, filter: Readonly<Record<string, unknown>>): boolean {
  const passes = (key: string, value: string): boolean => {
    const want = filter[key];
    return want == null || (Array.isArray(want) ? want.includes(value) : want === value);
  };
  return (
    passes('code', f.code) && passes('severity', f.severity) && passes('aggregate', f.aggregate) && passes('id', f.id)
  );
}

/**
 * The backend's findings with those the app computes (`extra`) that pass the filter, in the backend's order: severity
 * (errors first), aggregate, code, id (Tarol-Net's `Findings.Order`; a Guid's order is its text's). An extra finding the
 * backend has too (code, aggregate and id) is left out.
 */
export function mergeFindings(
  server: readonly Finding[],
  extra: readonly Finding[],
  filter: Readonly<Record<string, unknown>> = {},
): Finding[] {
  const key = (f: Finding): string => `${f.code}/${f.aggregate}/${f.id}`;
  const seen = new Set(server.map(key));
  const rank = (f: Finding): number => (severities.indexOf(f.severity) + 4) % 4;
  return [...server, ...extra.filter((f) => findingPasses(f, filter) && !seen.has(key(f)))].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      ordinal(a.aggregate, b.aggregate) ||
      ordinal(a.code, b.code) ||
      ordinal(a.id.toLowerCase(), b.id.toLowerCase()),
  );
}
