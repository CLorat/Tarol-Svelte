import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { demo } from '../../lab/demo.js';
import type { FormattedText } from '../../src/lib/editor.js';
import type { TextComparison } from '../../src/lib/form/comparison.js';
import { FormattedTextComparison } from '../../src/lib/svelte/index.js';
import compare from '../corpus/compare.json' with { type: 'json' };
import rough from '../corpus/large/compare-rough.json' with { type: 'json' };
import { names } from '../play.js';
import { p, show } from './field.js';

interface Case {
  name: string;
  before: FormattedText;
  after: FormattedText;
  result: TextComparison;
}
const cases = compare.compare as unknown as Case[];
const root = () => document.querySelector<HTMLElement>('.t-compare')!;
const rows = () => [...root().querySelectorAll('.t-row')];
const words = (e: Element | null | undefined) => e?.textContent.trim().replace(/\s+/g, ' ');
const same = (id: string) => ({ op: 'same' as const, after: p(id, id) });

it('has the width there is, also where its parent goes by what is within', async () => {
  const comparison: TextComparison = { changed: 1, rough: false, parts: [{ op: 'added', after: p('a', 'a') }] };
  show(FormattedTextComparison, { comparison, names });
  document.querySelector<HTMLElement>('.t-root')!.style.cssText =
    'display: flex; flex-direction: column; align-items: flex-start; inline-size: 800px';
  await expect.element(page.getByText('New')).toBeVisible();
  expect(root().offsetWidth).toBe(800);
});

describe('every comparison of the server’s corpus', () => {
  it.each(cases.map((c) => [c.name, c] as const))('%s', (_, { result }) => {
    show(FormattedTextComparison, { comparison: result, names, kinds: [demo], onlyChanges: false });
    expect(rows()).toHaveLength(result.parts.length);
    const changed = result.parts.filter((c) => c.op !== 'same' || c.moved).length;
    expect(root().querySelectorAll('[data-change]')).toHaveLength(changed);
    for (const [i, c] of result.parts.entries()) {
      const row = rows()[i];
      // what became of it is said in words, not only by a colour or a line
      const edge = words(row?.querySelector('.t-edge')) ?? '';
      if (c.op === 'added') expect(edge).toContain('New');
      if (c.op === 'removed') expect(edge).toContain('Removed');
      if (c.op === 'changed') expect(edge).toMatch(/Changed|Format/);
      if (c.moved) expect(edge).toContain('Moved');
      for (const op of ['added', 'removed'] as const) {
        const expected = (c.words ?? []).filter((w) => w.op === op && w.run.text).map((w) => w.run.text?.trim());
        const found = words(row) ?? '';
        for (const word of expected) if (word) expect(found, c.op).toContain(word.replace(/\s+/g, ' '));
      }
    }
    const text = words(root()) ?? '';
    expect(text).not.toMatch(/undefined|\[object|\{\w+\}|richtext\./);
  });

  it('one too large to be compared word by word says so', () => {
    const [first] = rough.compare as unknown as Case[];
    show(FormattedTextComparison, { comparison: first!.result, names });
    expect(words(root())).toContain('The versions differ too much to be compared word by word');
  });
});

describe('the comparison', () => {
  it('nothing changed is said, and something that nobody can show too', () => {
    const { set } = show(FormattedTextComparison, {
      comparison: { changed: 0, rough: false, parts: [same('a')] } as TextComparison,
    });
    expect(words(root())).toContain('Nothing changed.');
    set({ comparison: { changed: 0, rough: true, parts: [same('a')] } });
    expect(words(root())).toContain('Something changed that can’t be shown here.');
    expect(words(root())).not.toContain('Nothing changed.');
  });

  it('what didn’t change is folded but for the parts beside a change, and opens', async () => {
    const parts = ['a', 'b', 'c', 'd', 'e'].map(same);
    const comparison: TextComparison = {
      changed: 1,
      rough: false,
      parts: [...parts, { op: 'added', after: p('x', 'new') }, same('f'), same('g')],
    };
    show(FormattedTextComparison, { comparison, labels: { before: 'version 3', after: 'the draft' } });
    expect(words(root())).toContain('Compared: version 3 with the draft');
    expect(rows().map((r) => words(r.querySelector('.t-content')))).toEqual(['e', 'new', 'f', 'g']);
    expect(words(root().querySelector('.t-fold span'))).toBe('… 4 parts without a change …');
    await page.getByRole('button', { name: 'Show' }).click();
    expect(rows()).toHaveLength(8);
    await page.getByRole('checkbox', { name: 'Only changes' }).click();
    expect(rows()).toHaveLength(8);
    expect(root().querySelector('.t-fold')).toBeNull();
  });

  it('the arrows lead from change to change and around, with the focus', async () => {
    const comparison: TextComparison = {
      changed: 2,
      rough: false,
      parts: [same('a'), { op: 'added', after: p('x', 'new') }, same('b'), { op: 'removed', before: p('y', 'old') }],
    };
    show(FormattedTextComparison, { comparison });
    const at = () => words(document.activeElement?.querySelector('.t-content'));
    const on = page.getByRole('button', { name: 'Next change' });
    await on.click();
    expect(at()).toBe('new');
    await on.click();
    expect(at()).toBe('old');
    await on.click();
    expect(at()).toBe('new');
    await page.getByRole('button', { name: 'Previous change' }).click();
    expect(at()).toBe('old');
  });

  it('says what became of the kind, the indentation and the description, in German too', () => {
    const comparison: TextComparison = {
      changed: 2,
      rough: false,
      parts: [
        {
          op: 'changed',
          what: ['kind', 'level'],
          before: p('a', 'x', { kind: 'bullet', level: 2 }),
          after: p('a', 'x', { kind: 'heading', level: 1 }),
          words: [{ op: 'same', run: { text: 'x' } }],
        },
        {
          op: 'changed',
          what: ['alt', 'later'],
          before: { id: 'b', kind: 'image', image: 'i' },
          after: { id: 'b', kind: 'image', image: 'i', alt: 'The lever' },
        },
      ],
    };
    show(FormattedTextComparison, { comparison }, { lang: 'de' });
    const said = [...root().querySelectorAll('.t-said')].map(words);
    expect(said[0]).toBe('Absatzart: vorher Aufzählung, jetzt Überschrift 1');
    expect(said).toContain('Beschreibung: vorher keine Angabe, jetzt „The lever“');
    expect(words(root().querySelector('.t-edge'))).toBe('Format');
  });
});
