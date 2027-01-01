import { describe, expect, test } from 'vitest';
import type { Part } from '../src/lib/form/types.js';
import {
  beside,
  blockOfSelection,
  changeOf,
  linesOfSelection,
  ownerOf,
  rangeOf,
  settingOf,
  settle,
} from '../src/lib/model/change.js';
import { caret, type Point, type TextSelection } from '../src/lib/model/point.js';

const text = (id: string, words = '', more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: words ? [{ text: words }] : [],
  ...more,
});
const image = (id: string): Part => ({ id, kind: 'image', image: 'p1' });
const setting = settingOf({ images: true, lists: true, headings: [1] }, {}, {}, []);
const range = (a: string, from: number, b: string, to: number): TextSelection => ({
  kind: 'text',
  anchor: { part: a, at: from },
  head: { part: b, at: to },
});
const at = (part: string, x: number): TextSelection => caret({ part, at: x });
const object = (part: string): TextSelection => ({ kind: 'part', part });

describe('a selection comes to rest', () => {
  const parts = [text('aaaaaa', 'one'), image('pppppp'), image('qqqqqq'), text('bbbbbb', 'two')];
  const rest = (s: TextSelection, list = parts): TextSelection => settle(list, s, setting);

  test('in a line: within its letters', () => {
    expect(rest(at('aaaaaa', 2))).toEqual(at('aaaaaa', 2));
    expect(rest(at('aaaaaa', 9))).toEqual(at('aaaaaa', 3));
    expect(rest(at('aaaaaa', -1))).toEqual(at('aaaaaa', 0));
  });
  test('of a part that is gone: at the start of the text', () => {
    expect(rest(at('zzzzzz', 2))).toEqual(at('aaaaaa', 0));
    expect(rest(object('zzzzzz'))).toEqual(at('aaaaaa', 0));
  });
  test('beside a picture: in the line there', () => {
    expect(rest(at('pppppp', 0))).toEqual(at('aaaaaa', 3));
    expect(rest(at('qqqqqq', 1))).toEqual(at('bbbbbb', 0));
  });
  test('between two pictures: one place, not two', () => {
    expect(rest(at('pppppp', 1))).toEqual(at('pppppp', 1));
    expect(rest(at('qqqqqq', 0))).toEqual(at('pppppp', 1));
  });
  test('beside a picture at the edge of the text: there', () => {
    expect(rest(at('pppppp', 0), [image('pppppp')])).toEqual(at('pppppp', 0));
    expect(rest(at('pppppp', 1), [image('pppppp')])).toEqual(at('pppppp', 1));
  });
  test('from before a picture to behind it: the picture; a line is never an object', () => {
    expect(rest(range('pppppp', 0, 'pppppp', 1))).toEqual(object('pppppp'));
    expect(rest(range('pppppp', 1, 'pppppp', 0))).toEqual(object('pppppp'));
    expect(rest(object('aaaaaa'))).toEqual(at('aaaaaa', 0));
  });
  test('over several parts: as it is, in its direction', () => {
    expect(rest(range('bbbbbb', 1, 'pppppp', 0))).toEqual(range('bbbbbb', 1, 'pppppp', 0));
  });
  describe('in a table', () => {
    const cell = (text: string) => ({ lines: [{ kind: 'paragraph', runs: [{ text }] }] });
    const table: Part = {
      id: 'tttttt',
      kind: 'table',
      columns: [{ id: 'cccccc' }, { id: 'dddddd' }],
      rows: [
        { id: 'rrrrrr', cells: [cell('ab'), cell('c')] },
        { id: 'ssssss', cells: [cell(''), cell('def')] },
      ],
    };
    const parts = [text('aaaaaa', 'one'), table, text('bbbbbb', 'two')];
    const point = (row: string, column: string, x = 0, n = 0) => ({ part: 'tttttt', row, column, line: n, at: x });
    const from = (anchor: Point, head: Point): TextSelection => rest({ kind: 'text', anchor, head }, parts);
    test('a caret stays in its cell, at the nearest place there is', () => {
      expect(rest(caret(point('rrrrrr', 'cccccc', 1)), parts)).toEqual(caret(point('rrrrrr', 'cccccc', 1)));
      expect(rest(caret(point('ssssss', 'dddddd', 9, 4)), parts)).toEqual(caret(point('ssssss', 'dddddd', 3)));
      expect(rest(caret(point('zzzzzz', 'dddddd')), parts)).toEqual(caret(point('rrrrrr', 'dddddd')));
      expect(rest(caret({ part: 'tttttt', row: 'ssssss', at: 0 }), parts)).toEqual(caret(point('ssssss', 'cccccc')));
    });
    test('from one cell to another: cells, in their direction', () => {
      expect(from(point('ssssss', 'dddddd', 2), point('rrrrrr', 'cccccc'))).toEqual({
        kind: 'cells',
        part: 'tttttt',
        anchor: { row: 'ssssss', column: 'dddddd' },
        head: { row: 'rrrrrr', column: 'cccccc' },
      });
    });
    test('from a cell out of the table: all of the table goes along', () => {
      const inside = point('rrrrrr', 'dddddd', 1);
      expect(from(inside, { part: 'bbbbbb', at: 1 })).toEqual(range('tttttt', 0, 'bbbbbb', 1));
      expect(from({ part: 'bbbbbb', at: 1 }, inside)).toEqual(range('bbbbbb', 1, 'tttttt', 0));
      expect(from({ part: 'aaaaaa', at: 1 }, inside)).toEqual(range('aaaaaa', 1, 'tttttt', 1));
      expect(from({ part: 'tttttt', at: 0 }, inside)).toEqual(object('tttttt'));
    });
    test('cells that are gone: the nearest there are', () => {
      const cells = { row: 'zzzzzz', column: 'dddddd' };
      expect(rest({ kind: 'cells', part: 'tttttt', anchor: cells, head: cells }, parts)).toMatchObject({
        anchor: { row: 'rrrrrr', column: 'dddddd' },
      });
      expect(rest({ kind: 'cells', part: 'aaaaaa', anchor: cells, head: cells }, parts)).toEqual(at('aaaaaa', 0));
    });
    test('of a table that a newer version wrote: the table', () => {
      const newer = { ...table, rows: [{ ...table.rows![0]!, shade: 1 }] } as unknown as Part;
      expect(rest(caret(point('rrrrrr', 'cccccc')), [newer])).toEqual(at('tttttt', 0));
    });
  });
});

