import { refused } from './letters.js';
import { builtin, byId, isItem, isOwn, levelOf, without } from './lists.js';
import { members, normal, partJson, sorted, toJson, unknownIn } from './normal.js';
import type { Data, FormattedText, Json, Line, Part, Row, Run } from './types.js';
import { lengthOf, runsOf } from './words.js';

/** What a field allows. What is missing isn't allowed; a member that this version doesn't know is ignored. */
export interface TextRules {
  /** The ranks of headings, 1 to 3. */
  readonly headings?: readonly number[];
  /** Bullets and numbers. */
  readonly lists?: boolean;
  /** Tables. */
  readonly tables?: boolean;
  /** Pictures. */
  readonly images?: boolean;
  /** Bold text. */
  readonly bold?: boolean;
  /** Italic text. */
  readonly italic?: boolean;
  /** Links to web addresses. */
  readonly webLinks?: boolean;
  /** The kinds of targets. */
  readonly targets?: readonly string[];
  /** The keys of paragraph styles. */
  readonly paragraphStyles?: readonly string[];
  /** The keys of text styles. */
  readonly textStyles?: readonly string[];
  /** Own kinds of blocks. */
  readonly blocks?: readonly string[];
  /** Own kinds inside a line. */
  readonly inlines?: readonly string[];
  /** The most characters. */
  readonly max?: number;
}

/** One reason why a text can't be saved: the same as the server's. */
export interface TextError {
  /** `""` the text, `wep004` a part, `wep005/ra0001/ca0001` a cell, `parts[3]` a part without a usable id. */
  readonly path: string;
  /** Its code, `Text.NotAllowed`. */
  readonly code: string;
  /** What it is about; its form depends on the code. */
  readonly detail?: string;
}

/** What the check has to know about an own kind. */
export interface KindCheck {
  /** Whether a block has a line of text, or is one thing. Missing for an inline. */
  readonly place?: 'line' | 'object';
  /** The detail of `Text.Data`, or nothing if the data is right. */
  check?(data: Data): string | undefined;
  /** What the data says in words; without it the words are the writer's own. */
  alt?(data: Data): string;
  /** What the data leads to: `asset:a1`. */
  targets?(data: Data): string[];
}

/** The own kinds that are registered. */
export interface Kinds {
  /** Blocks by their kind. */
  readonly blocks?: Readonly<Record<string, KindCheck>>;
  /** Inlines by their kind. */
  readonly inlines?: Readonly<Record<string, KindCheck>>;
}

/** The limits of every text. */
export const limits = Object.freeze({
  bytes: 200_000,
  parts: 1_500,
  images: 20,
  targets: 200,
  columns: 12,
  rows: 200,
  level: 4,
  alt: 300,
  address: 500,
  start: 9_999,
  data: 20_000,
  dataDepth: 8,
  errors: 20,
});

