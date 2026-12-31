import { describe, expect, test } from 'vitest';
import { pasteSlice, pasteText, sliceOf } from '../src/lib/clipboard/slice.js';
import { check, type TextRules } from '../src/lib/form/check.js';
import type { Part } from '../src/lib/form/types.js';
import { nothingLost, type Lost } from '../src/lib/model/allowed.js';
import { makeRoom } from '../src/lib/model/commands.js';
import { caret, type TextSelection } from '../src/lib/model/point.js';
import { Session } from '../src/lib/model/session.js';
import { demo } from './demo.js';
import { cells, grid, inCell, saidOf, whereIs } from './grid.js';

const all: TextRules = {
  headings: [1],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  webLinks: true,
  targets: ['role'],
  blocks: ['demo.assets', 'demo.check'],
  inlines: ['demo.formula'],
};
const p = (id: string, text = '', more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: text ? [{ text }] : [],
  ...more,
});

interface Played {
  readonly s: Session;
  /** The table on one line. */
  readonly table: () => string;
  /** Kind and level of the other parts, and where the selection is. */
  readonly parts: () => string[];
  readonly at: () => string;
}
/** A text with a table in it; whatever is done to it comes back by undo, byte by byte, and can be saved. */
function play(
  what: string | readonly Part[],
  selection: TextSelection,
  rules: TextRules = all,
  more: Partial<Part> = {},
): Played {
  const parts = typeof what === 'string' ? [p('aaaaaa', 'above'), grid(what, more), p('bbbbbb', 'below')] : what;
  const s = new Session({ text: { v: 1, parts }, rules, kinds: demo, names: { role: { r1: 'Driver' } }, now: () => 0 });
  s.select(selection);
  return {
    s,
    table: () => {
      const now = JSON.stringify(s.state.parts);
      expect(check(rules, s.stored(), { stored: { v: 1, parts }, kinds: demo })).toEqual([]);
      let n = 0;
      while (s.run('undo')) n++;
      expect(JSON.stringify(s.stored()), 'undone').toBe(JSON.stringify({ v: 1, parts: s.stored().parts }));
      expect(s.stored().parts.map((x) => saidOf(x))).toEqual(parts.map((x) => saidOf(x)));
      while (n--) s.run('redo');
      expect(JSON.stringify(s.state.parts), 'and done again').toBe(now);
      return saidOf(s.state.parts.find((x) => x.rows));
    },
    parts: () =>
      s.state.parts.map((x) =>
        `${x.kind}${String(x.level ?? '')} ${(x.runs ?? []).map((r) => r.text ?? '@').join('')}`.trim(),
      ),
    at: () => whereIs(s.state.parts, s.state.selection),
  };
}
const type = (s: Session, text: string): void => {
  for (const c of text) {
    s.run('insertText', { text: c });
    s.afterTyped(c);
  }
};

