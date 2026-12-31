import { describe, expect, test } from 'vitest';
import { drop, isWhole, type Spot } from '../src/lib/clipboard/drag.js';
import { sliceOf, type Slice } from '../src/lib/clipboard/slice.js';
import { check, type TextRules } from '../src/lib/form/check.js';
import type { Part, Run } from '../src/lib/form/types.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import type { Point, TextSelection } from '../src/lib/model/point.js';
import { Session } from '../src/lib/model/session.js';
import { demo } from './demo.js';
import { grid, inCell, saidOf } from './grid.js';

const rules: TextRules = { headings: [1], lists: true, tables: true, images: true, bold: true };
const kinds = { p: 'paragraph', h: 'heading', '#': 'number', '-': 'bullet', img: 'image' } as const;
/** Parts in a few signs: `#2 words`, `img1`, and a table by its cells. The first is `aaaaa0`. */
const parse = (text: string): Part[] =>
  text.split('\n').map((line, i): Part => {
    const id = `aaaaa${String(i)}`;
    if (line.startsWith('tab ')) return { ...grid(line.slice(4)), id };
    const [, sign = '', level, words = ''] = /^(p|h|#|-|img)(\d?) ?(.*)$/.exec(line) ?? [];
    const kind = kinds[sign as keyof typeof kinds];
    const runs: Run[] = words ? [{ text: words }] : [];
    if (kind === 'heading') return { id, kind, level: 1, runs };
    const deep = Number(level) || (sign === '#' || sign === '-' ? 1 : 0);
    return { id, kind, ...(deep ? { level: deep } : {}), ...(kind === 'image' ? { image: `pic${words}` } : { runs }) };
  });
const print = (parts: readonly Part[]): string =>
  parts
    .map((p) => {
      if (p.rows) return `tab ${saidOf(p)}`;
      const sign = Object.entries(kinds).find(([, kind]) => kind === p.kind)?.[0] ?? '?';
      const [items, heads] = [sign === '#' || sign === '-', sign === 'h'];
      const level = heads || (items && p.level === 1) ? '' : String(p.level ?? '');
      const words = p.runs ? p.runs.map((r) => r.text).join('') : (p.image ?? '').slice(3);
      return `${sign}${level} ${words}`.trim();
    })
    .join('\n');

/** From one letter to another one, by the numbers of the parts. */
const from = (part: number, at: number, to: number, end: number): TextSelection => ({
  kind: 'text',
  anchor: { part: `aaaaa${String(part)}`, at },
  head: { part: `aaaaa${String(to)}`, at: end },
});
const object = (part: number): TextSelection => ({ kind: 'part', part: `aaaaa${String(part)}` });
const above = (part: number): Spot => ({ part: `aaaaa${String(part)}`, above: true, instead: false });
const below = (part: number): Spot => ({ ...above(part), above: false });
/** A letter in a cell of the table that is this part. */
const cell = (part: number, y: number, x: number, letter: number, line = 0): Point => ({
  ...inCell(y, x, letter, line),
  part: `aaaaa${String(part)}`,
});
const at = (part: number, letter: number): Spot => ({ part: `aaaaa${String(part)}`, at: letter });

/** Drags what is selected to a place. What comes of it can be saved, and one undo takes it back. */
function dragged(text: string, selection: TextSelection, to: Spot, how: 'move' | 'copy' = 'move'): string {
  const parts = parse(text);
  const s = new Session({ text: { v: 1, parts }, rules, kinds: demo, names: {}, now: () => 0 });
  expect(print(parts)).toBe(text);
  s.select(selection);
  const slice = sliceOf(s.state);
  if (!slice) throw new Error('nothing is selected');
  const change = drop(s.state, slice, to, how, nothingLost());
  if (change) s.commit(change);
  const now = print(s.state.parts);
  expect(check(rules, s.stored(), { stored: { v: 1, parts }, kinds: demo })).toEqual([]);
  expect(s.run('undo')).toBe(change !== undefined && change.steps.length > 0);
  expect(print(s.state.parts)).toBe(text);
  expect(s.state.selection).toEqual(selection);
  return now;
}

describe('an object is dragged', () => {
  test.each<[string, string, number, Spot, string]>([
    ['down, below a paragraph', 'img1x\np one\np two', 0, below(1), ''],
    ['up, above a paragraph', 'p one\np two\nimg x', 2, above(0), 'img x\np one\np two'],
    ['into a step', 'img x\n# one\n# two', 0, below(1), '# one\nimg1 x\n# two'],
    ['between two steps, seen from the lower one', 'img x\n# one\n# two', 0, above(2), '# one\nimg1 x\n# two'],
    ['into a deeper item', 'img x\n# one\n-2 two', 0, below(2), '# one\n-2 two\nimg2 x'],
    ['above a deeper item: into the one above it', 'img x\n# one\n-2 two', 0, above(2), '# one\nimg1 x\n-2 two'],
    ['above the first step: into none', 'p a\nimg x\np b\n# one', 1, above(3), 'p a\np b\nimg x\n# one'],
    ['behind the last step', 'img x\n# one\n# two', 0, below(2), '# one\n# two\nimg1 x'],
    ['out of its step', 'h one\n# two\nimg1 x', 2, above(0), 'img x\nh one\n# two'],
    ['out of its step to the paragraph behind it', '# two\nimg1 x\np a', 1, above(2), '# two\nimg x\np a'],
    ['onto its own place', 'p one\nimg x\np two', 1, below(0), 'p one\nimg x\np two'],
    ['onto its own place, seen from below', 'p one\nimg x\np two', 1, above(2), 'p one\nimg x\np two'],
    ['onto itself', 'p one\nimg x\np two', 1, below(1), 'p one\nimg x\np two'],
    ['below a table', 'img x\ntab a ¦ b\np c', 0, below(1), 'tab a ¦ b\nimg x\np c'],
  ])('%s', (_, text, part, to, now) => {
    if (now) expect(dragged(text, object(part), to)).toBe(now);
  });
  test('and copied', () => {
    expect(dragged('p a\nimg x\n# b', object(1), below(2), 'copy')).toBe('p a\nimg x\n# b\nimg1 x');
    expect(dragged('p a\nimg x\np b', object(1), below(1), 'copy')).toBe('p a\nimg x\nimg x\np b');
  });
  test('a whole table', () => {
    const table = object(0);
    expect(dragged('tab a ¦ b\np c', table, below(1))).toBe('p c\ntab a ¦ b');
  });
});

describe('several lines are dragged', () => {
  test('whole, with what is under them, as deep as it is there', () => {
    const text = '# a\n-2 b\n# c\n-2 d\n-3 e';
    expect(dragged(text, from(0, 0, 1, 1), below(2))).toBe('# c\n# a\n-2 b\n-2 d\n-3 e');
    expect(dragged(text, from(0, 0, 1, 1), below(4))).toBe('# c\n-2 d\n-3 e\n#3 a\n-4 b');
    expect(dragged(text, from(3, 0, 4, 1), above(0))).toBe('- d\n-2 e\n# a\n-2 b\n# c');
  });
  test('onto one of them: nothing', () => {
    expect(dragged('p a\np b\np c', from(0, 0, 1, 1), below(0))).toBe('p a\np b\np c');
    expect(dragged('p a\np b\np c', from(0, 0, 1, 1), above(1))).toBe('p a\np b\np c');
  });
  test('and copied, with ids of their own', () => {
    expect(dragged('p a\np b\np c', from(0, 0, 1, 1), below(2), 'copy')).toBe('p a\np b\np c\np a\np b');
  });
});

describe('words are dragged', () => {
  test.each<[string, string, TextSelection, Spot, string]>([
    ['within their line, back', 'p one two', from(0, 4, 0, 7), at(0, 0), 'p twoone'],
    ['within their line, on', 'p one two', from(0, 0, 0, 4), at(0, 7), 'p twoone'],
    ['into another paragraph', 'p a one\np two', from(0, 2, 0, 5), at(1, 3), 'p a\np twoone'],
    ['out of several lines', 'p ab\np cd\np two', from(0, 1, 1, 1), at(2, 1), 'p ad\np tb\np cwo'],
    ['out of several lines to the end of the last of them', 'p ab\np cd', from(0, 1, 1, 1), at(1, 2), 'p adb\np c'],
    ['onto their own place', 'p one two', from(0, 1, 0, 3), at(0, 2), 'p one two'],
    ['to their own end', 'p one two', from(0, 1, 0, 3), at(0, 3), 'p one two'],
    ['to their own start, selected backwards', 'p one two', from(0, 3, 0, 1), at(0, 1), 'p one two'],
    ['into a cell', 'p a one\ntab x ¦ y', from(0, 2, 0, 5), cell(1, 0, 0, 1), 'p a\ntab xone ¦ y'],
  ])('%s', (_, text, selection, to, now) => {
    expect(dragged(text, selection, to).replace(/ +$/gm, '')).toBe(now);
  });
  test('from a cell to another place of it, to another cell, and out of the table', () => {
    const words = (a: number, b: number): TextSelection => ({
      kind: 'text',
      anchor: cell(0, 0, 0, a, 0),
      head: cell(0, 0, 0, b, 0),
    });
    const text = 'tab one/two ¦ x\np y';
    expect(dragged(text, words(0, 2), cell(0, 0, 0, 3))).toBe('tab eon/two ¦ x\np y');
    expect(dragged(text, words(0, 2), cell(0, 0, 1, 0))).toBe('tab e/two ¦ onx\np y');
    expect(dragged(text, words(0, 2), at(1, 1))).toBe('tab e/two ¦ x\np yon');
    expect(dragged(text, words(0, 2), cell(0, 0, 0, 1))).toBe(text);
    // the same letters of another line are another place
    expect(dragged(text, words(0, 2), cell(0, 0, 0, 1, 1))).toBe('tab e/tonwo ¦ x\np y');
  });
  test('and copied, also into themselves', () => {
    expect(dragged('p one', from(0, 0, 0, 2), at(0, 3), 'copy')).toBe('p oneon');
    expect(dragged('p one', from(0, 0, 0, 2), at(0, 1), 'copy')).toBe('p oonne');
  });
  test('what is not whole goes between letters', () => {
    const p: Part = { id: '', kind: 'paragraph', runs: [{ text: 'a' }] };
    const image: Part = { id: '', kind: 'image', image: 'pic1' };
    const whole = (parts: Part[], ...open: [boolean, boolean]): boolean => isWhole({ parts, open } satisfies Slice);
    expect(whole([p], false, false)).toBe(false);
    expect(whole([p, p], false, false)).toBe(true);
    expect(whole([p, p], true, false)).toBe(false);
    expect(whole([p, p], false, true)).toBe(false);
    expect(whole([image], false, false)).toBe(true);
    expect(whole([], false, false)).toBe(false);
  });
});
