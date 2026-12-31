import { describe, expect, test } from 'vitest';
import type { Kinds, TextRules } from '../src/lib/form/check.js';
import type { FormattedText, Part, Run } from '../src/lib/form/types.js';
import { changeOf } from '../src/lib/model/change.js';
import { commands } from '../src/lib/model/commands.js';
import type { TextSelection } from '../src/lib/model/point.js';
import { Session } from '../src/lib/model/session.js';

const image = (id: string): Part => ({ id, kind: 'image', image: 'p1' });
const text = (id: string, words: string, more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: words ? [{ text: words }] : [],
  ...more,
});
const begin = (parts: Part[], selection: TextSelection, stored: FormattedText = { v: 1, parts }): Session => {
  const session = new Session({
    text: stored,
    rules: { images: true, lists: true, bold: true, paragraphStyles: ['note'] },
    kinds: {},
    names: {},
  });
  session.select(selection);
  return session;
};
const caret = (part: string, at: number): TextSelection => ({ kind: 'text', anchor: { part, at }, head: { part, at } });
const object = (part: string): TextSelection => ({ kind: 'part', part });

describe('Backspace and Delete with the caret beside a picture', () => {
  const pictures = [image('pppppp'), image('qqqqqq')];
  test('between two: selects the one on that side first, the next one takes it out', () => {
    for (const [name, which, left] of [
      ['backspace', 'pppppp', 'qqqqqq'],
      ['forward', 'qqqqqq', 'pppppp'],
    ] as const) {
      const s = begin(pictures, caret('pppppp', 1));
      expect(s.run(name)).toBe(true);
      expect(s.state.selection).toEqual(object(which));
      expect(s.state.parts).toEqual(pictures);
      expect(s.run(name)).toBe(true);
      expect(s.state.parts.map((p) => p.id)).toEqual([left]);
    }
  });
  test('before the first one: Delete selects it', () => {
    const s = begin(pictures, caret('pppppp', 0));
    expect(s.run('forward')).toBe(true);
    expect(s.state.selection).toEqual(object('pppppp'));
  });
  test("at the edge of the text: there is nothing on that side, so it can't be done", () => {
    expect(begin(pictures, caret('pppppp', 0)).can('backspace')).toBe(false);
    expect(begin(pictures, caret('qqqqqq', 1)).can('forward')).toBe(false);
  });
});

describe('a picture that is selected', () => {
  test('is selected as a whole when the selection goes from one side of it to the other', () => {
    const s = begin([text('aaaaaa', 'one'), image('pppppp')], caret('aaaaaa', 1));
    s.select({ kind: 'text', anchor: { part: 'pppppp', at: 1 }, head: { part: 'pppppp', at: 0 } });
    expect(s.state.selection).toEqual(object('pppppp'));
  });
  test('gets another picture, words and a width, and loses the last two again', () => {
    const s = begin([text('aaaaaa', 'one'), { ...image('pppppp'), alt: 'Hall' }], object('pppppp'));
    const now = (arg: unknown): Partial<Part> | undefined => {
      s.run('image', arg);
      return s.state.parts[1];
    };
    const bare = image('pppppp');
    expect(now({ width: 40 })).toEqual({ ...bare, alt: 'Hall', width: 40 });
    // no width that a text can have: it stays as it is
    for (const width of ['wide', 9, 101, 50.5]) expect(now({ width })).toMatchObject({ width: 40 });
    expect(now({ image: 'p2' })).toEqual({ ...bare, image: 'p2', alt: 'Hall', width: 40 });
    expect(now({ width: null })).toEqual({ ...bare, image: 'p2', alt: 'Hall' });
    expect(now({ alt: null })).toEqual({ ...bare, image: 'p2' });
    expect(now({ image: '' })).toEqual({ ...bare, image: 'p2' });
    expect(s.can('image', {})).toBe(false);
    s.select(caret('aaaaaa', 1));
    expect(s.can('image', { width: 40 })).toBe(false);
  });
});