describe('writing in a cell', () => {
  test('letters, a line, a list that ends with an empty item, all in the one cell', () => {
    const { s, table, at } = play('a ¦ b ‖ c ¦ d', caret(inCell(0, 1, 1)));
    type(s, 'x');
    s.run('enter');
    type(s, '- one');
    s.run('enter');
    type(s, 'two');
    s.run('enter');
    s.run('enter');
    type(s, 'end');
    expect(table()).toBe('a ¦ bx/- one/- two/end ‖ c ¦ d');
    expect(at()).toBe('0,1/3:3');
  });
  test('Backspace joins lines, takes an item out of its list, and never leaves the cell', () => {
    const { s, table, at } = play('a ¦ b/- c ‖ d ¦ e', caret(inCell(0, 1, 0, 1)));
    s.run('backspace');
    expect(table()).toBe('a ¦ b/c ‖ d ¦ e');
    s.run('backspace');
    expect(table()).toBe('a ¦ bc ‖ d ¦ e');
    expect(at()).toBe('0,1:1');
    s.run('backspace');
    expect(at()).toBe('0,1:0');
    expect(s.can('backspace')).toBe(false);
    s.select(caret(inCell(0, 1, 1)));
    expect(s.can('forward')).toBe(false);
  });
  test('an item goes deeper by a command, and Tab goes to the next cell', () => {
    const { s, table, at } = play('- a/- b ¦ c', caret(inCell(0, 0, 0, 1)));
    s.run('indent');
    expect(table()).toBe('- a/-- b ¦ c');
    s.run('tab');
    expect(at()).toBe('0,1:0 0,1:1');
  });
  test('looks, links, targets and own signs', () => {
    const { s, table } = play('a b ¦ c', { kind: 'text', anchor: inCell(0, 0, 0), head: inCell(0, 0, 1) });
    expect(s.on('bold')).toBe(false);
    s.run('bold');
    expect(s.on('bold')).toBe(true);
    expect(table()).toBe('*a* b ¦ c');
    s.select(caret(inCell(0, 1, 1)));
    s.run('insertTarget', { target: 'role', id: 'r1' });
    s.run('insertInline', { kind: 'demo.formula', data: { source: 'x' } });
    s.run('data', { ...inCell(0, 1, 2), data: { source: 'y' } });
    expect(s.state.parts[1]?.rows?.[0]?.cells[1]?.lines[0]?.runs).toEqual([
      { text: 'c' },
      { target: 'role', id: 'r1' },
      { inline: 'demo.formula', data: { source: 'y' }, alt: 'y' },
    ]);
    s.select({ kind: 'text', anchor: inCell(0, 0, 0), head: inCell(0, 0, 3) });
    s.run('link', 'https://a.example');
    expect(s.on('link')).toBe(true);
  });
  test('no heading, no own line, no table in a cell', () => {
    const { s } = play('a ¦ b', caret(inCell(0, 0)));
    for (const [name, arg] of [
      ['kind', { kind: 'heading', level: 1 }],
      ['kind', { kind: 'demo.check' }],
      ['insertBlock', { kind: 'demo.check' }],
      ['insertTable', { rows: 1, columns: 1 }],
    ] as const)
      expect(s.can(name, arg), name).toBe(false);
    type(s, '# ');
    expect(saidOf(s.state.parts[1])).toBe('# a ¦ b');
    expect(s.state.parts[1]?.rows?.[0]?.cells[0]?.lines[0]?.kind).toBe('paragraph');
  });
  test('typing in a cell is one undo until somebody goes to another', () => {
    const { s } = play('a ¦ b', caret(inCell(0, 0, 1)));
    type(s, 'xy');
    s.select(caret(inCell(0, 1, 1)));
    type(s, 'z');
    s.run('undo');
    expect(saidOf(s.state.parts[1])).toBe('axy ¦ b');
    s.run('undo');
    expect(saidOf(s.state.parts[1])).toBe('a ¦ b');
  });
  test('the item that began a list goes: the next one begins it', () => {
    const table = grid('x ¦ y');
    const lines = [
      { kind: 'number', level: 1, start: 5, runs: [{ text: 'a' }] },
      { kind: 'number', level: 1, runs: [{ text: 'b' }] },
    ];
    const { s } = play([{ ...table, rows: [{ ...table.rows![0]!, cells: [{ lines }, table.rows![0]!.cells[1]!] }] }], {
      kind: 'text',
      anchor: inCell(0, 0, 0, 0),
      head: inCell(0, 0, 0, 1),
    });
    s.run('kind', { kind: 'paragraph' });
    expect(s.state.parts[0]?.rows?.[0]?.cells[0]?.lines[1]).toMatchObject({ kind: 'number', start: 5 });
  });
  test('a stored line without its text can be written in', () => {
    const table = grid('x ¦ y');
    const odd = {
      ...table,
      rows: [{ ...table.rows![0]!, cells: [{ lines: [{ kind: 'paragraph' }] }, table.rows![0]!.cells[1]!] }],
    };
    const { s } = play([odd], caret(inCell(0, 0)));
    type(s, 'a');
    expect(saidOf(s.state.parts[0])).toBe('a ¦ y');
  });
});

