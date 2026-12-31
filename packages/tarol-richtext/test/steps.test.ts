import { describe, expect, test } from 'vitest';
import type { Cell, Part, Row } from '../src/lib/form/types.js';
import type { Point } from '../src/lib/model/point.js';
import { apply, invert, map, type Step } from '../src/lib/model/steps.js';

const text = (id: string, words: string): Part => ({ id, kind: 'paragraph', runs: [{ text: words }] });
const cell = (...lines: string[]): Cell => ({
  lines: lines.map((l) => ({ kind: 'paragraph', runs: l ? [{ text: l }] : [] })),
});
const table: Part = {
  id: 'tttttt',
  kind: 'table',
  columns: [{ id: 'cccccc' }, { id: 'dddddd' }],
  rows: [
    { id: 'rrrrrr', cells: [cell('one', 'two', 'three'), cell('b')] },
    { id: 'ssssss', cells: [cell('c'), cell('d')] },
  ],
};
const parts: readonly Part[] = [text('aaaaaa', 'one'), table, text('bbbbbb', 'two'), text('eeeeee', 'three')];
const at = (part: string, x: number): Point => ({ part, at: x });
const inCell = (row: string, column: string, line: number, x: number): Point => ({
  part: 'tttttt',
  row,
  column,
  line,
  at: x,
});
const newRow: Row = { id: 'nnnnnn', cells: [cell('x'), cell('y')] };

const steps: Record<string, Step> = {
  text: { do: 'text', part: 'aaaaaa', from: 1, to: 2, insert: [{ text: 'NN' }], was: [{ text: 'n' }] },
  'text in a cell': {
    do: 'text',
    part: 'tttttt',
    row: 'rrrrrr',
    column: 'cccccc',
    line: 1,
    from: 0,
    to: 3,
    insert: [],
    was: [{ text: 'two' }],
  },
  set: { do: 'set', part: 'aaaaaa', members: { style: 'note' }, was: { style: null } },
  split: { do: 'split', part: 'eeeeee', id: 'ffffff', keep: 'above', at: 2, lower: { kind: 'paragraph' } },
  'split, the lower half keeps the id': {
    do: 'split',
    part: 'eeeeee',
    id: 'ffffff',
    keep: 'below',
    at: 2,
    lower: { kind: 'paragraph' },
  },
  join: { do: 'join', part: 'bbbbbb', id: 'eeeeee', keep: 'above', at: 3, lower: { kind: 'paragraph' } },
  insert: { do: 'insert', after: 'aaaaaa', parts: [text('gggggg', 'x')], to: at('aaaaaa', 3) },
  'insert at the start': { do: 'insert', after: null, parts: [text('gggggg', 'x')], to: at('aaaaaa', 0) },
  remove: { do: 'remove', after: 'tttttt', parts: [parts[2]!, parts[3]!], to: at('aaaaaa', 3) },
  move: { do: 'move', ids: ['bbbbbb', 'eeeeee'], after: null, wasAfter: 'tttttt' },
  lines: {
    do: 'lines',
    part: 'tttttt',
    row: 'rrrrrr',
    column: 'cccccc',
    from: 1,
    was: table.rows![0]!.cells[0]!.lines.slice(1),
    lines: cell('new').lines,
  },
  'rows in': {
    do: 'rows',
    op: 'in',
    part: 'tttttt',
    after: 'rrrrrr',
    rows: [newRow],
    across: ['cccccc', 'dddddd'],
    to: null,
  },
  'rows out': {
    do: 'rows',
    op: 'out',
    part: 'tttttt',
    after: null,
    rows: [table.rows![0]!],
    across: ['cccccc', 'dddddd'],
    to: inCell('ssssss', 'cccccc', 0, 0),
  },
  'rows move': { do: 'rows', op: 'move', part: 'tttttt', ids: ['rrrrrr'], after: 'ssssss', wasAfter: null },
  'columns in': {
    do: 'columns',
    op: 'in',
    part: 'tttttt',
    after: null,
    columns: [{ column: { id: 'nnnnnn' }, cells: [cell('x'), cell('y')] }],
    across: ['rrrrrr', 'ssssss'],
    to: null,
  },
  'columns out': {
    do: 'columns',
    op: 'out',
    part: 'tttttt',
    after: 'cccccc',
    columns: [{ column: { id: 'dddddd' }, cells: [cell('b'), cell('d')] }],
    across: ['rrrrrr', 'ssssss'],
    to: inCell('rrrrrr', 'cccccc', 0, 0),
  },
  'columns move': { do: 'columns', op: 'move', part: 'tttttt', ids: ['dddddd'], after: null, wasAfter: 'cccccc' },
};

