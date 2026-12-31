import { describe, expect, test } from 'vitest';
import { pasteSlice } from '../src/lib/clipboard/slice.js';
import type { TextRules } from '../src/lib/form/check.js';
import { numbers, without } from '../src/lib/form/lists.js';
import type { Part } from '../src/lib/form/types.js';
import { nothingLost, type Lost } from '../src/lib/model/allowed.js';
import { changeOf } from '../src/lib/model/change.js';
import { finish } from '../src/lib/model/normalise.js';
import { caret, type TextSelection } from '../src/lib/model/point.js';
import { Session } from '../src/lib/model/session.js';
import { demo } from './demo.js';
import { names } from './play.js';

const line = (id: string, words: string, more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: words ? [{ text: words }] : [],
  ...more,
});

/** Pastes parts into an empty text of a field, and says what they became and what was left out. */
function pasted(parts: readonly Part[], rules: TextRules = {}): { parts: unknown; lost: Partial<Lost> } {
  const s = new Session({ text: { v: 1, parts: [line('aaaaaa', '')] }, rules, kinds: demo, names });
  const lost = nothingLost();
  const change = pasteSlice(s.state, { parts, open: [false, false] }, false, lost);
  s.commit(change!, lost);
  return {
    parts: s.state.parts.map((p) => without(p, 'id')),
    lost: Object.fromEntries(Object.entries(lost).filter(([, n]) => n > 0)),
  };
}

describe('a paste into a field that has none of it: the words stay, and what went is counted', () => {
  const cases: [name: string, part: Part, runs: Part['runs'], lost: Partial<Lost>][] = [
    ['a heading', line('bbbbbb', 'Title', { kind: 'heading', level: 1 }), [{ text: 'Title' }], { headings: 1 }],
    ['a style of a paragraph', line('bbbbbb', 'x', { style: 'note' }), [{ text: 'x' }], { styles: 1 }],
    [
      'a style of letters',
      { ...line('bbbbbb', ''), runs: [{ text: 'x', style: 'term' }] },
      [{ text: 'x' }],
      { styles: 1 },
    ],
    [
      'an address',
      { ...line('bbbbbb', ''), runs: [{ text: 'x', link: 'https://example.org' }] },
      [{ text: 'x' }],
      { links: 1 },
    ],
    [
      'a target',
      { ...line('bbbbbb', ''), runs: [{ text: 'the ' }, { target: 'role', id: 'r1' }] },
      [{ text: 'the Driver' }],
      { links: 1 },
    ],
    [
      'an own sign',
      { ...line('bbbbbb', ''), runs: [{ inline: 'demo.formula', data: { source: 'a' }, alt: 'a' }] },
      [{ text: 'a' }],
      { newer: 1 },
    ],
    ['an own line', line('bbbbbb', 'x', { kind: 'demo.check', level: 1, alt: '[ ]' }), [{ text: 'x' }], { newer: 1 }],
    ['nothing but words', line('bbbbbb', 'x'), [{ text: 'x' }], {}],
  ];
  for (const [name, part, runs, lost] of cases)
    test(name, () => {
      expect(pasted([part, line('cccccc', 'end')])).toEqual({
        parts: [
          { kind: 'paragraph', runs },
          { kind: 'paragraph', runs: [{ text: 'end' }] },
        ],
        lost,
      });
    });
  test('a picture and an own object go', () => {
    expect(
      pasted([line('bbbbbb', 'x'), { id: 'cccccc', kind: 'image', image: 'p1' }, line('dddddd', 'y')]).lost,
    ).toEqual({ pictures: 1 });
    expect(
      pasted([line('bbbbbb', 'x'), { id: 'cccccc', kind: 'demo.assets', alt: 'All', data: { type: 'a' } }]).lost,
    ).toEqual({ newer: 1 });
  });
  test('a table becomes a line for each row', () => {
    const cell = (...lines: Part[]) => ({ lines: lines.map((l) => without(l, 'id')) });
    const table: Part = {
      id: 'bbbbbb',
      kind: 'table',
      columns: [{ id: 'xxxxxx' }, { id: 'yyyyyy' }],
      rows: [
        { id: 'rrrrrr', cells: [cell(line('', 'a'), line('', 'b')), cell(line('', 'c'))] },
        { id: 'ssssss', cells: [cell(line('', 'd', { kind: 'bullet', level: 1 })), cell(line('', ''))] },
      ],
    };
    expect(pasted([table, line('cccccc', 'end')])).toMatchObject({
      parts: [{ runs: [{ text: 'a b\tc' }] }, { runs: [{ text: 'd\t' }] }, { runs: [{ text: 'end' }] }],
      lost: { tables: 1 },
    });
    // a field with tables and without lists: the bullet in the cell is a line
    const kept = pasted([table, line('cccccc', 'end')], { tables: true }) as { parts: Part[]; lost: object };
    expect(kept.lost).toEqual({});
    expect(kept.parts[0]?.rows?.[1]?.cells[0]?.lines).toEqual([{ kind: 'paragraph', runs: [{ text: 'd' }] }]);
  });
});

