import { normal, normalPart } from './normal.js';
import type { FormattedText, Part } from './types.js';

type Members = Record<string, unknown>;

const deepest = 24;

const isObject = (x: unknown): x is Members => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText = (x: unknown): boolean => typeof x === 'string';
const isYes = (x: unknown): boolean => typeof x === 'boolean';
const isList = (x: unknown): boolean => Array.isArray(x) && x.every(isObject);

function refuse(what: string): never {
  throw new TypeError(`No formatted text: ${what}`);
}

function depth(value: unknown, at: number): void {
  if (typeof value !== 'object' || value === null) return;
  if (at > deepest) refuse('nested too deep');
  for (const inner of Object.values(value)) depth(inner, at + 1);
}

function member(of: Members, name: string, fits: (x: unknown) => boolean, needed = false): void {
  const value = of[name];
  if (value === undefined || value === null ? needed : !fits(value)) refuse(name);
}

function line(of: Members, needsRuns: boolean): void {
  member(of, 'kind', isText, true);
  member(of, 'level', Number.isInteger);
  member(of, 'start', Number.isInteger);
  member(of, 'style', isText);
  member(of, 'runs', isList, needsRuns);
  for (const run of (of['runs'] as Members[] | undefined) ?? []) {
    for (const name of ['text', 'target', 'id', 'inline', 'alt', 'style', 'link']) member(run, name, isText);
    member(run, 'bold', isYes);
    member(run, 'italic', isYes);
    member(run, 'data', isObject);
  }
}

function part(of: Members): Part {
  const out: Members = { ...of, id: of['id'] ?? '' };
  line(out, false);
  member(out, 'id', isText);
  member(out, 'image', isText);
  member(out, 'alt', isText);
  member(out, 'width', Number.isInteger);
  member(out, 'head', isYes);
  member(out, 'data', isObject);
  member(out, 'columns', isList);
  member(out, 'rows', isList);
  const withId = (x: Members): Members => {
    member(x, 'id', isText);
    return { ...x, id: x['id'] ?? '' };
  };
  if (out['columns']) out['columns'] = (out['columns'] as Members[]).map(withId);
  if (out['rows'])
    out['rows'] = (out['rows'] as Members[]).map((row) => {
      member(row, 'cells', isList, true);
      for (const cell of row['cells'] as Members[]) {
        member(cell, 'lines', isList, true);
        for (const l of cell['lines'] as Members[]) line(l, true);
      }
      return withId(row);
    });
  return normalPart(out as unknown as Part);
}

/** The parts of JSON that is no text of its own, a clipboard's: read as strictly, in normal form. */
export function readParts(value: unknown): readonly Part[] {
  depth(value, 2);
  if (!isList(value)) refuse('parts');
  return (value as Members[]).map(part);
}

/**
 * Reads a stored text and gives its normal form. What this version doesn't know is kept, and a text of another version
 * is kept whole. Throws a `TypeError` for JSON of another shape, a `SyntaxError` for no JSON.
 */
export function read(json: string): FormattedText {
  const value: unknown = JSON.parse(json);
  depth(value, 1);
  if (!isObject(value) || !Number.isInteger(value['v'])) refuse('v');
  if (value['v'] !== 1) return value as unknown as FormattedText;
  return normal({ ...(value as unknown as FormattedText), parts: readParts(value['parts']) });
}