describe('selected cells', () => {
  const of = (selection: TextSelection): Played => play('*a* ¦ b ¦ c ‖ d ¦ - e/f ¦ g ‖ h ¦ i ¦ j', selection);
  test('Backspace and Delete empty them, and they stay selected', () => {
    for (const key of ['backspace', 'forward']) {
      const { s, table, at } = of(cells(1, 2, 0, 1));
      s.run(key);
      expect(table()).toBe('*a* ¦  ¦  ‖ d ¦  ¦  ‖ h ¦ i ¦ j');
      expect(at()).toBe('[1,2 0,1]');
      expect(s.can(key), 'empty already').toBe(false);
    }
  });
  test('a letter takes the place of the first and empties the others', () => {
    const { s, table, at } = of(cells(1, 1, 0, 0));
    s.run('insertText', { text: 'x' });
    expect(table()).toBe('*x* ¦  ¦ c ‖  ¦  ¦ g ‖ h ¦ i ¦ j');
    expect(at()).toBe('0,0:1');
  });
  test('so does what somebody begins to compose', () => {
    const { s } = of(cells(0, 0, 1, 1));
    const change = makeRoom(s.state);
    expect(saidOf(change.parts[1])).toBe(' ¦  ¦ c ‖  ¦  ¦ g ‖ h ¦ i ¦ j');
    expect(change.next).toEqual({ bold: true });
    expect(whereIs(change.parts, change.selection)).toBe('0,0:0');
  });
  test('bold and a list go to all of their lines, also an empty last one', () => {
    const { s, table, at } = play('*a* ¦ b ‖ c/d ¦ ', cells(0, 0, 1, 1));
    expect(s.on('bold')).toBe('mixed');
    s.run('bold');
    expect(table()).toBe('*a* ¦ *b* ‖ *c*/*d* ¦ ');
    s.run('bold');
    s.run('kind', { kind: 'number' });
    expect(table()).toBe('# a ¦ # b ‖ # c/# d ¦ # ');
    expect(s.on('kind', { kind: 'number' })).toBe(true);
    expect(at()).toBe('[0,0 1,1]');
  });
  test('further in: every cell by itself', () => {
    const { s, table } = play('- a/- b ¦ - c/- d', cells(0, 0, 0, 1));
    s.run('indent');
    expect(table()).toBe('- a/- b ¦ - c/- d');
    s.select({ kind: 'text', anchor: inCell(0, 0, 0, 1), head: inCell(0, 0, 0, 1) });
    s.run('indent');
    s.select(cells(0, 0, 0, 1));
    s.run('outdent');
    expect(table()).toBe('a/- b ¦ c/d');
  });
  test('Enter loses nothing: the caret stands in the last of them', () => {
    const { s, table, at } = of(cells(0, 0, 1, 1));
    s.run('enter');
    expect(at()).toBe('1,1:0');
    expect(table()).toBe('*a* ¦ b ¦ c ‖ d ¦ - e/f ¦ g ‖ h ¦ i ¦ j');
  });
  test('Ctrl+A: the cell, the table, everything', () => {
    const { s, at } = of(caret(inCell(1, 1, 1)));
    const steps = [0, 1, 2, 3].map(() => (s.run('selectAll'), at()));
    expect(steps).toEqual(['1,1:0 1,1/1:1', '[tttttt]', 'aaaaaa:0 bbbbbb:5', 'aaaaaa:0 bbbbbb:5']);
    s.select(cells(0, 0, 1, 1));
    s.run('selectAll');
    expect(at()).toBe('[tttttt]');
  });
});

describe('a selection from beside a table into one of its cells', () => {
  test.each([0, 1])('takes the whole table, from side %d', (side) => {
    const { s } = play('a ¦ b ‖ c ¦ d', { kind: 'text', anchor: { part: 'tttttt', at: side }, head: inCell(1, 0) });
    expect(s.state.selection).toEqual({ kind: 'part', part: 'tttttt' });
  });
});