const bytes = (s: string): number => new TextEncoder().encode(s).length;
/** Whether an id of a part, a row or a column has the right form. */
export const isId = (s: string): boolean => /^[a-z0-9]{6,12}$/.test(s);
const isKey = (s: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(s);
const own = <T>(of: Readonly<Record<string, T>> | undefined, name: string): T | undefined =>
  of && Object.hasOwn(of, name) ? of[name] : undefined;
const cut = (s: string): string => s.slice(0, 40);

/** Whether a web address may stand in a text: `http`, `https` with a host and no user, or `mailto`. */
export const isAddress = (address: string): boolean =>
  address.length <= limits.address &&
  !/[\s"<>\\^`{|}]/.test(address) &&
  refused(address, false) === undefined &&
  // a host begins with a letter or a digit, or is an address of numbers in brackets; nothing in it is written as %40
  /^(https?:\/\/(\[[0-9a-f:.]+\]|[a-z0-9\u0080-\uffff][^\s/?#@:%[\]]*)(:[0-9]{1,5})?([/?#]\S*)?|mailto:[^\s?@]+@[^\s?@]+(\?\S*)?)$/i.test(
    address,
  );

/** The own kind of a block, if it is registered. */
export const blockOf = (kinds: Kinds, p: Line): KindCheck | undefined =>
  isOwn(p.kind) ? own(kinds.blocks, p.kind) : undefined;
/** The own kind of an inline, if it is registered. */
export const inlineOf = (kinds: Kinds, r: Run): KindCheck | undefined =>
  r.inline === undefined ? undefined : own(kinds.inlines, r.inline);

function strange(p: Part): string | undefined {
  const line = (l: Line): (string | undefined)[] => [
    unknownIn(l, 'line'),
    ...(l.runs ?? []).map((r) => unknownIn(r, 'run')),
  ];
  return [
    unknownIn(p, 'part'),
    ...(p.columns ?? []).map((c) => unknownIn(c, 'column')),
    ...(p.rows ?? []).flatMap((r) => [
      unknownIn(r, 'row'),
      ...r.cells.flatMap((c) => [unknownIn(c, 'cell'), ...c.lines.flatMap(line)]),
    ]),
    ...(p.runs ?? []).map((r) => unknownIn(r, 'run')),
  ].find((name) => name !== undefined);
}

/** Whether something that this version doesn't know is in a part. */
const isOdd = (p: Part): boolean =>
  strange(p) !== undefined ||
  runsOf(p).some((r) => r.text === undefined && r.target === undefined && r.inline === undefined);
const rows = new WeakMap<Row, boolean>();
/** The same for a row: after a letter in one cell nobody looks through the other rows again. */
function isOddRow(r: Row): boolean {
  let yes = rows.get(r);
  if (yes === undefined) rows.set(r, (yes = isOdd({ id: '', kind: 'table', rows: [r] })));
  return yes;
}

const newers = new WeakMap<Kinds, WeakMap<Part, boolean>>();
/** Whether a newer version wrote a part, or an application's kind that isn't registered: it can stay, move or go. */
export function isNewer(p: Part, kinds: Kinds): boolean {
  let known = newers.get(kinds);
  if (!known) newers.set(kinds, (known = new WeakMap()));
  let yes = known.get(p);
  if (yes === undefined) {
    yes =
      (!builtin.includes(p.kind) && !blockOf(kinds, p)) ||
      isOdd(p.rows ? { ...p, rows: [] } : p) ||
      !!p.rows?.some(isOddRow);
    known.set(p, yes);
  }
  return yes;
}

/** An own inline without its look: equal ones may stand anywhere. */
export const bareInline = (r: Run): string => sorted({ inline: r.inline, data: r.data ?? {}, alt: r.alt ?? '' });

/** What a text leads to: `asset:…` for a target, `image:…` for a picture. */
export function leadsOf(parts: readonly Part[], kinds: Kinds = {}): Set<string> {
  const out = new Set<string>();
  for (const p of parts) {
    if (p.image !== undefined) out.add(`image:${p.image}`);
    for (const x of blockOf(kinds, p)?.targets?.(p.data ?? {}) ?? []) out.add(x);
    for (const r of runsOf(p)) {
      if (r.target !== undefined) out.add(`${r.target}:${r.id ?? ''}`);
      for (const x of inlineOf(kinds, r)?.targets?.(r.data ?? {}) ?? []) out.add(x);
    }
  }
  return out;
}

/** What a part had when it was stored: it may go on using it, although the field no longer allows it. */
export interface Had {
  /** Bullets or numbers in the cells of a table. */
  readonly lists: boolean;
  /** Bold text. */
  readonly bold: boolean;
  /** Italic text. */
  readonly italic: boolean;
  /** Paragraph styles. */
  readonly styles: ReadonlySet<string | undefined>;
  /** Text styles. */
  readonly textStyles: ReadonlySet<string | undefined>;
  /** Web addresses. */
  readonly links: ReadonlySet<string | undefined>;
  /** Targets, `asset:a1`. */
  readonly targets: ReadonlySet<string | undefined>;
  /** Kinds of own inlines. */
  readonly inlines: ReadonlySet<string | undefined>;
}

const hads = new WeakMap<Part, Had>();
const nothing: Part = { id: '', kind: '' };
/** What a part had when it was stored. */
export function hadOf(stored: Part = nothing): Had {
  let had = hads.get(stored);
  if (!had) {
    const runs = runsOf(stored);
    const lines = (stored.rows ?? []).flatMap((r) => r.cells.flatMap((c) => c.lines));
    had = {
      lists: lines.some((l) => l.kind !== 'paragraph'),
      bold: runs.some((r) => r.bold),
      italic: runs.some((r) => r.italic),
      styles: new Set([stored.style, ...lines.map((l) => l.style)]),
      textStyles: new Set(runs.map((r) => r.style)),
      links: new Set(runs.map((r) => r.link)),
      targets: new Set(runs.map((r) => (r.target === undefined ? undefined : `${r.target}:${r.id ?? ''}`))),
      inlines: new Set(runs.map((r) => r.inline)),
    };
    hads.set(stored, had);
  }
  return had;
}

/** Whether a field allows a kind of block, or the stored part was one already. */
export function allowsKind(rules: TextRules, p: Pick<Part, 'kind' | 'level'>, was?: Part): boolean {
  const { kind, level = 0 } = p;
  if (kind === 'paragraph') return true;
  if (kind === 'heading') return !!rules.headings?.includes(level) || (was?.kind === 'heading' && was.level === level);
  if (kind === 'bullet' || kind === 'number') return !!rules.lists || was?.kind === 'bullet' || was?.kind === 'number';
  if (was?.kind === kind) return true;
  if (kind === 'image') return !!rules.images;
  if (kind === 'table') return !!rules.tables;
  return !!rules.blocks?.includes(kind);
}

/** The levels that a line may have under one of level `above`, or nothing if its own fits. */
function levelError(p: Line, above: number): string | undefined {
  const item = isItem(p);
  const least = item ? 1 : 0;
  const most = item ? Math.min(above + 1, limits.level) : p.kind === 'heading' ? 0 : above;
  const level = p.kind === 'heading' ? 0 : (p.level ?? 0);
  return level < least || level > most ? `${String(least)}..${String(most)}` : undefined;
}

function dataError(data: Data, kind: KindCheck): string | undefined {
  const walk = (value: Json, depth: number): string | undefined => {
    if (typeof value === 'number') {
      if (Number.isInteger(value)) return Number.isSafeInteger(value) ? undefined : 'number';
      return Math.abs(value) >= 1e-6 && Number(value.toPrecision(15)) === value ? undefined : 'number';
    }
    if (typeof value === 'string') return refused(value, true) && 'text';
    if (typeof value !== 'object' || value === null) return undefined;
    if (depth > limits.dataDepth) return 'depth';
    for (const [name, inner] of Object.entries(value)) {
      const error = (!Array.isArray(value) && refused(name, false) ? 'text' : undefined) ?? walk(inner, depth + 1);
      if (error) return error;
    }
    return undefined;
  };
  return (bytes(sorted(data)) > limits.data ? 'size' : undefined) ?? walk(data, 1) ?? kind.check?.(data);
}

/** The members that a part of a known kind may have besides its id and its kind. */
export const membersOf = (p: Part, kinds: Kinds): readonly string[] =>
  partMembers[blockOf(kinds, p)?.place ?? p.kind] ?? partMembers['other'] ?? [];

const partMembers: Readonly<Record<string, readonly string[]>> = {
  heading: ['level', 'runs'],
  image: ['level', 'image', 'alt', 'width'],
  table: ['level', 'columns', 'head', 'rows'],
  line: ['level', 'runs', 'alt', 'data'],
  object: ['level', 'alt', 'data'],
  other: ['level', 'start', 'style', 'runs'],
};

/** What the check may know besides the text. */
export interface CheckOptions {
  /** The text in the store: what it has may stay. */
  readonly stored?: FormattedText | undefined;
  /** The own kinds that are registered. */
  readonly kinds?: Kinds;
  /** What is there and may be seen by the writer: `asset:…`, `image:…`. A page can't know it, and leaves it out. */
  readonly known?: ReadonlySet<string>;
}

/**
 * Whether a text may be saved in a field: the same check as the server's, at most 20 errors. What the stored text has may
 * stay, although the field no longer allows it. Without a stored text it says what is to do.
 */
export function check(rules: TextRules, text: FormattedText, options: CheckOptions = {}): TextError[] {
  return errorsOf(rules, text, options);
}

/** The errors that count for whoever asks, at most 20 of these. */
export function errorsOf(
  rules: TextRules,
  text: FormattedText,
  options: CheckOptions,
  counts: (code: string) => boolean = () => true,
): TextError[] {
  const { stored, known, kinds = {} } = options;
  const errors: TextError[] = [];
  const add = (path: string, name: string, detail?: string): void => {
    const code = `Text.${name}`;
    if (
      counts(name) &&
      errors.length < limits.errors &&
      !errors.some((e) => e.path === path && e.code === code && e.detail === detail)
    )
      errors.push({ path, code, ...(detail === undefined ? {} : { detail }) });
  };
  const alone = (code: string, detail: string): TextError[] => [{ path: '', code: `Text.${code}`, detail }];

  const json = toJson(text);
  const storedJson = stored && toJson(stored);
  if (json === storedJson) return [];
  if (text.v !== 1) return alone('Version', String(text.v));
  if (stored && stored.v !== 1) return alone('Version', String(stored.v));
  const beside = differentBeside(text, stored);
  if (beside !== undefined) return alone('Beside', cut(beside));
  const size = bytes(json);
  if (size > Math.max(limits.bytes, storedJson === undefined ? 0 : bytes(storedJson)))
    return alone('TooLarge', `${String(size)}/${String(limits.bytes)}`);
  const parts = normal(text).parts;
  const before = stored ? normal(stored).parts : [];
  if (parts.length > Math.max(limits.parts, before.length))
    return alone('TooManyParts', `${String(parts.length)}/${String(limits.parts)}`);
  const led = leadsOf(before, kinds);
  const fresh = [...leadsOf(parts, kinds)].filter((x) => !led.has(x)).length;
  if (fresh > limits.targets) return alone('TooManyTargets', `${String(fresh)}/${String(limits.targets)}`);

  const old = byId(before);
  const oldInlines = new Set(
    before
      .flatMap(runsOf)
      .filter((r) => r.inline !== undefined)
      .map(bareInline),
  );
  const missing = (lead: string): boolean => known !== undefined && !led.has(lead) && !known.has(lead);

  const alt = (path: string, s: string): void => {
    if (s.length > limits.alt) add(path, 'AltTooLong', `${String(s.length)}/${String(limits.alt)}`);
    const letter = refused(s, false);
    if (letter) add(path, 'Character', letter);
  };
  const data = (path: string, x: Pick<Part, 'data' | 'alt'>, kind: KindCheck): void => {
    const d = x.data ?? {};
    const error = dataError(d, kind);
    if (error) {
      add(path, 'Data', error);
      return;
    }
    if (x.alt !== undefined) alt(path, x.alt);
    if (kind.alt && kind.alt(d) !== x.alt) add(path, 'Alt');
    for (const lead of kind.targets?.(d) ?? []) if (missing(lead)) add(path, 'TargetUnknown', lead);
  };
  const style = (path: string, key: string | undefined, had: Had): void => {
    if (key !== undefined && !rules.paragraphStyles?.includes(key) && !had.styles.has(key))
      add(path, 'StyleNotAllowed', cut(key));
  };
  const run = (path: string, r: Run, had: Had): void => {
    const target = r.target === undefined ? undefined : `${r.target}:${r.id ?? ''}`;
    const sorts = [r.text, r.target, r.inline].filter((x) => x !== undefined).length;
    if (
      sorts !== 1 ||
      (r.target !== undefined) !== (r.id !== undefined) ||
      (r.link !== undefined && r.text === undefined) ||
      (r.inline === undefined ? r.data !== undefined || r.alt !== undefined : r.alt === undefined) ||
      (r.target !== undefined &&
        (!/^[a-z][a-z0-9-]{0,39}$/.test(r.target) || r.target === 'image' || !isKey(r.id ?? '')))
    ) {
      add(path, 'Shape', 'run');
      return;
    }
    const letter = refused(r.text ?? '', true);
    if (letter) add(path, 'Character', letter);
    if (r.bold && !rules.bold && !had.bold) add(path, 'NotAllowed', 'bold');
    if (r.italic && !rules.italic && !had.italic) add(path, 'NotAllowed', 'italic');
    if (r.style !== undefined && !rules.textStyles?.includes(r.style) && !had.textStyles.has(r.style))
      add(path, 'StyleNotAllowed', cut(r.style));
    if (r.link !== undefined && !had.links.has(r.link)) {
      if (!rules.webLinks) add(path, 'NotAllowed', 'link');
      else if (!isAddress(r.link)) add(path, 'Address', cut(r.link));
    }
    if (target !== undefined && r.target !== undefined && !had.targets.has(target)) {
      if (!rules.targets?.includes(r.target)) add(path, 'NotAllowed', r.target);
      else if (missing(target)) add(path, 'TargetUnknown', target);
    }
    if (r.inline !== undefined) {
      const kind = inlineOf(kinds, r);
      const same = oldInlines.has(bareInline(r));
      if (!kind) {
        if (!same) add(path, 'UnknownKind', cut(r.inline));
      } else {
        if (!rules.inlines?.includes(r.inline) && !had.inlines.has(r.inline)) add(path, 'NotAllowed', r.inline);
        if (!same) data(path, r, kind);
      }
    }
  };
  const starts = (l: Line): boolean =>
    l.start === undefined || (l.kind === 'number' && l.start >= 1 && l.start <= limits.start);
  const cell = (path: string, lines: readonly Line[], had: Had): void => {
    let above = 0;
    for (const l of lines) {
      if (!['paragraph', 'bullet', 'number'].includes(l.kind) || !starts(l)) {
        add(path, 'Shape', 'line');
        return;
      }
      const error = levelError(l, above);
      above = levelOf(l);
      if (error) add(path, 'Level', error);
      if (l.kind !== 'paragraph' && !rules.lists && !had.lists) add(path, 'NotAllowed', l.kind);
      style(path, l.style, had);
      for (const r of l.runs ?? []) run(path, r, had);
    }
  };
  const table = (p: Part, was: Part | undefined, had: Had): void => {
    const { columns = [], rows = [] } = p;
    const unique = (list: readonly { readonly id: string }[]): boolean =>
      list.length > 0 && list.every((x) => isId(x.id)) && new Set(list.map((x) => x.id)).size === list.length;
    if (columns.length > Math.max(limits.columns, was?.columns?.length ?? 0))
      add(p.id, 'TooManyColumns', `${String(columns.length)}/${String(limits.columns)}`);
    else if (rows.length > Math.max(limits.rows, was?.rows?.length ?? 0))
      add(p.id, 'TooManyRows', `${String(rows.length)}/${String(limits.rows)}`);
    else if (!unique(columns)) add(p.id, 'Table', 'columns');
    else if (!unique(rows)) add(p.id, 'Table', 'rows');
    else if (rows.some((r) => r.cells.length !== columns.length)) add(p.id, 'Table', 'cells');
    else
      for (const r of rows)
        r.cells.forEach((c, x) => {
          cell(`${p.id}/${r.id}/${columns[x]?.id ?? ''}`, c.lines, had);
        });
  };
  const part = (p: Part, was: Part | undefined): void => {
    const kind = blockOf(kinds, p);
    const { id } = p;
    if (!builtin.includes(p.kind) && !kind) {
      add(id, 'UnknownKind', cut(p.kind));
      return;
    }
    const more = strange(p);
    if (more !== undefined) add(id, 'UnknownMember', cut(more));
    const may = membersOf(p, kinds);
    const only = Object.keys(p).every(
      (name) =>
        name === 'id' || name === 'kind' || may.includes(name) || !(members.part as readonly string[]).includes(name),
    );
    const complete = kind
      ? kind.place === 'line'
        ? p.runs !== undefined
        : p.alt !== undefined
      : p.kind === 'heading'
        ? p.runs !== undefined && p.level !== undefined && p.level >= 1 && p.level <= 3
        : p.kind === 'image'
          ? p.image !== undefined && isKey(p.image) && (p.width === undefined || (p.width >= 10 && p.width <= 100))
          : p.kind === 'table'
            ? p.columns !== undefined && p.rows !== undefined
            : p.runs !== undefined && starts(p);
    if (!only || !complete) {
      add(id, 'Shape', p.kind);
      return;
    }
    const had = hadOf(was);
    if (!allowsKind(rules, p, was)) add(id, 'NotAllowed', p.kind === 'heading' ? `heading ${String(p.level)}` : p.kind);
    if (p.image !== undefined) {
      if (missing(`image:${p.image}`)) add(id, 'ImageUnknown', p.image);
      if (p.alt !== undefined && p.alt !== was?.alt) alt(id, p.alt);
    }
    if (kind && !(was?.kind === p.kind && sorted(was.data ?? {}) === sorted(p.data ?? {}) && was.alt === p.alt))
      data(id, p, kind);
    style(id, p.style, had);
    for (const r of p.runs ?? []) run(id, r, had);
    if (p.kind === 'table') table(p, was, had);
  };

  /** The levels that would fit. Nobody knows whether a part of an unknown kind is an item, so it may be one. */
  const levels = (p: Part, was: Part | undefined, over: number): string | undefined => {
    if (builtin.includes(p.kind) || isItem(p) || blockOf(kinds, p)) return levelError(p, over);
    const most = Math.min(over + 1, limits.level);
    const { level = 0 } = p;
    return was && (was.level ?? 0) !== level && (level < 0 || level > most) ? `0..${String(most)}` : undefined;
  };
  const stoodUnder = new Map<string, number>();
  let above = 0;
  for (const p of before) {
    if (!stoodUnder.has(p.id)) stoodUnder.set(p.id, above);
    above = levelOf(p);
  }

  const ids = new Set<string>();
  above = 0;
  parts.forEach((p, i) => {
    const over = above;
    above = levelOf(p);
    if (!isId(p.id)) {
      add(`parts[${String(i)}]`, 'PartId');
      return;
    }
    if (ids.has(p.id)) add(p.id, 'PartTwice');
    ids.add(p.id);
    const was = old.get(p.id);
    const equal = was !== undefined && partJson(was) === partJson(p);
    // an equal part under the level it stood under is where it was, also when nobody ever checked it
    const level = equal && stoodUnder.get(p.id) === over ? undefined : levels(p, was, over);
    if (level) add(p.id, 'Level', level);
    if (equal) return;
    if (was && isNewer(was, kinds)) {
      if (withoutLevel(was) !== withoutLevel(p)) add(p.id, 'NewerPart');
      return;
    }
    part(p, was);
  });

  const images = (list: readonly Part[]): number => list.filter((p) => p.image !== undefined).length;
  if (images(parts) > Math.max(limits.images, images(before)))
    add('', 'TooManyImages', `${String(images(parts))}/${String(limits.images)}`);
  if (rules.max !== undefined) {
    const long = lengthOf({ parts });
    if (long > Math.max(rules.max, lengthOf({ parts: before })))
      add('', 'TooLong', `${String(long)}/${String(rules.max)}`);
  }
  return errors;
}

function withoutLevel(p: Part): string {
  if (p.kind === 'heading') return partJson(p);
  return partJson(without(p, 'level'));
}

/** The first member beside the parts, sorted, that isn't what was stored. */
function differentBeside(text: FormattedText, stored: FormattedText | undefined): string | undefined {
  const now = text as unknown as Readonly<Record<string, Json>>;
  const was = (stored ?? {}) as unknown as Readonly<Record<string, Json>>;
  return [...new Set([...Object.keys(now), ...Object.keys(was)])]
    .filter((name) => name !== 'v' && name !== 'parts')
    .sort()
    .find((name) => sorted(now[name]) !== sorted(was[name]));
}
