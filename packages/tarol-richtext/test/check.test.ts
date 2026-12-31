import { describe, expect, test } from 'vitest';
import { check, isAddress, leadsOf } from '../src/lib/form/check.js';
import type { Data, FormattedText, Part, Run } from '../src/lib/form/types.js';

// What the samples of the contract leave open: each line here was found by breaking the check and seeing no test fail.

const paragraph = (runs: Run[], id = 'aaaaaa'): Part => ({ id, kind: 'paragraph', runs });
const codes = (parts: Part[], rules = {}, o = {}): string[] =>
  check(rules, { v: 1, parts }, o).map((e) => `${e.path} ${e.code} ${e.detail ?? ''}`.trim());

describe('an address', () => {
  test('may have no letter that nobody sees', () => {
    expect(isAddress('https://example.org/a')).toBe(true);
    expect(isAddress('https://example.org/a\u200bb')).toBe(false);
    expect(isAddress('https://example.org/a\u202eb')).toBe(false);
  });
});

describe('what a text leads to', () => {
  test('names targets and pictures, and nothing for plain words', () => {
    expect([...leadsOf([paragraph([{ text: 'a' }, { target: 'role', id: 'r1' }])])]).toEqual(['role:r1']);
    expect([...leadsOf([{ id: 'aaaaaa', kind: 'image', image: 'p1' }])]).toEqual(['image:p1']);
  });
});

describe('what a field allows', () => {
  test('a table and an own kind are two things', () => {
    const own: Part = { id: 'aaaaaa', kind: 'acme.x', alt: 'x' };
    const kinds = { blocks: { 'acme.x': { place: 'object' as const } } };
    expect(codes([own], { tables: true }, { kinds })).toEqual(['aaaaaa Text.NotAllowed acme.x']);
    expect(codes([own], { blocks: ['acme.x'] }, { kinds })).toEqual([]);
  });
});

describe('the data of an own kind', () => {
  const data = (d: Data): string[] =>
    codes(
      [{ id: 'aaaaaa', kind: 'acme.x', alt: 'x', data: d }],
      { blocks: ['acme.x'] },
      { kinds: { blocks: { 'acme.x': { place: 'object' } } } },
    );
  test('has only numbers that every side writes alike', () => {
    expect(data({ n: 2 ** 53 - 1 })).toEqual([]);
    expect(data({ n: 0.25 })).toEqual([]);
    expect(data({ n: 0 })).toEqual([]);
    expect(data({ n: 2 ** 53 })).toEqual(['aaaaaa Text.Data number']);
    expect(data({ n: 1e-9 })).toEqual(['aaaaaa Text.Data number']);
  });
});

describe('the list of errors', () => {
  const bold: Run = { text: 'a', bold: true };
  test('says the same thing about a part once', () => {
    expect(codes([paragraph([bold, { text: 'b' }, bold])])).toEqual(['aaaaaa Text.NotAllowed bold']);
    expect(codes([paragraph([bold]), paragraph([bold], 'bbbbbb')])).toHaveLength(2);
  });
});

describe('the columns and rows of a table', () => {
  const table = (columns: string[], rows: string[]): FormattedText => ({
    v: 1,
    parts: [
      {
        id: 'aaaaaa',
        kind: 'table',
        columns: columns.map((id) => ({ id })),
        rows: rows.map((id) => ({ id, cells: columns.map(() => ({ lines: [{ kind: 'paragraph', runs: [] }] })) })),
      },
    ],
  });
  test('have ids of their own', () => {
    const says = (columns: string[], rows: string[]) =>
      check({ tables: true }, table(columns, rows)).map((e) => e.detail);
    expect(says(['cccccc', 'dddddd'], ['rrrrrr'])).toEqual([]);
    expect(says(['cccccc', 'NO'], ['rrrrrr'])).toEqual(['columns']);
    expect(says(['cccccc', 'cccccc'], ['rrrrrr'])).toEqual(['columns']);
    expect(says([], ['rrrrrr'])).toEqual(['columns']);
    expect(says(['cccccc'], ['no'])).toEqual(['rows']);
    expect(says(['cccccc'], ['rrrrrr', 'rrrrrr'])).toEqual(['rows']);
    expect(says(['cccccc'], [])).toEqual(['rows']);
  });
});

test('a run has only what belongs to its sort', () => {
  const wrong: Run[] = [
    { text: 'a', data: { x: 1 } },
    { text: 'a', alt: 'x' },
    { text: 'a', id: 'r1' },
    { target: 'role', id: 'r1', data: { x: 1 } },
    { target: 'role', id: 'r1', link: 'https://example.org' },
  ];
  for (const run of wrong)
    expect(codes([paragraph([run])], { targets: ['role'], webLinks: true })).toContain('aaaaaa Text.Shape run');
});