describe('a command that has nothing to do', () => {
  const parts = [text('aaaaaa', 'one'), image('pppppp')];
  test("can't be done, and nothing can be undone after it", () => {
    for (const [name, arg] of [
      ['insertText', { text: '' }],
      ['insertText', {}],
      ['indent'],
      ['outdent'],
      ['move', { by: -1 }],
      ['move', {}],
      ['style', null],
      ['style', 'gone'],
      ['start', { at: 5 }],
      ['kind', { kind: 'paragraph' }],
      ['kind', { kind: 'nobody.knows' }],
      ['undo'],
      ['redo'],
      ['constructor'],
    ] as const) {
      const s = begin(parts, caret('aaaaaa', 0));
      expect(s.can(name, arg), name).toBe(false);
      expect(s.run(name, arg), name).toBe(false);
      expect(s.can('undo'), name).toBe(false);
    }
  });
});

describe('Enter beside and in what belongs to a picture', () => {
  test('a selected picture stays: a line begins below it, as deep as it is', () => {
    for (const name of ['enter', 'lineBreak']) {
      const deep = { ...image('pppppp'), level: 1 };
      const s = begin([text('aaaaaa', 'a', { kind: 'bullet', level: 1 }), deep], object('pppppp'));
      expect(s.run(name), name).toBe(true);
      expect(s.state.parts).toMatchObject([{ id: 'aaaaaa' }, deep, { kind: 'paragraph', level: 1, runs: [] }]);
      expect(s.state.parts).toHaveLength(3);
    }
  });
});

describe('an item that goes deeper or comes up', () => {
  const item = (id: string, kind: string, level: number): Part => text(id, id, { kind, level });
  const kinds = (parts: Part[], at: string, name: string): string[] => {
    const s = begin(parts, caret(at, 0));
    s.run(name);
    return s.state.parts.map((p) => `${p.kind} ${String(p.level ?? 0)}`);
  };
  test('becomes what the items of that list are, not those of another list above', () => {
    const list = [item('aaaaaa', 'number', 1), item('bbbbbb', 'bullet', 2), item('cccccc', 'number', 1)];
    expect(kinds(list, 'cccccc', 'indent')).toEqual(['number 1', 'bullet 2', 'bullet 2']);
    expect(kinds(list, 'bbbbbb', 'outdent')).toEqual(['number 1', 'number 1', 'number 1']);
    // under another item it is the first of its list, and stays what it is
    const other = [...list.slice(0, 2), item('dddddd', 'bullet', 1), item('cccccc', 'number', 1)];
    expect(kinds(other, 'cccccc', 'indent')).toEqual(['number 1', 'bullet 2', 'bullet 1', 'number 2']);
  });
  test('looks past what belongs to the items above', () => {
    const list = [item('aaaaaa', 'number', 1), text('pppppp', 'p', { level: 1 }), item('bbbbbb', 'bullet', 2)];
    expect(kinds(list, 'bbbbbb', 'outdent')).toEqual(['number 1', 'paragraph 1', 'number 1']);
  });
  test('a heading ends the list', () => {
    const list = [
      item('aaaaaa', 'number', 1),
      { ...item('hhhhhh', 'heading', 1) },
      item('bbbbbb', 'bullet', 1),
      item('cccccc', 'bullet', 2),
    ];
    expect(kinds(list, 'cccccc', 'outdent')).toEqual(['number 1', 'heading 1', 'bullet 1', 'bullet 1']);
  });
});

