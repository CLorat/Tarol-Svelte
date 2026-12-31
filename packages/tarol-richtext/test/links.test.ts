import { describe, expect, test } from 'vitest';
import { pasteText } from '../src/lib/clipboard/slice.js';
import type { TextRules } from '../src/lib/form/check.js';
import type { Part, Run } from '../src/lib/form/types.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { caret, type TextSelection } from '../src/lib/model/point.js';
import { addressIn } from '../src/lib/model/rules.js';
import { Session } from '../src/lib/model/session.js';
import { grid, inCell } from './grid.js';

const rules: TextRules = { lists: true, tables: true, bold: true, webLinks: true };
const p = (id: string, runs: readonly Run[] = []): Part => ({ id, kind: 'paragraph', runs });
const begin = (parts: readonly Part[], selection: TextSelection, r: TextRules = rules): Session => {
  const s = new Session({ text: { v: 1, parts }, rules: r, now: () => 0 });
  s.select(selection);
  return s;
};
const type = (s: Session, text: string): void => {
  for (const c of text) {
    const [name, arg] = c === '\n' ? ['enter'] : ['insertText', { text: c }];
    s.run(name, arg);
    s.afterTyped(c);
  }
};
const said = (runs: readonly Run[] = []): string =>
  runs.map((r) => (r.link ? `<${r.text ?? ''}|${r.link}>` : (r.text ?? '@'))).join('');
const text = (s: Session): string => s.state.parts.map((x) => said(x.runs)).join('/');
const typed = (words: string, r?: TextRules): string => {
  const s = begin([p('aaaaaa')], caret({ part: 'aaaaaa', at: 0 }), r);
  type(s, words);
  return text(s);
};

describe('an address that somebody types', () => {
  test('becomes a link at the blank, at Enter, and at a sign that closes', () => {
    expect(typed('see https://a.example/b ')).toBe('see <https://a.example/b|https://a.example/b> ');
    expect(typed('http://a.example\nx')).toBe('<http://a.example|http://a.example>/x');
    expect(typed('(https://a.example)')).toBe('(<https://a.example|https://a.example>)');
    expect(typed('"https://a.example"')).toBe('"<https://a.example|https://a.example>"');
    expect(typed('www.a.example ')).toBe('<www.a.example|https://www.a.example> ');
  });
  test('not before that: it may go on', () => {
    for (const words of ['https://a.example', 'https://a.example/x.', 'https://a.example/(x', 'https://a.example/x)y'])
      expect(typed(words)).not.toMatch(/https:\/\/a\.example\/x\)y\|/);
    expect(typed('https://a.example')).toBe('https://a.example');
    expect(typed('https://a.example.')).toBe('https://a.example.');
  });
  test('the signs of the sentence stay outside', () => {
    for (const signs of ['.', ',', ';', ':', '!', '?', ')', '...', '!?', ').'])
      expect(typed(`https://a.example/b${signs} `), signs).toBe(`<https://a.example/b|https://a.example/b>${signs} `);
  });
  test('a bracket that it opened itself belongs to it', () => {
    const address = 'https://a.example/a_(b)';
    expect(typed(`${address} `)).toBe(`<${address}|${address}> `);
    expect(typed(`(${address}) `)).toBe(`(<${address}|${address}>) `);
  });
  test('www. needs a dot and two letters behind it', () => {
    for (const no of [
      'www.a ',
      'www.a.b ',
      'www. ',
      'www.a.12 ',
      'xwww.a.example ',
      'a.example ',
      'https:// ',
      'ftp://a.example ',
    ])
      expect(typed(no), no).toBe(no);
    expect(addressIn('www.a.example/x')?.address).toBe('https://www.a.example/x');
  });
  test('nothing where links are not allowed', () => {
    expect(typed('https://a.example ', { bold: true })).toBe('https://a.example ');
  });
  test('undo gives back what was typed, and typing goes on without the link', () => {
    const s = begin([p('aaaaaa')], caret({ part: 'aaaaaa', at: 0 }));
    type(s, 'https://a.example ');
    s.run('undo');
    expect(text(s)).toBe('https://a.example ');
    type(s, 'x ');
    expect(text(s)).toBe('https://a.example x ');
    const next = begin([p('aaaaaa')], caret({ part: 'aaaaaa', at: 0 }));
    type(next, 'https://a.example x');
    expect(text(next)).toBe('<https://a.example|https://a.example> x');
  });
  test('its look stays; what is a link already stays the link that it is', () => {
    const s = begin(
      [p('aaaaaa', [{ text: 'https://a.', bold: true }, { text: 'example' }])],
      caret({ part: 'aaaaaa', at: 17 }),
    );
    type(s, ' ');
    expect(s.state.parts[0]?.runs).toEqual([
      { text: 'https://a.', bold: true, link: 'https://a.example' },
      { text: 'example', link: 'https://a.example' },
      { text: ' ' },
    ]);
    const linked = [{ text: 'https://a.example', link: 'https://b.example' }];
    const other = begin([p('aaaaaa', linked)], caret({ part: 'aaaaaa', at: 17 }));
    type(other, ' ');
    expect(other.state.parts[0]?.runs?.[0]).toEqual(linked[0]);
  });
  test('in a cell, at a line break there too', () => {
    const s = begin([grid('a ¦ ')], caret(inCell(0, 1)));
    type(s, 'https://a.example\nwww.b.example ');
    const lines = s.state.parts[0]?.rows?.[0]?.cells[1]?.lines ?? [];
    expect(lines.map((l) => said(l.runs))).toEqual([
      '<https://a.example|https://a.example>',
      '<www.b.example|https://www.b.example> ',
    ]);
  });
});

