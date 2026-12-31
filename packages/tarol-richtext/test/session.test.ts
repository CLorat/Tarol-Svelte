import { describe, expect, test } from 'vitest';
import { check, type TextRules } from '../src/lib/form/check.js';
import type { FormattedText, Part } from '../src/lib/form/types.js';
import { plain } from '../src/lib/form/words.js';
import type { Lost } from '../src/lib/model/allowed.js';
import { caret } from '../src/lib/model/point.js';
import { Session, type SessionOptions } from '../src/lib/model/session.js';

const line = (id: string, words: string, more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: words ? [{ text: words }] : [],
  ...more,
});
const texts = (...parts: Part[]): FormattedText => ({ v: 1, parts });

let clock = 0;
const begin = (text: FormattedText, rules: TextRules = { lists: true }, more: Partial<SessionOptions> = {}): Session =>
  new Session({ text, rules, now: () => clock, ...more });
const type = (s: Session, words: string): void => {
  for (const sign of words) {
    clock += 50;
    s.run('insertText', { text: sign });
  }
};
const words = (s: Session): string => plain(s.state);

describe('what one undo takes back', () => {
  test('letters typed in one go, until a pause, another place or another sort of change', () => {
    const s = begin(texts(line('aaaaaa', ''), line('bbbbbb', '')));
    type(s, 'ab');
    clock += 5_000;
    type(s, 'cd');
    s.select(caret({ part: 'bbbbbb', at: 0 }));
    type(s, 'ef');
    s.run('backspace');
    const seen = [words(s)];
    while (s.run('undo')) seen.push(words(s));
    expect(seen).toEqual(['abcd\ne', 'abcd\nef', 'abcd', 'ab', '']);
  });
  test('letters that come slowly are one change, as long as no pause is long', () => {
    const s = begin(texts(line('aaaaaa', '')));
    for (const sign of 'abcd') {
      clock += 600;
      s.run('insertText', { text: sign });
    }
    s.run('undo');
    expect(words(s)).toBe('');
  });
  test('a word that is composed, however long it takes; and long typing in pieces of words', () => {
    const s = begin(texts(line('aaaaaa', '')));
    for (const sign of 'abc') {
      clock += 5_000;
      s.run('insertText', { text: sign }, 'compose');
    }
    s.history.close();
    s.run('insertText', { text: 'd' }, 'compose');
    s.run('undo');
    expect(words(s)).toBe('abc');
    s.run('undo');
    expect(words(s)).toBe('');
    type(s, 'one two three four five six seven');
    s.run('undo');
    expect(words(s)).toBe('one two three four five ');
  });
  test('moving the caret away and back begins anew', () => {
    const s = begin(texts(line('aaaaaa', ''), line('bbbbbb', '')));
    type(s, 'ab');
    s.select(caret({ part: 'aaaaaa', at: 0 }));
    s.select(caret({ part: 'aaaaaa', at: 1 }));
    type(s, 'x');
    s.run('undo');
    expect(words(s)).toBe('ab');
  });
  test('typing after a redo is a change of its own', () => {
    const s = begin(texts(line('aaaaaa', '')));
    type(s, 'ab');
    s.run('undo');
    s.run('redo');
    type(s, 'c');
    expect(s.can('redo')).toBe(false);
    s.run('undo');
    expect(words(s)).toBe('ab');
  });
});

describe('another text, and the one that was saved', () => {
  test('load: nothing of the old text is left, and what was held is gone', () => {
    const s = begin(texts(line('aaaaaa', 'old')));
    const held = s.hold({ part: 'aaaaaa', at: 2 });
    type(s, 'x');
    s.run('undo');
    s.load(texts(line('bbbbbb', 'new')));
    expect([s.can('undo'), s.can('redo'), words(s)]).toEqual([false, false, 'new']);
    expect(held).toMatchObject({ gone: true, point: { part: 'bbbbbb', at: 0 } });
  });
  test('saved: what the text has now may stay from here on, and undo goes on', () => {
    const s = begin(texts(line('aaaaaa', '')), { bold: true });
    s.run('bold');
    type(s, 'x');
    const now = s.stored();
    s.rules({});
    s.saved(now);
    expect(s.last).toEqual(now);
    type(s, 'y');
    expect(s.state.parts[0]?.runs).toEqual([{ text: 'xy', bold: true }]);
    expect(s.can('undo')).toBe(true);
  });
});