describe('Tab', () => {
  test('goes through all cells, and makes a row behind the last', () => {
    const { s, table, at } = play('a ¦ b ‖ c ¦ d', caret(inCell(0, 0, 1)));
    const steps = Array.from({ length: 4 }, () => (s.run('tab'), at()));
    expect(steps).toEqual(['0,1:0 0,1:1', '1,0:0 1,0:1', '1,1:0 1,1:1', '2,0:0']);
    expect(table()).toBe('a ¦ b ‖ c ¦ d ‖  ¦ ');
    s.run('tab');
    expect(s.can('tab'), 'the last row is empty').toBe(false);
  });
  test('Shift+Tab goes back, and leaves before the first', () => {
    const { s, at } = play('a ¦ b ‖ c ¦ d', caret(inCell(1, 0)));
    s.run('tab', { back: true });
    expect(at()).toBe('0,1:0 0,1:1');
    s.run('tab', { back: true });
    expect(s.can('tab', { back: true })).toBe(false);
  });
  test('no row above the limit', () => {
    const { s } = play(Array(200).fill('a').join('‖'), caret(inCell(199, 0)));
    expect(s.can('tab')).toBe(false);
    expect(s.can('row', { op: 'after' })).toBe(false);
    expect(s.can('row', { op: 'remove' })).toBe(true);
  });
});