describe('an address that somebody pastes', () => {
  const one = (
    selection: TextSelection,
    pasted: string,
    parts = [p('aaaaaa', [{ text: 'see here now' }]), p('bbbbbb', [{ text: 'x' }])],
  ): string => {
    const s = begin(parts, selection);
    s.commit(pasteText(s.state, pasted, nothingLost())!);
    return text(s);
  };
  const words: TextSelection = { kind: 'text', anchor: { part: 'aaaaaa', at: 4 }, head: { part: 'aaaaaa', at: 8 } };
  test('over words of one line: they are linked', () => {
    expect(one(words, ' https://a.example/x?y=1 \n')).toBe('see <here|https://a.example/x?y=1> now/x');
    expect(one(words, 'www.a.example')).toBe('see <here|https://www.a.example> now/x');
  });
  test('at a caret: it is written, as a link', () => {
    expect(one(caret({ part: 'aaaaaa', at: 0 }), 'https://a.example')).toBe(
      '<https://a.example|https://a.example>see here now/x',
    );
  });
  test('over two paragraphs it takes their place; with other words it is a paste like any other', () => {
    expect(one({ ...words, head: { part: 'bbbbbb', at: 1 } }, 'https://a.example')).toBe(
      'see <https://a.example|https://a.example>',
    );
    expect(one(words, 'to https://a.example')).toBe('see to https://a.example now/x');
    expect(one(words, 'mailto:x@a.example')).toBe('see <here|mailto:x@a.example> now/x');
  });
});

describe('the link command', () => {
  const link = (s: Session, arg: unknown): string => (s.run('link', arg), text(s));
  test('takes the words with the address', () => {
    const s = begin([p('aaaaaa', [{ text: 'see ' }])], caret({ part: 'aaaaaa', at: 4 }));
    expect(link(s, { address: 'https://a.example', words: 'the page' })).toBe('see <the page|https://a.example>');
    expect(s.state.selection).toMatchObject({ head: { at: 12 } });
  });
  test('in a link: its words are replaced, and their look stays', () => {
    const s = begin(
      [p('aaaaaa', [{ text: 'a ' }, { text: 'old', link: 'https://a.example', bold: true }, { text: ' b' }])],
      caret({ part: 'aaaaaa', at: 3 }),
    );
    expect(link(s, { address: 'https://b.example', words: 'new words' })).toBe('a <new words|https://b.example> b');
    expect(s.state.parts[0]?.runs?.[1]?.bold).toBe(true);
    expect(link(s, { address: 'https://c.example' })).toBe('a <new words|https://c.example> b');
    expect(link(s, null)).toBe('a new words b');
  });
  test('refuses an address that is none', () => {
    const s = begin([p('aaaaaa')], caret({ part: 'aaaaaa', at: 0 }));
    for (const no of ['data:x', '', { address: 'x', words: 'y' }, { words: 'y' }, 3])
      expect(s.can('link', no)).toBe(false);
  });
});
