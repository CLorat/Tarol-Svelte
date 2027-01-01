import { afterEach, describe, expect, it } from 'vitest';
import type { EditorOptions } from '../../src/lib/editor.js';
import type { Run } from '../../src/lib/form/types.js';
import { caret } from '../../src/lib/model/point.js';
import { textOfRuns } from '../../src/lib/model/runs.js';
import { compose, keys, putRight } from './hand.js';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());
/** One line, with the caret in it. */
function open(
  runs: Run[],
  at: number,
  o: Partial<EditorOptions> = {},
): Shown & { readonly runs: () => readonly Run[] } {
  shown = show({ v: 1, parts: [{ id: 'aaaaaa', kind: 'paragraph', runs }] }, o);
  const { editor } = shown;
  editor.focus();
  editor.run('select', caret({ part: 'aaaaaa', at }));
  return { ...shown, runs: () => editor.parts()[0]?.runs ?? [] };
}
const target: Run = { target: 'role', id: 'r1' };

describe('what is composed', () => {
  it('takes the place of a target that a key selected as a word', async () => {
    for (const [runs, at, now] of [
      [[{ text: 'a ' }, target, { text: ' b' }], 3, 'a 日本 b'],
      [[target, { text: 'b' }], 1, '日本b'],
    ] as const) {
      const { runs: said, editor } = open([...runs], at);
      await keys('{Shift>}{Control>}{ArrowLeft}{/Control}{/Shift}');
      await compose(['に', 'にほ'], '日本');
      expect(said()).toEqual([{ text: now }]);
      while (editor.can('undo')) editor.run('undo');
      expect(said()).toEqual(runs);
      shown?.end();
    }
  });
  it('is the question that a target answers, also when somebody closes the question as the focus goes', async () => {
    const { editor, root, runs } = open([{ text: 'Ask ' }], 4);
    root.addEventListener('focusout', () => {
      editor.closeAsked();
    });
    await compose(['@'], '@');
    await compose(['d', 'dri']);
    expect(editor.asked()?.words).toBe('dri');
    editor.run('insertTarget', { target: 'role', id: 'r1' });
    expect(runs()).toEqual([{ text: 'Ask ' }, target]);
    expect(editor.asked()).toBeNull();
    // without a question it comes where the caret is
    editor.run('insertText', { text: ' @x' });
    editor.closeAsked();
    editor.run('insertTarget', { target: 'role', id: 'r1' });
    expect(runs()).toEqual([{ text: 'Ask ' }, target, { text: ' @x' }, target]);
  });
});

describe('a button that asks for a target', () => {
  it.each<[string, Run[], number, number, string, string | undefined]>([
    ['in an empty line', [], 0, 0, '@', ''],
    ['behind words, and right behind a letter', [{ text: 'ab' }], 2, 2, 'ab@', ''],
    ['before another one that is there', [{ text: 'a @b' }], 2, 2, 'a @@b', ''],
    ['looks for the words that are selected', [{ text: 'the driver here' }], 4, 10, 'the @driver here', 'driver'],
    ['takes the place of more than a name', [{ text: `a${'long '.repeat(20)}` }], 1, 101, 'a@', ''],
    ['and of a break', [{ text: 'one\ntwo' }], 1, 5, 'o@wo', ''],
  ])('%s', (_, runs, a, b, text, words) => {
    const { editor, runs: said } = open(runs, 0);
    editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: a }, head: { part: 'aaaaaa', at: b } });
    editor.run('ask');
    expect(said()).toEqual([{ text }]);
    expect(editor.asked()?.words).toBe(words);
    editor.run('insertTarget', { target: 'role', id: 'r1' });
    expect(said()).toContainEqual(target);
    expect(textOfRuns(said())).not.toContain(`@${words ?? ''}\ufffc`);
    expect(said().filter((r) => r.text?.includes('@'))).toHaveLength(text.includes('@@') ? 1 : 0);
  });
});

describe('a word that a keyboard puts right', () => {
  const link = 'https://example.org/';
  it('stays what it was: linked, or bold, also when nothing else was', async () => {
    for (const [before, after] of [
      [
        [{ text: 'a ' }, { text: 'see teh', link }],
        [{ text: 'a ' }, { text: 'see the ', link }],
      ],
      [[{ text: 'teh', link }], [{ text: 'the ', link }]],
      [
        [{ text: 'a ' }, { text: 'teh', bold: true }],
        [{ text: 'a ' }, { text: 'the ', bold: true }],
      ],
    ] as [Run[], Run[]][]) {
      const { runs } = open(
        before,
        before.reduce((n, r) => n + (r.text?.length ?? 0), 0),
      );
      await putRight(3, 'the ');
      expect(runs()).toEqual(after);
      shown?.end();
    }
  });
  // the two events have to come within 50 ms, which a busy machine doesn't always manage
  it('is one step: undo gives back what was typed', { retry: 3 }, async () => {
    const { runs, editor } = open([{ text: 'a ' }], 2);
    await keys('teh');
    await putRight(3, 'the ');
    await keys('x');
    expect(runs()).toEqual([{ text: 'a the x' }]);
    editor.run('undo');
    expect(runs()).toEqual([{ text: 'a the ' }]);
    editor.run('undo');
    expect(runs()).toEqual([{ text: 'a teh' }]);
    expect(editor.selection()).toEqual(caret({ part: 'aaaaaa', at: 5 }));
  });
  it('but who takes a link out letter by letter and writes on writes no link', async () => {
    const { runs } = open([{ text: 'a ' }, { text: 'see', link }], 5);
    await keys('{Backspace}{Backspace}{Backspace}');
    await keys('b');
    expect(runs()).toEqual([{ text: 'a b' }]);
  });
});

describe('a command right behind a key', () => {
  it('is for what the key selected', async () => {
    const { runs, editor, root } = open([{ text: 'one two' }], 7);
    // the browser tells of a new selection only after this task
    const text = root.querySelector('p')!.firstChild!;
    getSelection()!.setBaseAndExtent(text, 7, text, 4);
    editor.run('bold');
    expect(runs()).toEqual([{ text: 'one ' }, { text: 'two', bold: true }]);
    await Promise.resolve();
  });
});