describe('rows and columns', () => {
  const nine = 'a ¦ b ¦ c ‖ d ¦ e ¦ f ‖ g ¦ h ¦ i';
  const after = (
    name: 'row' | 'column',
    op: string,
    selection: TextSelection,
    head = false,
  ): [table: string, at: string, head: boolean] => {
    const { s, table, at } = play(nine, selection, all, head ? { head: true } : {});
    expect(s.can(name, { op })).toBe(s.run(name, { op }));
    return [table(), at(), s.state.parts[1]?.head === true];
  };
  test('one more, before and after, with the caret in it', () => {
    expect(after('row', 'before', caret(inCell(1, 2)))).toEqual([
      'a ¦ b ¦ c ‖  ¦  ¦  ‖ d ¦ e ¦ f ‖ g ¦ h ¦ i',
      '1,2:0',
      false,
    ]);
    expect(after('row', 'after', caret(inCell(2, 0)))[0]).toBe('a ¦ b ¦ c ‖ d ¦ e ¦ f ‖ g ¦ h ¦ i ‖  ¦  ¦ ');
    expect(after('column', 'before', caret(inCell(1, 0)))).toEqual([
      ' ¦ a ¦ b ¦ c ‖  ¦ d ¦ e ¦ f ‖  ¦ g ¦ h ¦ i',
      '1,0:0',
      false,
    ]);
    expect(after('column', 'after', caret(inCell(1, 0)))[0]).toBe('a ¦  ¦ b ¦ c ‖ d ¦  ¦ e ¦ f ‖ g ¦  ¦ h ¦ i');
  });
  test('as many as are selected', () => {
    expect(after('row', 'after', cells(1, 0, 0, 1))[0]).toBe('a ¦ b ¦ c ‖ d ¦ e ¦ f ‖  ¦  ¦  ‖  ¦  ¦  ‖ g ¦ h ¦ i');
    expect(after('column', 'before', cells(0, 1, 0, 2))[0]).toBe('a ¦  ¦  ¦ b ¦ c ‖ d ¦  ¦  ¦ e ¦ f ‖ g ¦  ¦  ¦ h ¦ i');
  });
  test('taken out, the caret goes on beside them', () => {
    expect(after('row', 'remove', caret(inCell(1, 2)))).toEqual(['a ¦ b ¦ c ‖ g ¦ h ¦ i', '1,2:0', false]);
    expect(after('row', 'remove', cells(1, 1, 2, 1))).toEqual(['a ¦ b ¦ c', '0,1:0', false]);
    expect(after('column', 'remove', cells(0, 0, 2, 1))).toEqual(['c ‖ f ‖ i', '2,0:0', false]);
    expect(after('column', 'remove', caret(inCell(0, 2)))).toEqual(['a ¦ b ‖ d ¦ e ‖ g ¦ h', '0,1:0', false]);
  });
  test('all of them: the table goes', () => {
    for (const [name, selection] of [
      ['row', cells(0, 0, 2, 0)],
      ['column', cells(1, 2, 1, 0)],
    ] as const) {
      const { s, parts, at } = play(nine, selection);
      s.run(name, { op: 'remove' });
      expect(parts()).toEqual(['paragraph above', 'paragraph below']);
      expect(at()).toBe('aaaaaa:5');
      s.run('undo');
      expect(at()).toBe(whereIs(s.state.parts, selection));
    }
  });
  test('moved, the selection goes along; not past the edge', () => {
    expect(after('row', 'back', caret(inCell(2, 1, 1)))).toEqual(['a ¦ b ¦ c ‖ g ¦ h ¦ i ‖ d ¦ e ¦ f', '1,1:1', false]);
    expect(after('row', 'on', cells(0, 0, 1, 0))).toEqual(['g ¦ h ¦ i ‖ a ¦ b ¦ c ‖ d ¦ e ¦ f', '[1,0 2,0]', false]);
    expect(after('column', 'on', caret(inCell(0, 0)))).toEqual(['b ¦ a ¦ c ‖ e ¦ d ¦ f ‖ h ¦ g ¦ i', '0,1:0', false]);
    expect(after('column', 'back', cells(0, 1, 0, 2))[0]).toBe('b ¦ c ¦ a ‖ e ¦ f ¦ d ‖ h ¦ i ¦ g');
    for (const [name, op, y, x] of [
      ['row', 'back', 0, 0],
      ['row', 'on', 2, 0],
      ['column', 'back', 0, 0],
      ['column', 'on', 0, 2],
      ['row', 'sideways', 1, 1],
    ] as const)
      expect(after(name, op, caret(inCell(y, x)))[0], `${name} ${op}`).toBe(nine);
  });
  test('Alt+Up and Down move the rows too', () => {
    const { s, table } = play(nine, caret(inCell(1, 0)));
    s.run('move', { by: 1 });
    expect(table()).toBe('a ¦ b ¦ c ‖ g ¦ h ¦ i ‖ d ¦ e ¦ f');
    expect(s.can('move', { by: 1 })).toBe(false);
  });
  test('the head is a row, not a place: moved or taken out, no other row becomes it', () => {
    expect(after('row', 'on', caret(inCell(0, 0)), true)[2]).toBe(false);
    expect(after('row', 'back', caret(inCell(1, 0)), true)[2]).toBe(false);
    expect(after('row', 'remove', caret(inCell(0, 0)), true)[2]).toBe(false);
    expect(after('row', 'on', caret(inCell(1, 0)), true)[2]).toBe(true);
    expect(after('row', 'remove', caret(inCell(1, 0)), true)[2]).toBe(true);
    expect(after('column', 'back', caret(inCell(0, 1)), true)[2]).toBe(true);
  });
  test('the head is switched on and off, from a cell and with the table selected', () => {
    for (const selection of [caret(inCell(1, 1)), cells(0, 0, 1, 1), { kind: 'part', part: 'tttttt' } as const]) {
      const { s } = play(nine, selection);
      expect(s.on('head')).toBe(false);
      s.run('head');
      expect(s.on('head')).toBe(true);
      s.run('head');
      expect(s.state.parts[1]?.head).toBeUndefined();
    }
    const { s } = play(nine, caret({ part: 'aaaaaa', at: 0 }));
    expect([s.can('head'), s.can('row', { op: 'after' }), s.can('remove')]).toEqual([false, false, false]);
  });
  test('the table is removed from inside', () => {
    const { s, parts } = play(nine, caret(inCell(1, 1)));
    s.run('remove');
    expect(parts()).toEqual(['paragraph above', 'paragraph below']);
  });
  test('a table that is all of the text leaves a line', () => {
    const { s, parts, at } = play([grid(nine)], caret(inCell(1, 1)));
    s.run('remove');
    expect(parts()).toEqual(['paragraph']);
    expect(at()).toMatch(/^\w+:0$/);
  });
});