describe('the numbers of a list that begins at another number', () => {
  const item = (id: string, more: Partial<Part> = {}) => line(id, id, { kind: 'number', level: 1, ...more });
  const list = [item('aaaaaa'), item('bbbbbb', { start: 5 }), item('cccccc'), item('dddddd')];
  const after = (parts: Part[], at: TextSelection, name: string, arg?: unknown): (number | undefined)[] => {
    const s = new Session({ text: { v: 1, parts }, rules: { lists: true }, kinds: {}, names: {} });
    s.select(at);
    expect(s.run(name, arg)).toBe(true);
    return numbers(s.state.parts);
  };
  test('go on with it when the first one goes, becomes a line, or moves behind the next', () => {
    expect(numbers(list)).toEqual([1, 5, 6, 7]);
    const [from, to] = [
      { part: 'bbbbbb', at: 0 },
      { part: 'cccccc', at: 0 },
    ];
    expect(after(list, { kind: 'text', anchor: from, head: to }, 'backspace')).toEqual([1, 5, 6]);
    expect(after(list, caret({ part: 'bbbbbb', at: 0 }), 'move', { by: 1 })).toEqual([1, 5, 6, 7]);
    expect(after(list, caret({ part: 'bbbbbb', at: 0 }), 'kind', { kind: 'paragraph' })).toEqual([1, 0, 5, 6]);
  });
  test('are not given twice when the first one takes in the longer next one', () => {
    const over: TextSelection = {
      kind: 'text',
      anchor: { part: 'bbbbbb', at: 1 },
      head: { part: 'cccccc', at: 1 },
    };
    const longer = [list[0]!, list[1]!, line('cccccc', 'much longer', { kind: 'number', level: 1 }), list[3]!];
    expect(after(longer, over, 'backspace')).toEqual([1, 5, 6]);
    // also over two lines, and with a line that was no item
    const twice = [
      item('aaaaaa', { start: 5, runs: [] }),
      item('bbbbbb', { runs: [{ text: 'b' }] }),
      item('cccccc'),
      item('dddddd'),
    ];
    const s = new Session({ text: { v: 1, parts: twice }, rules: { lists: true }, kinds: {}, names: {} });
    s.commit(changeOf(s.state).join('aaaaaa').join('bbbbbb'));
    expect(s.state.parts.map((p) => p.id)).toEqual(['cccccc', 'dddddd']);
    expect(numbers(s.state.parts)).toEqual([5, 6]);
    s.run('undo');
    expect(s.state.parts).toEqual(twice);
  });
  test('are not given to another list: a bullet or a line in between ends it', () => {
    for (const between of [line('xxxxxx', 'x', { kind: 'bullet', level: 1 }), line('xxxxxx', 'x')]) {
      const two = [item('aaaaaa', { start: 5 }), between, item('bbbbbb'), item('cccccc')];
      expect(numbers(two)).toEqual([5, 0, 1, 2]);
      expect(after(two, caret({ part: 'aaaaaa', at: 0 }), 'kind', { kind: 'paragraph' })).toEqual([0, 0, 1, 2]);
    }
    // what belongs to an item ends nothing
    const one = [item('aaaaaa', { start: 5 }), line('xxxxxx', 'x', { level: 1 }), item('bbbbbb')];
    expect(after(one, caret({ part: 'aaaaaa', at: 0 }), 'kind', { kind: 'paragraph' })).toEqual([0, 0, 5]);
  });
  test('a list without one counts from the one above', () => {
    expect(after(list, caret({ part: 'aaaaaa', at: 0 }), 'kind', { kind: 'paragraph' })).toEqual([0, 5, 6, 7]);
  });
  test('a deeper list has its own, and the outer one goes on behind it', () => {
    const deep = [
      item('aaaaaa', { start: 3 }),
      item('bbbbbb', { level: 2, start: 7 }),
      item('cccccc', { level: 2 }),
      item('dddddd'),
    ];
    expect(numbers(deep)).toEqual([3, 7, 8, 4]);
    expect(after(deep, caret({ part: 'bbbbbb', at: 0 }), 'move', { by: 1 })).toEqual([3, 7, 8, 4]);
    expect(after(deep, caret({ part: 'aaaaaa', at: 0 }), 'start', null)).toEqual([1, 7, 8, 2]);
  });
});