describe('what a button shows', () => {
  const parts = [text('aaaaaa', 'one', { style: 'note' }), text('bbbbbb', 'two')];
  const both: TextSelection = { kind: 'text', anchor: { part: 'aaaaaa', at: 1 }, head: { part: 'bbbbbb', at: 2 } };
  test('on, off, or only for a part of what is selected', () => {
    const s = begin(parts, both);
    expect(s.on('style', 'note')).toBe('mixed');
    expect(s.on('bold')).toBe(false);
    s.run('bold');
    expect(s.on('bold')).toBe(true);
    expect(s.state.parts[0]?.runs).toEqual([{ text: 'o' }, { text: 'ne', bold: true }]);
    s.select(caret('aaaaaa', 1));
    expect(s.on('bold')).toBe(false);
    // chosen for what comes next, and gone when the caret goes elsewhere
    s.run('bold');
    expect(s.on('bold')).toBe(true);
    s.run('select', caret('aaaaaa', 0));
    s.run('select', caret('aaaaaa', 1));
    expect(s.on('bold')).toBe(false);
    expect(s.on('style', 'note')).toBe(true);
    s.select(object('aaaaaa'));
    expect(s.on('kind', { kind: 'paragraph' })).toBe(true);
    expect(s.on('kind', { kind: 'bullet' })).toBe(false);
  });
});

describe('links, targets and own kinds', () => {
  const own: Kinds = {
    blocks: {
      'acme.box': { place: 'object' },
      'acme.sum': { place: 'object', alt: (d) => `sum ${String(Number(d['n']))}` },
    },
    inlines: { 'acme.x': { alt: (d) => `x${String(Number(d['n']))}` }, 'acme.quiet': {} },
  };
  const all: TextRules = {
    webLinks: true,
    targets: ['role'],
    blocks: ['acme.box', 'acme.sum'],
    inlines: ['acme.x', 'acme.quiet'],
  };
  const session = (parts: Part[], at: TextSelection, rules: TextRules = all): Session => {
    const s = new Session({ text: { v: 1, parts }, rules, kinds: own, names: {} });
    s.select(at);
    return s;
  };
  const range = (part: string, a: number, b: number): TextSelection => ({
    kind: 'text',
    anchor: { part, at: a },
    head: { part, at: b },
  });
  const runs = (s: Session, i = 0) => s.state.parts[i]?.runs;
  const site = 'https://example.org';
  const old: Run = { text: 'old', link: 'ftp://example.org' };

  test('an address: only one that a field takes, and never on a target', () => {
    const line = text('aaaaaa', '', { runs: [{ text: 'see ' }, { target: 'role', id: 'r1' }] });
    const s = session([line], range('aaaaaa', 0, 5));
    // eslint-disable-next-line no-script-url -- it must be refused
    for (const no of [undefined, 5, '', 'example', 'javascript:alert(1)']) expect(s.can('link', no)).toBe(false);
    expect(s.run('link', site)).toBe(true);
    expect(runs(s)).toEqual([
      { text: 'see ', link: site },
      { target: 'role', id: 'r1' },
    ]);
    expect(s.on('link')).toBe(true);
    expect(s.on('link', 'https://other.example')).toBe(false);
    // the same once more is nothing
    expect(s.can('link', site)).toBe(false);
    expect(s.run('link', null)).toBe(true);
    expect(runs(s)).toEqual(line.runs);
    expect(s.can('link', null)).toBe(false);
  });
  test('an address where the field has none: what is there may go, nothing may come', () => {
    const s = session([text('aaaaaa', '', { runs: [old, { text: ' new' }] })], range('aaaaaa', 4, 7), {});
    expect(s.can('link', site)).toBe(false);
    s.select(caret('aaaaaa', 1));
    expect(s.run('link', null)).toBe(true);
    expect(runs(s)).toEqual([{ text: 'old new' }]);
  });
  test('a target: of a kind that the field has, or the one that the stored part has', () => {
    const s = session([text('aaaaaa', '', { runs: [{ target: 'asset', id: 'a1' }] })], caret('aaaaaa', 0));
    for (const no of [{}, { target: 'role' }, { id: 'r1' }, { target: 'asset', id: 'a2' }])
      expect(s.can('insertTarget', no), JSON.stringify(no)).toBe(false);
    expect(s.can('insertTarget', { target: 'asset', id: 'a1' })).toBe(true);
    expect(s.run('insertTarget', { target: 'role', id: 'r1' })).toBe(true);
    expect(runs(s)?.[0]).toEqual({ target: 'role', id: 'r1' });
  });
  test('an own sign says itself in words, or the caller does; without words it is not put in', () => {
    const s = session([text('aaaaaa', '')], caret('aaaaaa', 0));
    expect(s.can('insertInline', { kind: 'acme.gone' })).toBe(false);
    expect(s.can('insertInline', { kind: 'acme.quiet' })).toBe(false);
    expect(s.can('insertInline', { kind: 'acme.quiet', alt: 'q' })).toBe(true);
    expect(s.run('insertInline', { kind: 'acme.x', data: { n: 1 }, alt: 'not this' })).toBe(true);
    expect(runs(s)).toEqual([{ inline: 'acme.x', data: { n: 1 }, alt: 'x1' }]);
    expect(s.run('data', { part: 'aaaaaa', at: 0, data: { n: 2 } })).toBe(true);
    expect(runs(s)).toEqual([{ inline: 'acme.x', data: { n: 2 }, alt: 'x2' }]);
    for (const no of [
      { part: 'aaaaaa', at: 1, data: {} },
      { part: 'zzzzzz', data: {} },
      { part: 'aaaaaa', at: 0 },
    ])
      expect(s.can('data', no), JSON.stringify(no)).toBe(false);
  });
  test('an own object takes the place of an empty paragraph, stands below a line with words, and is selected', () => {
    const s = session([text('aaaaaa', '')], caret('aaaaaa', 0));
    expect(s.can('insertBlock', { kind: 'acme.box' })).toBe(false);
    expect(s.run('insertBlock', { kind: 'acme.box', alt: 'a box' })).toBe(true);
    const [box] = s.state.parts;
    expect(s.state.parts).toEqual([{ id: box?.id, kind: 'acme.box', alt: 'a box' }]);
    expect(s.state.selection).toEqual(object(box?.id ?? ''));
    expect(s.run('data', { part: box?.id, data: { n: 1 } })).toBe(true);
    expect(s.state.parts[0]).toMatchObject({ data: { n: 1 }, alt: 'a box' });

    const item = text('bbbbbb', 'step', { kind: 'bullet', level: 1 });
    const below = session([item], caret('bbbbbb', 2), { ...all, lists: true });
    expect(below.run('insertBlock', { kind: 'acme.sum', data: { n: 3 } })).toBe(true);
    // it belongs to the item it was put in at
    expect(below.state.parts).toMatchObject([item, { kind: 'acme.sum', level: 1, alt: 'sum 3', data: { n: 3 } }]);
    expect(session([item], caret('bbbbbb', 2), {}).can('insertBlock', { kind: 'acme.sum' })).toBe(false);
  });
});

