import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());

describe('for a screen reader', () => {
  it('a text with everything in it has no violation of the rules', async () => {
    const line = (id: string, kind: string, text: string, more = {}): object => ({
      id,
      kind,
      runs: [{ text }],
      ...more,
    });
    shown = show(
      {
        v: 1,
        parts: [
          line('a', 'heading', 'Receiving', { level: 1 }),
          line('b', 'number', 'Check the seal', { level: 1, start: 3 }),
          line('c', 'bullet', 'colour', { level: 2 }),
          line('d', 'demo.check', 'signed', { level: 1, alt: '[ ]' }),
          { id: 'e', kind: 'image', image: 'pic1', alt: 'The dock' },
          {
            id: 'f',
            kind: 'table',
            head: true,
            columns: [{ id: 'c1' }],
            rows: [
              { id: 'r1', cells: [{ lines: [{ kind: 'paragraph', runs: [{ text: 'Dock' }] }] }] },
              { id: 'r2', cells: [{ lines: [{ kind: 'paragraph', runs: [{ text: '3' }] }] }] },
            ],
          },
          { id: 'g', kind: 'paragraph', runs: [{ text: 'Ask the ' }, { target: 'role', id: 'r1' }] },
          { id: 'h', kind: 'paragraph', runs: [{ text: 'site', link: 'https://a.example' }] },
        ],
      } as Parameters<typeof show>[0],
      { lang: 'en' },
    );
    const { violations } = await axe.run(shown.root, { rules: { region: { enabled: false } } });
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);
  });

  it('the text is a field of many lines with the name of the field', () => {
    shown = show({ v: 1, parts: [] }, { label: 'What to do', lang: 'de' });
    const names = ['role', 'aria-multiline', 'aria-label', 'lang', 'translate', 'spellcheck'];
    expect(names.map((name) => shown?.root.getAttribute(name))).toEqual([
      'textbox',
      'true',
      'What to do',
      'de',
      'no',
      'true',
    ]);
  });
});