describe('a new table', () => {
  const insert = (parts: readonly Part[], selection: TextSelection, arg: unknown = { rows: 2, columns: 3 }): Played => {
    const played = play(parts, selection);
    played.s.run('insertTable', arg);
    return played;
  };
  test('comes below the line, as deep as it is, with the caret in its first cell', () => {
    const { parts, at, table } = insert(
      [p('aaaaaa', 'one', { kind: 'number', level: 2 }), p('bbbbbb', 'two')],
      caret({ part: 'aaaaaa', at: 0 }),
    );
    expect(parts()).toEqual(['number1 one', 'table1', 'paragraph two']);
    expect(at()).toBe('0,0:0');
    expect(table()).toBe(' ¦  ¦  ‖  ¦  ¦ ');
  });
  test('takes the place of an empty paragraph, not of an empty item', () => {
    const at = caret({ part: 'aaaaaa', at: 0 });
    expect(insert([p('aaaaaa')], at).parts()).toEqual(['table']);
    expect(insert([p('aaaaaa', '', { kind: 'bullet', level: 1 })], at).parts()).toEqual(['bullet1', 'table1']);
  });
  test('has a head if it is asked for, and no size that there isn’t', () => {
    const at = caret({ part: 'aaaaaa', at: 0 });
    expect(insert([p('aaaaaa')], at, { rows: 1, columns: 1, head: true }).s.on('head')).toBe(true);
    for (const [rows, columns] of [
      [0, 1],
      [201, 1],
      [1, 0],
      [1, 13],
      [1.5, 2],
    ])
      expect(insert([p('aaaaaa')], at, { rows, columns }).parts(), `${String(rows)} × ${String(columns)}`).toEqual([
        'paragraph',
      ]);
    expect(play([p('aaaaaa')], at, { lists: true }).s.can('insertTable', { rows: 1, columns: 1 })).toBe(false);
  });
});