describe('whether a button can be pressed', () => {
  const lines = Array.from({ length: 50 }, (_, i) => text(`line${String(i).padStart(2, '0')}`, 'words'));
  const rules: TextRules = { bold: true, italic: true, lists: true, webLinks: true, paragraphStyles: ['note'] };

  test('is known at the first line that would change, not after all of them', () => {
    for (const [name, arg] of [
      ['bold'],
      ['kind', { kind: 'bullet' }],
      ['style', 'note'],
      ['link', 'https://a.example'],
    ] as [string, unknown?][]) {
      const s = new Session({ text: { v: 1, parts: lines }, rules });
      s.run('selectAll');
      expect(commands[name]?.run(s.state, arg, true)?.steps.length, name).toBe(1);
      expect(commands[name]?.run(s.state, arg)?.steps.length, name).toBe(50);
    }
  });

  test('is asked of all lines when the field takes back what the first one got', () => {
    const heading = { level: 1, kind: 'heading' };
    const s = new Session({
      text: { v: 1, parts: lines },
      rules,
      commands: {
        both: {
          run(state, _, asking) {
            const change = changeOf(state).set('line00', heading);
            return asking ? change : change.set('line01', { kind: 'bullet', level: 1 });
          },
        },
        none: { run: (state) => changeOf(state).set('line00', heading) },
      },
    });
    expect([s.can('both'), s.can('none')]).toEqual([true, false]);
    expect([s.run('both'), s.run('none')]).toEqual([true, false]);
  });
});
