// The query bar's language (suggestion 29): `kind:database,file-share c:very-high "nightly import" erp`.
// A term `key:value,value` sets a filter (its key, or its label without spaces; a value by its text or value, case and
// everything but letters and digits ignored); the other words are the search. Written back in the filters' order, each
// value as its text in lower case with dashes. Pure: ListQuery reads and writes it, an app may too (a saved view).
import type { ChosenValue } from './list-rows.js';

/** A filter as the query bar reads it: its key, label, whether it takes several values, and its choices. */
export interface QueryFilter {
  /** The filter's key in `chosen`; a term names it by its key or its label. */
  readonly key: string;
  /** The filter's label, e.g. `Kind` (the chip's). */
  readonly label: string;
  /** Several values (`kind:a,b`), chosen as an array; otherwise one value. */
  readonly multiple?: boolean | undefined;
  /** The values a term may name, by `value` or by `label`. */
  readonly choices: readonly { readonly value: string; readonly label: string }[];
}

/** A term the bar could not read: an unknown filter or value, or several values for a filter that takes one. */
export interface QueryProblem {
  /** The term as typed, e.g. `kind:printer`. */
  readonly term: string;
  /** `filter`: no such filter; `value`: no such value; `one`: several values for a filter that takes one. */
  readonly kind: 'filter' | 'value' | 'one';
}

/** A query as `parseQuery` reads it. */
export interface ParsedQuery {
  /** Every filter's choice: `null` when the query names none. */
  readonly chosen: Record<string, ChosenValue>;
  /** The words that are no `name:value`, joined by a space. */
  readonly search: string;
  /** The terms it could not read; they change nothing. */
  readonly problems: readonly QueryProblem[];
}

/** Letters and digits in lower case: `Very high`, `VeryHigh` and `very-high` are the same. */
export const fold = (s: string): string => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** A value's text as the bar writes it: `File share` → `file-share`. */
const slug = (s: string): string =>
  s
    .toLocaleLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

/** The terms of a query: white space separates them, double quotes keep it ("nightly import", kind:"file share"). */
export function terms(text: string): string[] {
  return [...text.matchAll(/(?:[^\s"]+|"[^"]*"?)+/g)].map((m) => m[0]);
}
const unquote = (s: string): string => s.replace(/"/g, '');

/** The filter a term's key names (its key or its label), if any. */
export function filterOf(filters: readonly QueryFilter[], key: string): QueryFilter | undefined {
  const k = fold(key);
  return filters.find((f) => fold(f.key) === k) ?? filters.find((f) => fold(f.label) === k);
}

/** A filter's choice a value names (its value or its text). */
export function choiceOf(f: QueryFilter, value: string): string | undefined {
  const v = fold(value);
  return (f.choices.find((c) => c.value === value) ?? f.choices.find((c) => fold(c.label) === v || fold(c.value) === v))
    ?.value;
}

/** Reads a query: the filters it sets, the search (the other words) and what it could not read. */
export function parseQuery(text: string, filters: readonly QueryFilter[]): ParsedQuery {
  const chosen: Record<string, ChosenValue> = Object.fromEntries(filters.map((f) => [f.key, null]));
  const words: string[] = [];
  const problems: QueryProblem[] = [];
  for (const term of terms(text)) {
    const at = term.indexOf(':');
    if (at <= 0 || term.startsWith('"')) {
      words.push(unquote(term));
      continue;
    }
    const f = filterOf(filters, term.slice(0, at));
    if (!f) {
      problems.push({ term, kind: 'filter' });
      continue;
    }
    const values: string[] = [];
    for (const v of unquote(term.slice(at + 1))
      .split(',')
      .filter((x) => x.trim() !== '')) {
      const c = choiceOf(f, v);
      if (c === undefined) problems.push({ term: `${term.slice(0, at)}:${v}`, kind: 'value' });
      else if (!values.includes(c)) values.push(c);
    }
    if (values.length === 0) continue;
    if (f.multiple === true) {
      const had = chosen[f.key];
      chosen[f.key] = [...(Array.isArray(had) ? (had as string[]) : []), ...values];
    } else {
      if (values.length > 1) problems.push({ term, kind: 'one' });
      chosen[f.key] = values[0] ?? null;
    }
  }
  return { chosen, search: words.join(' '), problems };
}

/** Writes the query of a list's state: the filters in their order, then the search. */
export function formatQuery(
  filters: readonly QueryFilter[],
  chosen: Readonly<Record<string, ChosenValue | undefined>>,
  search: string | null | undefined,
): string {
  const parts = filters.flatMap((f) => {
    const v = chosen[f.key];
    const values = v == null ? [] : typeof v === 'string' ? [v] : v;
    if (values.length === 0) return [];
    const texts = values.map((x) => slug(f.choices.find((c) => c.value === x)?.label ?? x) || x);
    return [`${slug(f.key) || f.key}:${texts.join(',')}`];
  });
  const s = (search ?? '').trim();
  if (s !== '') parts.push(s.includes(':') ? `"${s.replace(/"/g, '')}"` : s);
  return parts.join(' ');
}

/** What the term at the caret may become: a filter's `key:`, or a filter's values after `key:` (and a comma). */
export function completions(
  text: string,
  caret: number,
  filters: readonly QueryFilter[],
): { from: number; to: number; items: { insert: string; label: string }[] } {
  const before = text.slice(0, caret);
  const from = before.search(/\S*$/);
  const word = before.slice(from);
  const to = caret + (/^\S*/.exec(text.slice(caret))?.[0].length ?? 0);
  const at = word.indexOf(':');
  if (at < 0) {
    const w = fold(word);
    if (word.startsWith('"')) return { from, to, items: [] };
    const items = filters
      .filter((f) => w === '' || fold(f.key).startsWith(w) || fold(f.label).startsWith(w))
      .map((f) => ({ insert: `${slug(f.key) || f.key}:`, label: f.label }));
    return { from, to, items };
  }
  const f = filterOf(filters, word.slice(0, at));
  if (!f) return { from, to, items: [] };
  const head = word.slice(0, word.lastIndexOf(',') + 1 || at + 1);
  const typed = fold(word.slice(head.length));
  const taken = new Set(
    word
      .slice(at + 1, head.length)
      .split(',')
      .map((v) => choiceOf(f, v)),
  );
  const items = f.choices
    .filter((c) => !taken.has(c.value) && (typed === '' || fold(c.label).startsWith(typed)))
    .map((c) => ({ insert: `${head}${slug(c.label) || c.value}`, label: c.label }));
  return { from, to, items };
}