describe('the place beside parts that go', () => {
  test('is the end of the line above, else the start of the one below, else beside a picture', () => {
    const line = text('aaaaaa', 'one');
    const [p, q] = [image('pppppp'), image('qqqqqq')];
    expect(beside([line, p, text('bbbbbb')], 1, 2, setting)).toEqual({ part: 'aaaaaa', at: 3 });
    expect(beside([p, q, line], 1, 2, setting)).toEqual({ part: 'aaaaaa', at: 0 });
    expect(beside([p, q], 1, 2, setting)).toEqual({ part: 'pppppp', at: 1 });
    expect(beside([p, q], 0, 1, setting)).toEqual({ part: 'qqqqqq', at: 0 });
    expect(beside([p], 0, 1, setting)).toBeNull();
  });
});

describe('a change', () => {
  const begin = (parts: Part[], selection: TextSelection) => changeOf({ parts, selection, setting });
  const words = (parts: readonly Part[]): string[] =>
    parts.map((p) => (p.runs ? p.runs.map((r) => r.text).join('') : `<${p.kind}>`));

  test('that does nothing makes no step', () => {
    const c = begin([text('aaaaaa', 'one')], at('aaaaaa', 0));
    c.text({ part: 'aaaaaa' }, 1, 1, [])
      .set('aaaaaa', { kind: 'paragraph' })
      .insert(null, [])
      .remove(1, 1)
      .then(undefined);
    c.set('aaaaaa', { level: 0 }).move([0, 1], null).split('zzzzzz', 0).join('aaaaaa').clear();
    expect(c.steps).toEqual([]);
  });
  test('takes the selection along: a caret goes behind what comes, a range takes nothing in', () => {
    const parts = [text('aaaaaa', 'one')];
    const come = (s: TextSelection, x: number) =>
      begin(parts, s).text({ part: 'aaaaaa' }, x, x, [{ text: 'XY' }]).selection;
    expect(come(at('aaaaaa', 1), 1)).toEqual(at('aaaaaa', 3));
    expect(come(range('aaaaaa', 1, 'aaaaaa', 2), 1)).toEqual(range('aaaaaa', 3, 'aaaaaa', 4));
    expect(come(range('aaaaaa', 1, 'aaaaaa', 2), 2)).toEqual(range('aaaaaa', 1, 'aaaaaa', 2));
    expect(come(range('aaaaaa', 2, 'aaaaaa', 1), 1)).toEqual(range('aaaaaa', 4, 'aaaaaa', 3));
  });
  test('that takes a selected picture out leaves the caret beside it', () => {
    const parts = [text('aaaaaa', 'one'), image('pppppp'), text('bbbbbb')];
    expect(begin(parts, object('pppppp')).remove(1).selection).toEqual(at('aaaaaa', 3));
  });
  test('that joins with something other than a line does nothing', () => {
    expect(begin([text('aaaaaa'), image('pppppp')], at('aaaaaa', 0)).join('aaaaaa').steps).toEqual([]);
    expect(begin([image('pppppp'), text('aaaaaa')], at('aaaaaa', 0)).join('pppppp').steps).toEqual([]);
  });
  test('that joins keeps the id of the one with more text, and the kind of the upper one', () => {
    const [short, long] = [text('aaaaaa', 'a', { kind: 'heading', level: 1 }), text('bbbbbb', 'long')];
    expect(begin([short, long], at('aaaaaa', 0)).join('aaaaaa').parts).toMatchObject([
      { id: 'bbbbbb', kind: 'heading', level: 1, runs: [{ text: 'along' }] },
    ]);
  });
  test('that clears from and to a picture takes it only when the selection covers it', () => {
    const parts = [image('pppppp'), text('aaaaaa', 'one'), image('qqqqqq')];
    const cleared = (s: TextSelection): string[] => words(begin(parts, s).clear().parts);
    expect(cleared(range('pppppp', 0, 'aaaaaa', 1))).toEqual(['ne', '<image>']);
    expect(cleared(range('pppppp', 1, 'aaaaaa', 1))).toEqual(['<image>', 'ne', '<image>']);
    expect(cleared(range('aaaaaa', 1, 'qqqqqq', 0))).toEqual(['<image>', 'o', '<image>']);
    expect(cleared(range('aaaaaa', 1, 'qqqqqq', 1))).toEqual(['<image>', 'o']);
    expect(cleared(range('qqqqqq', 0, 'pppppp', 1))).toEqual(['<image>', '<image>']);
    expect(cleared(range('qqqqqq', 1, 'pppppp', 0))).toEqual(['']);
  });
  test('gives a line to write in: below a selected picture, above one when the caret is there', () => {
    const line = (s: TextSelection): string[] => {
      const c = begin([image('pppppp')], s);
      const point = c.line();
      expect(c.selection).toEqual(caret(point));
      return words(c.parts);
    };
    expect(line(object('pppppp'))).toEqual(['<image>', '']);
    expect(line(at('pppppp', 1))).toEqual(['<image>', '']);
    expect(line(at('pppppp', 0))).toEqual(['', '<image>']);
  });
  test('puts a part whose id is taken in with another id', () => {
    const c = begin([text('aaaaaa')], at('aaaaaa', 0)).insert('aaaaaa', [text('aaaaaa', 'x'), text('bbbbbb')]);
    expect(new Set(c.parts.map((p) => p.id)).size).toBe(3);
    expect(c.parts[2]?.id).toBe('bbbbbb');
  });
});

