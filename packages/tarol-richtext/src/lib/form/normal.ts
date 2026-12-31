import type { Json, Cell, Column, FormattedText, Line, Part, Row, Run } from './types.js';

type Members = Readonly<Record<string, unknown>>;

/** The members that this version knows, in the order in which they are written. */
export const members = {
  text: ['v', 'parts'],
  part: ['id', 'kind', 'level', 'start', 'style', 'runs', 'image', 'alt', 'width', 'columns', 'head', 'rows', 'data'],
  column: ['id'],
  row: ['id', 'cells'],
  cell: ['lines'],
  line: ['kind', 'level', 'start', 'style', 'runs'],
  run: ['text', 'target', 'id', 'inline', 'data', 'alt', 'bold', 'italic', 'style', 'link'],
} as const;

const isObject = (x: unknown): x is Members => typeof x === 'object' && x !== null && !Array.isArray(x);

/** JSON with sorted members on every level. An object puts a member named `7` first, whatever was sorted: so by hand. */
export function sorted(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(sorted).join(',')}]`;
  if (!isObject(value)) return JSON.stringify(value);
  return `{${Object.keys(value)
    .sort()
    .map((name) => `${JSON.stringify(name)}:${sorted(value[name])}`)
    .join(',')}}`;
}

/** The first member, sorted, that this version doesn't know. */
export function unknownIn(value: object, level: keyof typeof members): string | undefined {
  const known: readonly string[] = members[level];
  return Object.keys(value)
    .filter((name) => !known.includes(name))
    .sort()[0];
}

/** The objects that this file wrote: they are normal, so nobody has to look again. */
const made = new WeakSet<object>();

/** A copy that nobody can change. */
export function frozen(value: Json): Json {
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return Object.freeze(value.map(frozen));
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([name, v]) => [name, frozen(v)])));
}

const empty: Members = { bold: false, italic: false, head: false, alt: '', level: 0 };

/** The members that are written, in their order: the known ones, then the rest sorted. */
function written<T extends object>(value: T, level: keyof typeof members, change: Members = {}): T {
  const known: readonly string[] = members[level];
  const all = { ...value, ...change } as Members;
  const out: [string, unknown][] = [];
  for (const name of known) {
    const v = all[name];
    if (v === undefined || v === null || v === empty[name]) continue;
    if (name === 'data' && isObject(v) && Object.keys(v).length === 0) continue;
    out.push([name, name === 'data' ? frozen(v as Json) : v]);
  }
  for (const name of Object.keys(all).sort()) if (!known.includes(name)) out.push([name, all[name]]);
  // fromEntries makes a member named __proto__ a member, an assignment wouldn't
  const result = Object.freeze(Object.fromEntries(out)) as T;
  made.add(result);
  return result;
}

const looks = ['text', 'bold', 'italic', 'style', 'link'];
/** What a run is besides its text: neighbours for which it is the same are one run. */
const besideText = (run: Run): string =>
  Object.keys(run).every((name) => looks.includes(name))
    ? `${run.bold ? 'b' : ''}${run.italic ? 'i' : ''}${run.style === undefined ? '' : `s${run.style}`}|${run.link === undefined ? '' : `l${run.link}`}`
    : sorted({ ...run, text: '' });

/** Runs in normal form: no empty one, and neighbours that differ only in their text are one. */
export function normalRuns(runs: readonly Run[]): readonly Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const r = made.has(run) ? run : written(run, 'run');
    if (r.text === '' && unknownIn(r, 'run') === undefined) continue;
    const last = out.at(-1);
    if (last?.text !== undefined && r.text !== undefined && besideText(last) === besideText(r))
      out[out.length - 1] = written({ ...last, text: last.text + r.text }, 'run');
    else out.push(r);
  }
  return Object.freeze(out);
}

/** Leaves an object that is normal already as it is, so what wasn't changed stays the same object. */
const once =
  <T extends object>(make: (x: T) => T) =>
  (x: T): T =>
    made.has(x) ? x : make(x);

const normalLine = <T extends Line>(line: T, level: 'line' | 'part', change: Members = {}): T =>
  written(line, level, { ...(line.runs ? { runs: normalRuns(line.runs) } : {}), ...change });

const normalCellLine = once((line: Line) => normalLine(line, 'line'));
const normalCell = once((cell: Cell) =>
  written(cell, 'cell', {
    lines: Object.freeze((cell.lines.length ? cell.lines : [{ kind: 'paragraph', runs: [] }]).map(normalCellLine)),
  }),
);

/** A row in normal form. */
export const normalRow = once((row: Row) => written(row, 'row', { cells: Object.freeze(row.cells.map(normalCell)) }));
/** A column in normal form. */
export const normalColumn = once((column: Column) => written(column, 'column'));

/** The normal form of a part: a frozen object with its members in order. */
export const normalPart = once((part: Part) =>
  normalLine(part, 'part', {
    ...(part.kind === 'image' && part.width === 100 ? { width: undefined } : {}),
    ...(part.columns ? { columns: Object.freeze(part.columns.map(normalColumn)) } : {}),
    ...(part.rows ? { rows: Object.freeze(part.rows.map(normalRow)) } : {}),
  }),
);

/** Whether a part is only a place to write: the paragraph that an editor keeps at the end. */
const isBlank = (p: Part): boolean => p.kind === 'paragraph' && p.runs?.length === 0 && Object.keys(p).length === 3;

const jsons = new WeakMap<object, string>();
const orders = { runs: 'run', columns: 'column', rows: 'row', cells: 'cell', lines: 'line' } as const;
/** A normal object as JSON. A row is written once: after a change of one cell the others needn't be written again. */
function write(value: object, level: keyof typeof members): string {
  if (level !== 'row') return inOrder(value, level);
  let json = jsons.get(value);
  if (json === undefined) jsons.set(value, (json = inOrder(value, level)));
  return json;
}
/** Known members in their order, unknown ones and data sorted inside. */
function inOrder(value: object, level: keyof typeof members): string {
  const known: readonly string[] = members[level];
  return `{${Object.keys(value)
    .filter((name) => known.includes(name))
    .concat(
      Object.keys(value)
        .filter((name) => !known.includes(name))
        .sort(),
    )
    .map((name) => {
      const v = (value as Members)[name];
      const inner = known.includes(name) ? orders[name as keyof typeof orders] : undefined;
      const json = inner ? `[${(v as object[]).map((x) => write(x, inner)).join(',')}]` : sorted(v);
      return `${JSON.stringify(name)}:${json}`;
    })
    .join(',')}}`;
}

/** The JSON of a part in normal form. Two parts are equal when it is. */
export function partJson(part: Part): string {
  let json = jsons.get(part);
  if (json === undefined) {
    const p = normalPart(part);
    json = write(p, 'part');
    if (p === part) jsons.set(part, json);
  }
  return json;
}

/**
 * The normal form of a text: its parts, runs and members as every writer of Tarol writes them. Empty paragraphs at the end
 * go: they are an editor's own. A text of another version is kept as it is.
 */
export function normal(text: FormattedText): FormattedText {
  if (text.v !== 1) return text;
  const parts = text.parts.map(normalPart);
  for (let last = parts.at(-1); last && isBlank(last); last = parts.at(-1)) parts.pop();
  return written(text, 'text', { parts: Object.freeze(parts) });
}

/** The one JSON of a text. Two texts are equal when it is, and its bytes are what the limits count. */
export function toJson(text: FormattedText): string {
  const beside = text as unknown as Members;
  const names = Object.keys(beside).sort();
  const rest = (known: readonly string[]): string =>
    names
      .filter((name) => !known.includes(name))
      .map((name) => `,${JSON.stringify(name)}:${sorted(beside[name])}`)
      .join('');
  if (text.v !== 1) return `{"v":${JSON.stringify(text.v)}${rest(['v'])}}`;
  return `{"v":1,"parts":[${normal(text).parts.map(partJson).join(',')}]${rest(members.text)}}`;
}

/** The mark of a text: a save sends the one of the text it started from, so that nobody overwrites another's change. */
export async function mark(text: FormattedText): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(toJson(text)));
  return [...new Uint8Array(hash, 0, 8)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