/** Every place in a text. */
const points = (all: readonly Part[]): Point[] =>
  all.flatMap((p) => [
    ...(p.runs ? Array.from({ length: (p.runs[0]?.text?.length ?? 0) + 1 }, (_, i) => at(p.id, i)) : []),
    ...(p.rows ?? []).flatMap((r) =>
      r.cells.flatMap((c, x) =>
        c.lines.flatMap((l, y) =>
          Array.from({ length: (l.runs?.[0]?.text?.length ?? 0) + 1 }, (_, i) => ({
            part: p.id,
            row: r.id,
            column: p.columns![x]!.id,
            line: y,
            at: i,
          })),
        ),
      ),
    ),
  ]);

describe('a step', () => {
  for (const [name, step] of Object.entries(steps)) {
    test(`${name}: does something, and its way back gives the same text`, () => {
      const after = apply(parts, step);
      expect(after).not.toEqual(parts);
      expect(apply(after, invert(step))).toEqual(parts);
      expect(invert(invert(step))).toEqual(step);
    });
    test(`${name}: every place goes to one that is there`, () => {
      const there = points(apply(parts, step)).map((p) => JSON.stringify(p));
      for (const p of points(parts))
        for (const side of [-1, 1] as const) {
          const { point } = map(p, step, side);
          const { part, row, column, line, at: x } = point;
          expect(there).toContain(JSON.stringify({ part, row, column, line, at: x }));
        }
    });
  }

  const wrong: Record<string, Step> = {
    'text behind the end': { do: 'text', part: 'aaaaaa', from: 1, to: 9, insert: [], was: [] },
    'text before the start': { do: 'text', part: 'aaaaaa', from: -1, to: 1, insert: [], was: [] },
    'text the wrong way round': { do: 'text', part: 'aaaaaa', from: 2, to: 1, insert: [], was: [] },
    'text in a part that is gone': { do: 'text', part: 'zzzzzz', from: 0, to: 0, insert: [], was: [] },
    'members of a part that is gone': { do: 'set', part: 'zzzzzz', members: {}, was: {} },
    'half of a table': { do: 'split', part: 'tttttt', id: 'ffffff', keep: 'above', at: 0, lower: { kind: 'table' } },
    'a half before the start': { ...steps['split'], at: -1 } as Step,
    'a half behind the end': { ...steps['split'], at: 6 } as Step,
    'a half with an id that is there': { ...steps['split'], id: 'aaaaaa' } as Step,
    'two that are not beside each other': { ...steps['join'], id: 'aaaaaa' } as Step,
    'joined at another place': { ...steps['join'], at: 2 } as Step,
    'joined with a table': { ...steps['join'], part: 'aaaaaa', id: 'tttttt' } as Step,
    'a part that is there already': { ...steps['insert'], parts: [text('aaaaaa', 'x')] } as Step,
    'a part behind one that is gone': { ...steps['insert'], after: 'zzzzzz' } as Step,
    'parts that are gone': { ...steps['remove'], parts: [text('zzzzzz', '')] } as Step,
    'parts that are not beside each other': { ...steps['remove'], parts: [parts[0]!, parts[2]!] } as Step,
    'a move of a part that is gone': { ...steps['move'], ids: ['zzzzzz'] } as Step,
    'lines of a column that is gone': { ...steps['lines'], column: 'zzzzzz' } as Step,
    'rows of a paragraph': { ...steps['rows in'], part: 'aaaaaa' } as Step,
    'a row behind one that is gone': { ...steps['rows in'], after: 'zzzzzz' } as Step,
  };
  for (const [name, step] of Object.entries(wrong))
    test(`that doesn't fit is refused: ${name}`, () => {
      expect(() => apply(parts, step)).toThrow(RangeError);
    });
});

describe('rows and columns that come back into a table that changed meanwhile', () => {
  const words = (all: readonly Part[]): string =>
    all[1]!.rows!.map((r) => r.cells.map((c) => c.lines[0]!.runs![0]?.text ?? '').join(' ')).join(' | ');
  test('stand under their columns, and are empty where nobody knew the column', () => {
    const gone = apply(parts, steps['rows out']!);
    expect(words(apply(apply(gone, steps['columns in']!), invert(steps['rows out']!)))).toBe(' one b | y c d');
    expect(words(apply(apply(gone, steps['columns move']!), invert(steps['rows out']!)))).toBe('b one | d c');
  });
  test('and so do the cells of a column', () => {
    const gone = apply(parts, steps['columns out']!);
    expect(words(apply(apply(gone, steps['rows in']!), invert(steps['columns out']!)))).toBe('one b | x  | c d');
    expect(words(apply(apply(gone, steps['rows move']!), invert(steps['columns out']!)))).toBe('c d | one b');
  });
});

