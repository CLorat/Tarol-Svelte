import { describe, expect, it } from 'vitest';
import type { Column } from '../src/lib/column.js';
import {
  completions,
  formatQuery,
  listRows,
  parseQuery,
  terms,
  type QueryFilter,
  type RowFilter,
} from '../src/lib/index.js';

const filters: QueryFilter[] = [
  {
    key: 'kind',
    label: 'Kind',
    multiple: true,
    choices: [
      { value: 'Database', label: 'Database' },
      { value: 'FileShare', label: 'File share' },
    ],
  },
  {
    key: 'c',
    label: 'Confidentiality',
    choices: [
      { value: 'High', label: 'High' },
      { value: 'VeryHigh', label: 'Very high' },
    ],
  },
];

describe('the query bar`s language', () => {
  it('splits terms at white space and keeps quoted text together', () => {
    expect(terms('kind:"file share" "nightly import" erp')).toEqual(['kind:"file share"', '"nightly import"', 'erp']);
  });

  it('reads filters by key or label, values by value or text, case and punctuation ignored; the rest is the search', () => {
    const p = parseQuery('Kind:database,file-share confidentiality:VERY_HIGH "nightly: import" erp', filters);
    expect(p.chosen).toEqual({ kind: ['Database', 'FileShare'], c: 'VeryHigh' });
    expect(p.search).toBe('nightly: import erp');
    expect(p.problems).toEqual([]);
  });

  it('names an unknown filter, an unknown value and several values for a filter that takes one', () => {
    const p = parseQuery('owner:me kind:printer c:high,very-high', filters);
    expect(p.problems).toEqual([
      { term: 'owner:me', kind: 'filter' },
      { term: 'kind:printer', kind: 'value' },
      { term: 'c:high,very-high', kind: 'one' },
    ]);
    expect(p.chosen).toEqual({ kind: null, c: 'High' });
  });

  it('writes the state back so that it reads the same', () => {
    const chosen = { kind: ['FileShare', 'Database'], c: 'VeryHigh' };
    const q = formatQuery(filters, chosen, 'a: b');
    expect(q).toBe('kind:file-share,database c:very-high "a: b"');
    expect(parseQuery(q, filters)).toEqual({ chosen, search: 'a: b', problems: [] });
    expect(formatQuery(filters, { kind: null }, '')).toBe('');
  });

  it('completes names, then the values not yet taken', () => {
    expect(completions('k', 1, filters).items).toEqual([{ insert: 'kind:', label: 'Kind' }]);
    expect(completions('con', 3, filters).items).toEqual([{ insert: 'c:', label: 'Confidentiality' }]);
    const after = completions('erp kind:database,f', 19, filters);
    expect(after).toEqual({ from: 4, to: 19, items: [{ insert: 'kind:database,file-share', label: 'File share' }] });
    expect(completions('kind:database,', 14, filters).items.map((i) => i.label)).toEqual(['File share']);
    expect(completions('"quoted', 7, filters).items).toEqual([]);
  });
});

describe('listRows, ListScreen`s rule', () => {
  interface Row {
    name: string;
    tags: string[];
  }
  const rows: Row[] = [
    { name: 'a', tags: ['x'] },
    { name: 'b', tags: ['y'] },
    { name: 'c', tags: ['x', 'z'] },
  ];
  const columns: Column<Row>[] = [{ key: 'name', header: 'Name', text: (r) => r.name }];
  const tag: RowFilter<Row> = { key: 'tag', values: (r) => r.tags };
  const first: RowFilter<Row> = { key: 'first', values: (r) => [r.tags[0] ?? ''] };

  it('keeps a row with any chosen value of a filter and every filter`s, then the search', () => {
    const kept = (state: Parameters<typeof listRows<Row>>[3]) =>
      listRows(rows, columns, [tag, first], state).map((r) => r.name);
    expect(kept({})).toEqual(['a', 'b', 'c']);
    expect(kept({ chosen: { tag: ['y', 'z'] } })).toEqual(['b', 'c']);
    expect(kept({ chosen: { tag: ['y', 'z'], first: 'x' } })).toEqual(['c']);
    expect(kept({ chosen: { tag: 'x' }, search: 'A' })).toEqual(['a']);
    expect(kept({ chosen: { tag: [] } })).toEqual(['a', 'b', 'c']);
  });

  it('keeps the tab`s rows and ignores a choice of the filter the tab fixes', () => {
    const tabs = [{ key: 'x', label: 'X', query: { tag: 'x' } }];
    expect(listRows(rows, columns, [tag], { tab: 'x', chosen: { tag: 'y' } }, tabs).map((r) => r.name)).toEqual([
      'a',
      'c',
    ]);
  });
});
