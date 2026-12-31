import { describe, expect, it } from 'vitest';
import { changeOf } from '../src/lib/model/change.js';
import { nameOfKey, type Key } from '../src/lib/model/keys.js';
import { textOfRuns } from '../src/lib/model/runs.js';
import { Player } from './play.js';

const player = (...texts: string[]): Player => {
  const parts = texts.map((text, i) => ({ id: `p${String(i)}`, kind: 'paragraph', runs: text ? [{ text }] : [] }));
  const p = new Player({ v: 1, parts }, { bold: true, targets: ['role'], lists: true });
  const last = parts.at(-1);
  if (last) p.session.select(at(last.id, texts.at(-1)?.length ?? 0));
  return p;
};
const at = (part: string, n: number, to = n) =>
  ({ kind: 'text', anchor: { part, at: n }, head: { part, at: to } }) as const;
const text = (p: Player): string => p.session.state.parts.map((x) => textOfRuns(x.runs ?? [])).join('|');

describe('one undo', () => {
  it('takes back what was typed without a pause', () => {
    const p = player('a');
    p.do({ type: 'bcd' });
    p.time += 1100;
    p.do({ type: 'ef' });
    p.press('Control+z');
    expect(text(p)).toBe('abcd');
    p.press('Control+z');
    expect(text(p)).toBe('a');
    expect(p.session.history.canUndo).toBe(false);
  });

  it('takes back a sentence word by word, not all of it', () => {
    const p = player('');
    p.do({ type: 'one two three four five six' });
    p.press('Control+z');
    expect(text(p)).toBe('one two three four five ');
  });

  it('takes back the typing, not the deleting before it, and not what was typed elsewhere', () => {
    const p = player('ab', 'cd');
    p.press('Backspace');
    p.do({ type: 'x' });
    p.session.select(at('p0', 2));
    p.do({ type: 'y' });
    p.press('Control+z');
    expect(text(p)).toBe('ab|cx');
    expect(p.session.state.selection).toEqual(at('p0', 2));
    p.press('Control+z');
    expect(text(p)).toBe('ab|c');
    p.press('Control+z');
    expect(text(p)).toBe('ab|cd');
  });

  it('gives the selection back, and the look that was chosen', () => {
    const p = player('abc');
    p.session.select(at('p0', 2, 0));
    p.do({ type: 'x' });
    p.press('Control+z');
    expect(p.session.state.selection).toEqual(at('p0', 2, 0));
    p.session.select(at('p0', 3));
    p.press('Control+b');
    p.do({ type: 'x' });
    p.press('Control+z');
    expect(p.session.on('bold')).toBe(true);
  });

  it('is of the last 200 things', () => {
    const p = player('');
    for (let i = 0; i < 250; i++) p.press('Enter');
    let n = 0;
    while (p.session.run('undo')) n++;
    expect(n).toBe(200);
  });

  it('that fails leaves the text and the history as they are', () => {
    const p = player('one', 'two');
    p.do({ type: 'x' });
    // somebody else changed the text beside the history
    p.session.keep(changeOf(p.session.state).remove(1), false);
    const { state } = p.session;
    expect(() => p.session.run('undo')).toThrow(RangeError);
    expect(p.session.state).toBe(state);
    expect(p.session.can('undo')).toBe(true);
    expect(p.session.can('redo')).toBe(false);
  });

  it('can be done again until something else is done', () => {
    const p = player('a');
    p.do({ type: 'b' });
    p.press('Control+z');
    expect(p.session.can('redo')).toBe(true);
    p.press('Control+y');
    expect(text(p)).toBe('ab');
    p.press('Control+z');
    p.do({ type: 'c' });
    expect(p.session.can('redo')).toBe(false);
  });
});

describe('a place that is held', () => {
  it('goes along with what changes before it, and says when it is gone', () => {
    const p = player('one two');
    const hold = p.session.hold({ part: 'p0', at: 4 });
    p.session.select(at('p0', 0));
    p.do({ type: 'xy' });
    expect(hold.point).toEqual({ part: 'p0', at: 6 });
    p.session.select(at('p0', 3));
    p.press('Enter');
    expect(textOfRuns(p.session.state.parts[1]?.runs ?? []).slice(hold.point.at)).toBe('two');
    expect(hold.gone).toBe(false);
    p.session.select(at(hold.point.part, 0, 5));
    p.press('Backspace');
    expect(hold.gone).toBe(true);
  });

  it('is where it was again when undo brings its part back', () => {
    const p = player('one', 'two', 'three');
    const hold = p.session.hold({ part: 'p1', at: 2 });
    p.session.select(at('p0', 3));
    p.session.commit(changeOf(p.session.state).remove(1));
    expect(hold).toMatchObject({ gone: true, point: { part: 'p0', at: 3 } });
    p.press('Control+z');
    expect(hold).toMatchObject({ gone: false, point: { part: 'p1', at: 2 } });
  });
});

describe('a key', () => {
  const key = (k: string, code: string, more: Partial<Key> = {}): Key => ({
    key: k,
    code,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...more,
  });
  it('is called by its letter, a digit by where it stands', () => {
    expect(nameOfKey(key('b', 'KeyB', { ctrlKey: true }))).toBe('Mod+b');
    expect(nameOfKey(key('/', 'Digit7', { ctrlKey: true, shiftKey: true }))).toBe('Mod+Shift+7');
    // Dvorak: B stands on N; Russian: no Latin letter
    expect(nameOfKey(key('b', 'KeyN', { ctrlKey: true }))).toBe('Mod+b');
    expect(nameOfKey(key('и', 'KeyB', { ctrlKey: true }))).toBe('Mod+b');
  });
  it('is Cmd on a Mac, and AltGr types', () => {
    expect(nameOfKey(key('b', 'KeyB', { metaKey: true }), true)).toBe('Mod+b');
    expect(nameOfKey(key('b', 'KeyB', { ctrlKey: true }), true)).toBe('');
    expect(nameOfKey(key('b', 'KeyB', { metaKey: true }))).toBe('');
    expect(nameOfKey(key('}', 'Digit0', { ctrlKey: true, altKey: true }))).toBe('');
  });
});