describe('copying and pasting in tables', () => {
  const four = 'a ¦ b ‖ c ¦ d';
  const copied = (said: string, selection: TextSelection, more: Partial<Part> = {}) =>
    sliceOf(play(said, selection, all, more).s.state)!;
  const paste = (into: Played, slice: ReturnType<typeof copied>, keep = false): Lost => {
    const lost = nothingLost();
    const change = pasteSlice(into.s.state, slice, keep, lost);
    if (change) into.s.commit(change, lost);
    return lost;
  };
  test('cells are copied as a table, with its head if that is among them; one cell as its lines', () => {
    const [table] = copied('a ¦ b ¦ c ‖ d ¦ e ¦ f', cells(1, 1, 0, 0), { head: true, level: 1 }).parts;
    expect(saidOf(table)).toBe('a ¦ b ‖ d ¦ e');
    expect(table).toMatchObject({ head: true, id: '' });
    expect(table?.level).toBeUndefined();
    expect(copied('a ¦ b ‖ d ¦ e', cells(1, 0, 1, 1), { head: true }).parts[0]?.head).toBeUndefined();
    expect(copied('a/- b ¦ c', cells(0, 0)).parts.map((x) => x.kind)).toEqual(['paragraph', 'bullet']);
    const text = copied('abc ¦ d', { kind: 'text', anchor: inCell(0, 0, 1), head: inCell(0, 0, 2) });
    expect(text).toEqual({ parts: [{ id: '', kind: 'paragraph', runs: [{ text: 'b' }] }], open: [true, true] });
  });
  test('a table fills cells to the right and down; what is missing is added', () => {
    const into = play(four, caret(inCell(1, 1)));
    paste(into, copied('1 ¦ 2 ‖ 3 ¦ - 4', cells(0, 0, 1, 1)));
    expect(into.table()).toBe('a ¦ b ¦  ‖ c ¦ 1 ¦ 2 ‖  ¦ 3 ¦ - 4');
    expect(into.at()).toBe('[1,1 2,2]');
  });
  test('a table of one cell is what stands in it, and comes between the words', () => {
    const into = play('ab ¦ c', caret(inCell(0, 0, 1)));
    paste(into, { parts: [grid('x', {}, '')], open: [false, false] });
    expect(into.table()).toBe('axb ¦ c');
  });
  test('it fills from the first selected cell, and the rest of them stays', () => {
    const into = play('a ¦ b ¦ c ‖ d ¦ e ¦ f ‖ g ¦ h ¦ i', cells(2, 2, 0, 0));
    paste(into, copied('1 ¦ 2 ‖ 3 ¦ 4', cells(0, 0, 1, 1)));
    expect(into.table()).toBe('1 ¦ 2 ¦ c ‖ 3 ¦ 4 ¦ f ‖ g ¦ h ¦ i');
  });
  test('above the limits it is cut, and that is counted', () => {
    const into = play(Array(12).fill('a').join('¦'), caret(inCell(0, 11)));
    const lost = paste(into, copied('1 ¦ 2 ¦ 3 ‖ 4 ¦ 5 ¦ 6', cells(0, 0, 1, 2)));
    expect(lost.cut).toBe(2);
    expect(into.s.state.parts[1]?.columns).toHaveLength(12);
    expect(into.s.state.parts[1]?.rows?.map((r) => r.cells[11]?.lines[0]?.runs?.[0]?.text)).toEqual(['1', '4']);
    into.table();
  });
  test('one value fills all selected cells', () => {
    const into = play(four, cells(0, 0, 1, 1));
    paste(into, copied('*x* ¦ y', cells(0, 0)));
    expect(into.table()).toBe('*x* ¦ *x* ‖ *x* ¦ *x*');
    expect(into.at()).toBe('[0,0 1,1]');
  });
  test('so does a line of words, and an address with its link', () => {
    const into = play(four, cells(0, 0, 0, 1));
    into.s.commit(pasteText(into.s.state, 'x y', nothingLost())!);
    expect(into.table()).toBe('x y ¦ x y ‖ c ¦ d');
    into.s.commit(pasteText(into.s.state, 'www.a.example', nothingLost())!);
    expect(into.s.state.parts[1]?.rows?.[0]?.cells.map((c) => c.lines[0]?.runs)).toEqual(
      Array(2).fill([{ text: 'www.a.example', link: 'https://www.a.example' }]),
    );
  });
  test('words go into the line, several lines into the cell', () => {
    const into = play(four, caret(inCell(0, 0, 1)));
    into.s.commit(pasteText(into.s.state, 'x', nothingLost())!);
    into.s.commit(pasteText(into.s.state, 'y\nz', nothingLost())!);
    into.s.run('enter');
    into.s.commit(pasteText(into.s.state, '- p\n- q', nothingLost())!);
    expect(into.table()).toBe('axy/z/- p/- q ¦ b ‖ c ¦ d');
  });
  test('a picture and an object come below the table, a heading and a table become lines', () => {
    const into = play(four, caret(inCell(0, 0, 1)), all, {});
    const parts: Part[] = [
      p('', 'words'),
      { id: '', kind: 'image', image: 'x' },
      p('', 'title', { kind: 'heading', level: 1 }),
      grid('1 ¦ 2'),
      { id: '', kind: 'demo.assets', alt: 'All', data: { type: 's' } },
    ];
    const lost = paste(into, { parts, open: [false, false] });
    expect(into.table()).toBe('a/words/title/1\t2 ¦ b ‖ c ¦ d'.replace('a/words', 'awords'));
    expect(into.parts()).toEqual(['paragraph above', 'table', 'image', 'demo.assets', 'paragraph below']);
    expect([lost.headings, lost.tables, lost.pictures]).toEqual([1, 1, 0]);
  });
  test('a picture alone: below the table, the cell stays', () => {
    const into = play(four, caret(inCell(0, 0, 1)));
    paste(into, { parts: [{ id: '', kind: 'image', image: 'x' }], open: [false, false] });
    expect(into.parts()[2]).toBe('image');
    expect(into.table()).toBe(four);
  });
  test('a whole table is cut and pasted as it was, also one of a single cell', () => {
    const into = play([grid('a'), p('bbbbbb', 'below')], { kind: 'part', part: 'tttttt' });
    const slice = sliceOf(into.s.state)!;
    into.s.run('backspace');
    into.s.select(caret({ part: 'bbbbbb', at: 5 }));
    paste(into, slice, true);
    expect(into.s.state.parts[1]?.id).toBe('tttttt');
  });
});
