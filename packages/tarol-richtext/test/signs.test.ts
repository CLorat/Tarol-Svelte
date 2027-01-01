import { describe, expect, it } from 'vitest';
import { readSigns } from '../src/lib/clipboard/signs.js';
import { pasteSlice, pasteText } from '../src/lib/clipboard/slice.js';
import type { Part } from '../src/lib/form/types.js';
import { plain } from '../src/lib/form/words.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { Session } from '../src/lib/model/session.js';
import { demo } from './demo.js';

const part = (id: string, kind: string, text: string, more: Partial<Part> = {}): Part => ({
  id,
  kind,
  runs: text ? [{ text }] : [],
  ...more,
});
/** What a paste makes of a text of one line, with the caret at its end. */
const paste = (
  text: string,
  here = part('a', 'paragraph', ''),
  lists = true,
  above: readonly Part[] = [],
): readonly Part[] => {
  const s = new Session({ text: { v: 1, parts: [...above, here] }, rules: { lists }, kinds: demo });
  const at = here.runs?.[0]?.text?.length ?? 0;
  s.select({ kind: 'text', anchor: { part: 'a', at }, head: { part: 'a', at } });
  const change = pasteText(s.state, text, nothingLost());
  if (change) s.commit(change);
  return s.state.parts;
};
const short = (parts: readonly Part[]): string[] =>
  parts.map(
    (p) => `${p.kind}${String(p.level ?? '')}${p.start ? `@${String(p.start)}` : ''} ${p.runs?.[0]?.text ?? ''}`,
  );

describe('plain text with the signs of a list', () => {
  it('is a list again after a keyboard brought it back as words', () => {
    // as it came from a phone
    const text = '1. Close the gate\n   - the lamp is red\n- nobody stands behind it\n1. Lift the \n2. ';
    const parts = paste(text);
    expect(short(parts)).toEqual([
      'number1 Close the gate',
      'bullet2 the lamp is red',
      'bullet1 nobody stands behind it',
      'number1 Lift the ',
      'number1 ',
    ]);
    expect(plain({ parts })).toBe(text);
  });
  it('keeps every sort of text that this editor writes as words', () => {
    const parts = [
      part('a', 'paragraph', 'First'),
      part('b', 'number', 'one', { level: 1, start: 4 }),
      part('c', 'paragraph', 'belongs to it', { level: 1 }),
      part('d', 'number', 'two', { level: 1 }),
      part('e', 'number', 'deeper', { level: 2 }),
      part('f', 'bullet', 'deepest', { level: 3 }),
      part('g', 'number', 'three', { level: 1 }),
      part('h', 'paragraph', 'Last'),
    ];
    expect(short(paste(plain({ parts })))).toEqual(short(parts));
  });
  it('knows the signs of Word and of a mail', () => {
    expect(short(paste('•\tone\n    ◦\ttwo\n\t\t▪\tthree\n•\tfour'))).toEqual([
      'bullet1 one',
      'bullet2 two',
      'bullet3 three',
      'bullet1 four',
    ]);
    expect(short(paste('1. one\n\n2. two\n\nEnd'))).toEqual([
      'number1 one',
      'number1 two',
      'paragraph ',
      'paragraph End',
    ]);
  });
  it('knows the signs that people type: brackets, letters, dashes', () => {
    expect(short(paste('1) one\n2) two\n– x\n– y'))).toEqual(['number1 one', 'number1 two', 'bullet1 x', 'bullet1 y']);
    // letters count what stands under a number, also where nobody set them in
    expect(short(paste('1) one\na) x\nb) y\n2) two'))).toEqual([
      'number1 one',
      'number2 x',
      'number2 y',
      'number1 two',
    ]);
    expect(short(paste('a) x\nb) y'))).toEqual(['number1 x', 'number1 y']);
    expect(short(paste('z) x\nsee c) y'))).toEqual(['paragraph z) x', 'paragraph see c) y']);
  });
  it('of many lines is read in the time of its length', () => {
    const lines = (n: number): string => Array.from({ length: n }, (_, i) => `${String((i * 7) % 9000)}. x`).join('\n');
    const timeOf = (n: number): number => {
      const text = lines(n);
      const from = performance.now();
      readSigns(text.split('\n'));
      return performance.now() - from;
    };
    timeOf(2000);
    // each line beside each other would take a hundred times as long
    expect(timeOf(40_000)).toBeLessThan(Math.max(50, timeOf(4000)) * 30);
  });
  it('takes the last sign without its blank, which a keyboard took away', () => {
    expect(short(paste('1. one\n2.'))).toEqual(['number1 one', 'number1 ']);
    expect(short(paste('- one\n-'))).toEqual(['bullet1 one', 'bullet1 ']);
  });
  it('leaves what only looks like one', () => {
    for (const text of [
      'Until\n31. December',
      '-5 degrees\n-6 degrees',
      '1.5 t\n2.5 t',
      '---\nx',
      '0. x\ny',
      '12345. x\ny',
    ])
      expect(short(paste(text))).toEqual(text.split('\n').map((l) => `paragraph ${l}`));
  });
  it('goes on from the level of the item it comes to', () => {
    const into = (text: string): string[] => {
      const above = part('u', 'bullet', 'above', { level: 1 });
      return short(paste('- x\n   - y\n- z', part('a', 'number', text, { level: 2 }), true, [above])).slice(1);
    };
    expect(into('')).toEqual(['bullet2 x', 'bullet3 y', 'bullet2 z']);
    const html = { parts: [part('', 'bullet', 'x', { level: 1 }), part('', 'bullet', 'y', { level: 2 })] };
    const s = new Session({
      text: { v: 1, parts: [part('u', 'number', 'u', { level: 1 }), part('a', 'number', '', { level: 2 })] },
      rules: { lists: true },
    });
    s.select({ kind: 'text', anchor: { part: 'a', at: 0 }, head: { part: 'a', at: 0 } });
    const change = pasteSlice(s.state, { ...html, open: [false, false] }, false, nothingLost());
    if (change) s.commit(change);
    expect(short(s.state.parts)).toEqual(['number1 u', 'bullet2 x', 'bullet3 y']);
    expect(into('on')).toEqual(['number2 onx', 'bullet3 y', 'bullet2 z']);
  });
  it('is no deeper than a list can be', () => {
    const deep = [0, 1, 2, 3, 4, 5].map((n) => `${'  '.repeat(n)}- x`).join('\n');
    expect(paste(deep).map((p) => p.level)).toEqual([1, 2, 3, 4, 4, 4]);
  });
  it('keeps its signs in a field without lists', () => {
    expect(short(paste('1. x\n2. y', undefined, false))).toEqual(['paragraph 1. x', 'paragraph 2. y']);
  });
});