describe('undo after the text was saved', () => {
  const demoOld: Part = { id: 'bbbbbb', kind: 'later.block', alt: 'New' };
  test('brings nothing back that the field no longer allows: the text could not be saved again', () => {
    const lost: Lost[] = [];
    const s = begin(
      texts(line('aaaaaa', '', { runs: [{ text: 'bold', bold: true }] }), demoOld),
      {},
      { onLost: (l) => lost.push(l) },
    );
    const whole = s.stored();
    s.select({ kind: 'text', anchor: { part: 'aaaaaa', at: 0 }, head: { part: 'aaaaaa', at: 4 } });
    s.run('bold');
    s.select({ kind: 'part', part: 'bbbbbb' });
    s.run('backspace');
    s.saved(s.stored());
    const end = s.stored();
    expect(s.run('undo')).toBe(true);
    expect(plain(s.state)).toBe('bold');
    expect(lost.map((l) => l.newer)).toEqual([1]);
    s.run('undo');
    expect(s.state.parts[0]?.runs).toEqual([{ text: 'bold' }]);
    expect(check({}, s.stored(), { stored: s.last })).toEqual([]);
    // what was put right isn't in the way of the rest
    expect(s.run('redo') && s.run('redo')).toBe(true);
    expect(s.stored()).toEqual(end);
    // and if the first text is stored again, it comes back whole
    s.saved(whole);
    s.run('undo');
    s.run('undo');
    expect(s.stored()).toEqual(whole);
  });
  test('and something new after it goes on from what is there', () => {
    const s = begin(texts(line('aaaaaa', '', { runs: [{ text: 'bold', bold: true }] })), {});
    s.select({ kind: 'text', anchor: { part: 'aaaaaa', at: 0 }, head: { part: 'aaaaaa', at: 4 } });
    s.run('bold');
    s.saved(s.stored());
    s.run('undo');
    s.select(caret({ part: 'aaaaaa', at: 4 }));
    type(s, 'er');
    expect(words(s)).toBe('bolder');
    s.run('undo');
    expect(words(s)).toBe('bold');
    expect(check({}, s.stored(), { stored: s.last })).toEqual([]);
    s.run('redo');
    expect(words(s)).toBe('bolder');
  });
});

describe('a text that nobody may change here', () => {
  const each: [string, () => Session][] = [
    [
      'read only',
      () => {
        const s = begin(texts(line('aaaaaa', 'one')));
        type(s, 'x');
        s.readOnly = true;
        return s;
      },
    ],
    ['of another version', () => begin({ v: 2, parts: [], blocks: ['?'] } as unknown as FormattedText)],
  ];
  for (const [name, make] of each)
    test(name, () => {
      const s = make();
      const was = s.stored();
      for (const command of ['insertText', 'undo', 'redo', 'enter', 'kind', 'bold']) {
        const arg = { text: 'y', kind: 'bullet' };
        expect(s.can(command, arg), command).toBe(false);
        expect(s.run(command, arg), command).toBe(false);
        expect(s.make(command, arg, s.state), command).toBeUndefined();
      }
      expect(s.run('selectAll')).toBe(true);
      expect(s.stored()).toEqual(was);
    });
});

describe('signs that a blank turns into something', () => {
  const after = (signs: string, rules: TextRules = { lists: true, headings: [1, 2] }): Part | undefined => {
    const s = begin(texts(line('aaaaaa', `${signs} `)), rules, {
      commands: { ...{ shout: { run: (state) => s.make('insertText', { text: '!' }, state) } } },
      inputRules: [
        { at: /^!$/, run: 'shout' },
        { at: /^\?$/, run: 'nobody' },
      ],
    });
    s.select(caret({ part: 'aaaaaa', at: signs.length + 1 }));
    return s.afterTyped(' ') ? s.state.parts[0] : undefined;
  };
  test('a list, a heading, a number', () => {
    expect(after('-')).toEqual({ id: 'aaaaaa', kind: 'bullet', level: 1, runs: [] });
    expect(after('##')).toMatchObject({ kind: 'heading', level: 2 });
    expect(after('1.')).toEqual({ id: 'aaaaaa', kind: 'number', level: 1, runs: [] });
    expect(after('7.')).toMatchObject({ kind: 'number', start: 7 });
    expect(after('!')).toMatchObject({ kind: 'paragraph', runs: [{ text: '!' }] });
  });
  test('nothing for what is no sign, or not allowed', () => {
    for (const no of ['0.', '12345.', '1', '-a', '?', '###', '####', '']) expect(after(no), no).toBeUndefined();
    expect(after('-', {})).toBeUndefined();
  });
});
