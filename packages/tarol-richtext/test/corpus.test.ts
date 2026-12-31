import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { check, type Kinds, type TextError, type TextRules } from '../src/lib/form/check.js';
import {
  filled,
  lengthOf,
  mark,
  markdown,
  numbers,
  outline,
  plain,
  read,
  search,
  toJson,
  type FormattedText,
  type Names,
  type OutlineNode,
} from '../src/lib/index.js';
import { demo } from './demo.js';

// The samples that Tarol-Net runs too (contract 8): the page and the server must say the same.
const corpus = (file: string): unknown => JSON.parse(readFileSync(new URL(`corpus/${file}`, import.meta.url), 'utf8'));

interface FormCase {
  name: string;
  in: string;
  out?: string;
  mark?: string;
  refused?: boolean;
  who?: string;
}
describe('the normal form', () => {
  // a page can't see that a name stands twice: JSON.parse takes the last one
  for (const c of (corpus('form.json') as { form: FormCase[] }).form.filter((x) => x.who !== 'server'))
    it(c.name, async () => {
      if (c.refused) {
        expect(() => read(c.in)).toThrow();
        return;
      }
      const text = read(c.in);
      expect(toJson(text)).toBe(c.out);
      if (c.mark) expect(await mark(text)).toBe(c.mark);
      expect(toJson(read(toJson(text))), 'read again').toBe(c.out);
      expect(toJson(JSON.parse(c.in) as FormattedText), 'as somebody else wrote it').toBe(
        c.out?.includes('"id":""') ? toJson(JSON.parse(c.in) as FormattedText) : c.out,
      );
    });
});

interface CheckCase {
  name: string;
  rules: TextRules;
  text: FormattedText;
  stored?: FormattedText;
  known?: string[];
  kinds?: 'none';
  errors: TextError[];
  page?: TextError[];
  count?: number;
}
const inOrder = (errors: TextError[]): string[] => errors.map((e) => `${e.path} ${e.code} ${e.detail ?? ''}`).sort();
describe('the check', () => {
  for (const file of ['check.json', 'large/check-limits.json', 'large/check-size.json'])
    for (const c of (corpus(file) as { check: CheckCase[] }).check) {
      const kinds: Kinds = c.kinds === 'none' ? {} : demo;
      const text = read(JSON.stringify(c.text));
      const stored = c.stored && read(JSON.stringify(c.stored));
      const same = (found: TextError[], expected: TextError[]): void => {
        if (c.count === undefined) expect(inOrder(found)).toEqual(inOrder(expected));
        else expect(found).toHaveLength(c.count);
      };
      it(`${c.name} (server)`, () => {
        same(check(c.rules, text, { stored, kinds, known: new Set(c.known) }), c.errors);
      });
      it(`${c.name} (page)`, () => {
        same(check(c.rules, text, { stored, kinds }), c.page ?? c.errors);
      });
    }
});

interface WordsCase {
  name: string;
  text: FormattedText;
  names: Names;
  plain: string;
  search: string;
  markdown: string;
  numbers: number[];
  filled: boolean;
  length: number;
}
describe('the words', () => {
  for (const c of (corpus('words.json') as { words: WordsCase[] }).words)
    it(c.name, () => {
      const text = read(JSON.stringify(c.text));
      expect(plain(text, c.names)).toBe(c.plain);
      expect(search(text)).toBe(c.search);
      expect(markdown(text, c.names)).toBe(c.markdown);
      expect(numbers(text.parts)).toEqual(c.numbers);
      expect(filled(text)).toBe(c.filled);
      expect(lengthOf(text)).toBe(c.length);
      // each part stands in the outline once, in its order, also in a text that nobody checked
      const places = (nodes: readonly OutlineNode[]): number[] =>
        nodes.flatMap((n) =>
          typeof n === 'number' ? [n] : n.items.flatMap((x) => [...(x.at < 0 ? [] : [x.at]), ...places(x.under)]),
        );
      expect(places(outline(text.parts))).toEqual(text.parts.map((_, i) => i));
    });
});

it('Markdown: a link ends where it ends, whatever stands beside it', () => {
  const link = 'https://example.org';
  const runs = [{ text: 'a ' }, { text: 'b', link }, { text: 'c' }, { text: 'd', link, bold: true as const }];
  expect(markdown({ v: 1, parts: [{ id: 'aaaaaa', kind: 'paragraph', runs }] })).toBe(
    'a [b](<https://example.org>)c[**d**](<https://example.org>)',
  );
});