describe('bringing a change to its end', () => {
  test('a table that lost its last row or column goes', () => {
    const table: Part = {
      id: 'tttttt',
      kind: 'table',
      columns: [{ id: 'cccccc' }],
      rows: [{ id: 'rrrrrr', cells: [{ lines: [{ kind: 'paragraph', runs: [] }] }] }],
    };
    const session = new Session({
      text: { v: 1, parts: [table, line('aaaaaa', 'x')] },
      rules: { tables: true },
      kinds: {},
      names: {},
    });
    const out = (step: object) =>
      finish(
        changeOf(session.state).step({ part: 'tttttt', op: 'out', after: null, to: null, ...step } as never),
      ).parts.map((p) => p.id);
    expect(out({ do: 'rows', rows: table.rows })).toEqual(['aaaaaa']);
    expect(out({ do: 'columns', columns: [{ column: { id: 'cccccc' }, cells: [] }] })).toEqual(['aaaaaa']);
  });
});

describe('a stored part that is changed in a field that allows none of it any more', () => {
  const had: Part = {
    id: 'aaaaaa',
    kind: 'paragraph',
    style: 'note',
    runs: [
      { text: 'ab', bold: true, style: 'term' },
      { text: 'link', link: 'https://example.org' },
      { target: 'role', id: 'r1' },
      { inline: 'demo.formula', data: { source: 'a' }, alt: 'a' },
    ],
  };
  const change = (parts: Part[], part: string, at: number): readonly Part[] => {
    const s = new Session({ text: { v: 1, parts }, rules: {}, kinds: demo, names });
    s.select(caret({ part, at }));
    s.run('insertText', { text: 'X' });
    return s.state.parts;
  };
  test('keeps all it had', () => {
    const [part] = change([had], 'aaaaaa', 1);
    expect(part).toEqual({ ...had, runs: [{ text: 'aXb', bold: true, style: 'term' }, ...had.runs!.slice(1)] });
  });
  test('its new half has the words alone', () => {
    const s = new Session({ text: { v: 1, parts: [had] }, rules: {}, kinds: demo, names });
    s.select(caret({ part: 'aaaaaa', at: 0 }));
    s.run('enter');
    s.select(caret({ part: s.state.parts[1]!.id, at: 7 }));
    s.run('enter');
    const lines = s.state.parts.map((p) => [p.style, p.runs]);
    expect(lines).toEqual([
      [undefined, []],
      ['note', had.runs!.slice(0, 3)],
      [undefined, [{ text: 'a' }]],
    ]);
  });
  test('so do the lines of a table, and what is pasted into it anew has the words alone', () => {
    const table = (id: string): Part => ({
      id,
      kind: 'table',
      columns: [{ id: 'cccccc' }],
      rows: [{ id: 'rrrrrr', cells: [{ lines: [without(had, 'id')] }] }],
    });
    const paste = pasted([table('tttttt'), line('cccccc', 'end')], { tables: true }) as { parts: Part[]; lost: object };
    expect(paste.parts[0]?.rows?.[0]?.cells[0]?.lines).toEqual([
      { kind: 'paragraph', runs: [{ text: 'ablinkDrivera' }] },
    ]);
    expect(paste.lost).toEqual({ styles: 2, links: 2, newer: 1 });
  });
});