describe('what a selection touches', () => {
  const parts = [
    text('aaaaaa', 'a', { kind: 'bullet', level: 1 }),
    text('bbbbbb', 'b', { kind: 'bullet', level: 2 }),
    text('cccccc', 'c', { level: 1 }),
    text('dddddd', 'd', { kind: 'bullet', level: 1 }),
    text('eeeeee', 'e'),
    text('ffffff', 'f', { level: 1 }),
  ];
  const state = (selection: TextSelection) => ({ parts, selection, setting });

  test('goes with all that belongs to it', () => {
    expect(blockOfSelection(state(at('aaaaaa', 0)))).toEqual([0, 3]);
    expect(blockOfSelection(state(at('bbbbbb', 0)))).toEqual([1, 2]);
    expect(blockOfSelection(state(range('bbbbbb', 0, 'dddddd', 1)))).toEqual([1, 4]);
  });
  test("ends before a part that it only comes up to; one that is all of a part's start counts", () => {
    expect(blockOfSelection(state(range('bbbbbb', 0, 'dddddd', 0)))).toEqual([1, 3]);
    expect(linesOfSelection(state(range('dddddd', 0, 'eeeeee', 0))).map((p) => p.id)).toEqual(['dddddd']);
    expect(linesOfSelection(state(range('dddddd', 0, 'eeeeee', 1))).map((p) => p.id)).toEqual(['dddddd', 'eeeeee']);
    expect(linesOfSelection(state(at('eeeeee', 0))).map((p) => p.id)).toEqual(['eeeeee']);
  });
  test('the item that a line belongs to is the nearest one that is not deeper', () => {
    expect(ownerOf(parts, 2)?.id).toBe('aaaaaa');
    expect(ownerOf(parts, 1)?.id).toBe('aaaaaa');
    expect(ownerOf(parts, 4)).toBeUndefined();
    // a line without a level ends the list
    expect(ownerOf(parts, 5)).toBeUndefined();
  });
});