describe('where a place goes', () => {
  test('text that comes exactly there: before it or behind it', () => {
    const insert: Step = { do: 'text', part: 'aaaaaa', from: 1, to: 1, insert: [{ text: 'xy' }], was: [] };
    expect(map(at('aaaaaa', 1), insert, -1)).toEqual({ point: at('aaaaaa', 1), gone: false });
    expect(map(at('aaaaaa', 1), insert, 1)).toEqual({ point: at('aaaaaa', 3), gone: false });
    expect(map(at('aaaaaa', 2), insert, -1)).toEqual({ point: at('aaaaaa', 4), gone: false });
  });
  test('text that goes: its places are gone, those at its ends are not', () => {
    const remove: Step = { do: 'text', part: 'aaaaaa', from: 0, to: 2, insert: [], was: [{ text: 'on' }] };
    expect(map(at('aaaaaa', 1), remove, 1)).toEqual({ point: at('aaaaaa', 0), gone: true });
    expect(map(at('aaaaaa', 0), remove, 1).gone).toBe(false);
    expect(map(at('aaaaaa', 2), remove, 1)).toEqual({ point: at('aaaaaa', 0), gone: false });
  });
  test('another look moves nothing', () => {
    const bold: Step = {
      do: 'text',
      part: 'aaaaaa',
      from: 0,
      to: 3,
      insert: [{ text: 'one', bold: true }],
      was: [{ text: 'one' }],
    };
    expect(map(at('aaaaaa', 1), bold, 1)).toEqual({ point: at('aaaaaa', 1), gone: false });
  });
  test('a place inside what is replaced goes to the side it belongs to', () => {
    const step: Step = {
      do: 'text',
      part: 'aaaaaa',
      from: 0,
      to: 3,
      insert: [{ text: 'NEWS' }],
      was: [{ text: 'one' }],
    };
    expect(map(at('aaaaaa', 1), step, -1)).toEqual({ point: at('aaaaaa', 0), gone: true });
    expect(map(at('aaaaaa', 1), step, 1)).toEqual({ point: at('aaaaaa', 4), gone: true });
    // another part, or before it
    expect(map(at('bbbbbb', 1), step, 1)).toEqual({ point: at('bbbbbb', 1), gone: false });
  });
  test('a part that is split: what stands at the place goes to its side', () => {
    const split = steps['split']!;
    expect(map(at('eeeeee', 1), split, 1).point).toEqual(at('eeeeee', 1));
    expect(map(at('eeeeee', 2), split, -1).point).toEqual(at('eeeeee', 2));
    expect(map(at('eeeeee', 2), split, 1).point).toEqual(at('ffffff', 0));
    expect(map(at('eeeeee', 4), split, 1).point).toEqual(at('ffffff', 2));
    const below = steps['split, the lower half keeps the id']!;
    expect(map(at('eeeeee', 1), below, 1).point).toEqual(at('ffffff', 1));
    expect(map(at('eeeeee', 4), below, 1).point).toEqual(at('eeeeee', 2));
  });
  test('two parts that are joined: the lower one goes behind the upper one', () => {
    for (const keep of ['above', 'below'] as const) {
      const [part, id] = keep === 'above' ? ['bbbbbb', 'eeeeee'] : ['eeeeee', 'bbbbbb'];
      const step: Step = { do: 'join', part, id, keep, at: 3, lower: { kind: 'paragraph' } };
      expect(map(at('bbbbbb', 1), step, 1).point).toEqual(at(part, 1));
      expect(map(at('eeeeee', 1), step, 1).point).toEqual(at(part, 4));
    }
  });
  test('lines of a cell: another cell is left alone, a line that is another one now keeps its place', () => {
    const lines = steps['lines']!;
    for (const p of [inCell('ssssss', 'cccccc', 2, 1), inCell('rrrrrr', 'dddddd', 2, 1)])
      expect(map(p, lines, 1)).toEqual({ point: p, gone: false });
    expect(map(inCell('rrrrrr', 'cccccc', 1, 2), lines, 1)).toEqual({
      point: inCell('rrrrrr', 'cccccc', 1, 2),
      gone: false,
    });
  });
  test('a line of a cell, a row and a column that go', () => {
    const rows = steps['rows out']!;
    expect(map(inCell('rrrrrr', 'dddddd', 0, 1), rows, 1)).toEqual({
      point: inCell('ssssss', 'cccccc', 0, 0),
      gone: true,
    });
    expect(map(inCell('ssssss', 'dddddd', 0, 1), rows, 1).gone).toBe(false);
    const columns = steps['columns out']!;
    expect(map(inCell('ssssss', 'dddddd', 0, 1), columns, 1).gone).toBe(true);
    expect(map(inCell('ssssss', 'cccccc', 0, 1), columns, 1).gone).toBe(false);
    const lines = steps['lines']!;
    expect(map(inCell('rrrrrr', 'cccccc', 2, 4), lines, 1)).toEqual({
      point: inCell('rrrrrr', 'cccccc', 1, 0),
      gone: true,
    });
    expect(map(inCell('rrrrrr', 'cccccc', 0, 2), lines, 1).gone).toBe(false);
  });
});