describe('a change in a cell of a table', () => {
  const line = (words: string) => ({ kind: 'paragraph', runs: words ? [{ text: words }] : [] });
  const table: Part = {
    id: 'tttttt',
    kind: 'table',
    columns: [{ id: 'cccccc' }, { id: 'dddddd' }],
    rows: [{ id: 'rrrrrr', cells: [{ lines: [line('one'), line('two')] }, { lines: [line('x')] }] }],
  };
  const place = (line: number, column = 'cccccc') => ({ part: 'tttttt', row: 'rrrrrr', column, line });
  const begin = () => changeOf({ parts: [table], selection: object('tttttt'), setting });
  const cells = (parts: readonly Part[]): string =>
    parts[0]!.rows![0]!.cells.map((c) => c.lines.map((l) => l.runs?.[0]?.text ?? '').join('/')).join(' | ');
  const cut = (a: Point, b: Point): string => {
    const c = begin();
    return cells(c.cut(rangeOf(c.parts, { kind: 'text', anchor: a, head: b })).parts);
  };

  test('splits a line and joins it again, as in a part', () => {
    const c = begin().split(place(0), 1);
    expect(cells(c.parts)).toBe('o/ne/two | x');
    expect(cells(c.join(place(0)).parts)).toBe('one/two | x');
    expect(cells(c.join(place(0)).parts)).toBe('onetwo | x');
    expect(cells(c.join(place(0)).parts), 'nothing is below').toBe('onetwo | x');
  });
  test('takes out what is between two places of a cell, in both directions, and never the table', () => {
    expect(cut({ ...place(0), at: 1 }, { ...place(0), at: 2 })).toBe('oe/two | x');
    expect(cut({ ...place(1), at: 1 }, { ...place(0), at: 2 })).toBe('onwo | x');
    expect(cut({ ...place(0), at: 0 }, { ...place(0, 'dddddd'), at: 1 })).toBe('one/two | x');
  });
});
