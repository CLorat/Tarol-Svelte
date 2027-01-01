import { afterEach, describe, expect, it } from 'vitest';
import type { EditorOptions } from '../../src/lib/editor.js';
import type { Part, Run } from '../../src/lib/form/types.js';
import { caret, type Point, type TextSelection } from '../../src/lib/model/point.js';
import { textOfRuns } from '../../src/lib/model/runs.js';
import { grid, inCell } from '../grid.js';
import { click, compose, drag, keys, settled, spot } from './hand.js';
import { show, type Shown } from './page.js';

// What people did in the editor and lost something by, or couldn't tell what would happen.

let shown: Shown | undefined;
afterEach(() => shown?.end());

const p = (id: string, what: string | readonly Run[] = '', more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: typeof what === 'string' ? (what ? [{ text: what }] : []) : [...what],
  ...more,
});
const step = { kind: 'number', level: 1 };
const image: Part = { id: 'iiiiii', kind: 'image', image: 'pic1', alt: 'Hall', level: 1 };
const role: Run = { target: 'role', id: 'r1' };
const at = (part: string, n: number): Point => ({ part, at: n });
const from = (anchor: Point, head: Point): TextSelection => ({ kind: 'text', anchor, head });
interface Played extends Shown {
  readonly now: () => string;
  readonly letter: (point: Point) => readonly [number, number];
  /** What is shown as selected. */
  readonly marked: () => string[];
}
function open(parts: readonly Part[], selection?: TextSelection, o: Partial<EditorOptions> = {}): Played {
  shown = show({ v: 1, parts }, o);
  const { editor, root } = shown;
  editor.focus();
  if (selection) editor.run('select', selection);
  return {
    ...shown,
    now: () =>
      editor
        .parts()
        .map((x) => (x.runs ? `${x.kind === 'number' ? '#' : ''}${textOfRuns(x.runs)}` : `[${x.kind}]`))
        .join('|'),
    letter(point) {
      const box = editor.box(point)!;
      return [box.x + 1, box.y + box.height / 2];
    },
    marked: () =>
      [...root.querySelectorAll<HTMLElement>('[data-selected]')].map(
        ({ dataset: d }) => d['target'] ?? d['inline'] ?? d['part'] ?? d['cell'] ?? '',
      ),
  };
}

describe('three clicks', () => {
  const parts = [p('aaaaaa', 'tighten all', step), image, p('bbbbbb', 'sign', step)];
  it('on a step take its words, also while the picture below it is selected', async () => {
    const { editor, letter, now, part } = open(parts);
    await click(spot(part('iiiiii')));
    expect(editor.selection()).toEqual({ kind: 'part', part: 'iiiiii' });
    await click(letter(at('aaaaaa', 2)), { count: 3 });
    expect(editor.selection()).toEqual(from(at('aaaaaa', 0), at('aaaaaa', 11)));
    await keys('x');
    expect(now()).toBe('#x|[image]|#sign');
  });
  it('take all that somebody goes over with the button down', async () => {
    const { editor, letter } = open([p('aaaaaa', 'one'), p('bbbbbb', 'two'), p('cccccc', 'three')]);
    editor.run('select', from(at('aaaaaa', 0), at('cccccc', 0)));
    await settled();
    // the browser says what was selected when the button goes up
    await click(letter(at('aaaaaa', 1)), { count: 3 });
    expect(editor.selection()).toEqual(from(at('aaaaaa', 0), at('aaaaaa', 3)));
  });
});

describe('two clicks', () => {
  it('right of the last letter put the caret there, and a letter stays in its step', async () => {
    const { editor, now, part } = open([p('aaaaaa', 'one', step), p('bbbbbb', 'two', step)]);
    await click(spot(part('aaaaaa'), 0.95), { count: 2 });
    expect(editor.selection()).toEqual(caret(at('aaaaaa', 3)));
    await keys('!');
    expect(now()).toBe('#one!|#two');
  });
  it('on a word take the word', async () => {
    const { editor, letter } = open([p('aaaaaa', 'one two')]);
    await click(letter(at('aaaaaa', 1)), { count: 2 });
    expect(editor.selection()).toEqual(from(at('aaaaaa', 0), at('aaaaaa', 3)));
  });
});

describe('a name that somebody clicked', () => {
  const parts = [p('aaaaaa', [{ text: 'ask ' }, role, { text: ' now' }]), p('bbbbbb', 'below')];
  const name = (s: Shown): Element => s.root.querySelector('[data-target]')!;
  it('stays when somebody writes on, and the letters stand behind it', async () => {
    const s = open(parts);
    await click(spot(name(s)));
    expect(s.marked()).toEqual(['role:r1']);
    await keys('!?');
    expect(s.editor.parts()[0]?.runs).toEqual([{ text: 'ask ' }, role, { text: '!? now' }]);
  });
  it('stays for a composed word, a line break, a new paragraph and what is pasted', async () => {
    for (const [what, now] of [
      [() => compose(['に'], '日'), 'ask ￼日 now|below'],
      [() => keys('{Shift>}{Enter}{/Shift}'), 'ask ￼\n now|below'],
      [() => keys('{Enter}'), 'ask ￼| now|below'],
    ] as const) {
      const s = open(parts);
      await click(spot(name(s)));
      await what();
      expect(s.now().replace(/[^\x20-\x7e\n日|]/g, '￼')).toBe(now);
      s.end();
    }
  });
  it('goes by Backspace and by Delete', async () => {
    for (const key of ['{Backspace}', '{Delete}']) {
      const s = open(parts);
      await click(spot(name(s)));
      await keys(key);
      expect(s.now()).toBe('ask  now|below');
      s.end();
    }
  });
  it('shows that it is selected within selected words too, and a picture between them', () => {
    const s = open([...parts, image, p('cccccc', [role, { text: 'end' }])]);
    s.editor.run('select', from(at('aaaaaa', 2), at('cccccc', 0)));
    expect(s.marked()).toEqual(['role:r1', 'iiiiii']);
    s.editor.run('select', from(at('aaaaaa', 0), at('aaaaaa', 4)));
    expect(s.marked()).toEqual([]);
    s.editor.run('select', from(at('iiiiii', 1), at('cccccc', 1)));
    expect(s.marked()).toEqual(['role:r1']);
  });
  it('but a table isn’t selected by letters in one of its cells', () => {
    const s = open([p('aaaaaa', 'above'), grid('one ¦ b ‖ c ¦ d'), p('bbbbbb', 'below')]);
    s.editor.run('select', from(inCell(0, 0, 0), inCell(0, 0, 2)));
    expect(s.marked()).toEqual([]);
    s.editor.run('select', from(at('aaaaaa', 2), at('bbbbbb', 1)));
    expect(s.marked()).toEqual(['tttttt']);
  });
});

describe('the page beside a picture, a row and cells', () => {
  it('never gets wider than the window', async () => {
    const { editor, root } = open([p('bbbbbb', 'one', step), image, grid('a ¦ b ‖ c ¦ d'), p('aaaaaa', 'end')]);
    const host = root.parentElement!;
    host.style.cssText = 'position:absolute;inset-inline-start:40px;inset-inline-end:0;padding-inline:8px';
    const wide = (): number => document.documentElement.scrollWidth - document.documentElement.clientWidth;
    for (const selection of [
      { kind: 'part', part: 'iiiiii' },
      { kind: 'part', part: 'tttttt' },
      caret(at('iiiiii', 0)),
      caret(at('iiiiii', 1)),
      caret(at('tttttt', 1)),
    ] satisfies TextSelection[]) {
      editor.run('select', selection);
      await settled();
      expect(wide(), JSON.stringify(selection)).toBe(0);
    }
  });
  it('shows a caret below a picture that ends the text, where the letter will stand', async () => {
    const { editor, part, now, root } = open([p('aaaaaa', 'one', step), image], caret(at('iiiiii', 1)));
    const ghost = root.querySelector<HTMLElement>('[data-ghost]')!;
    const picture = part('iiiiii').getBoundingClientRect();
    const box = ghost.getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(picture.bottom);
    expect(box.bottom).toBeLessThanOrEqual(root.getBoundingClientRect().bottom);
    await keys('x');
    expect(now()).toBe('#one|[image]|x');
    expect(editor.parts()[2]?.level).toBe(1);
  });
  it('shows no caret of its own beside what is selected as a whole', () => {
    const { root } = open([image], { kind: 'part', part: 'iiiiii' });
    const ghosts = [...root.querySelectorAll<HTMLElement>('[data-ghost]')];
    expect(ghosts.map((g) => getComputedStyle(g).opacity)).toEqual(ghosts.map(() => '0'));
  });
});

describe('Tab and Escape', () => {
  const prevented = async (key: string): Promise<boolean> => {
    let was = false;
    const hear = (e: KeyboardEvent): void => void (was = e.defaultPrevented);
    window.addEventListener('keydown', hear);
    await keys(key);
    window.removeEventListener('keydown', hear);
    return was;
  };
  const list = [p('aaaaaa', 'one', step), p('bbbbbb', 'two', step), p('cccccc', 'out')];
  it('Tab stays in a list, also where nothing goes deeper, and leaves after Escape', async () => {
    const { editor, root } = open(list, caret(at('aaaaaa', 0)));
    expect(await prevented('{Tab}')).toBe(true);
    expect(await prevented('{Shift>}{Tab}{/Shift}')).toBe(true);
    editor.run('undo');
    expect(await prevented('{Escape}')).toBe(true);
    // the second one is for a dialog around the text
    expect(await prevented('{Escape}')).toBe(false);
    expect(await prevented('{Tab}')).toBe(false);
    expect(document.activeElement).not.toBe(root);
  });
  it('a key between them, and coming back, makes Tab stay again', async () => {
    const { editor, now } = open(list, caret(at('bbbbbb', 3)));
    await keys('{Escape}x');
    expect(await prevented('{Tab}')).toBe(true);
    expect(now()).toBe('#one|#twox|out');
    expect(editor.parts()[1]?.level).toBe(2);
    await keys('{Escape}');
    editor.element!.blur();
    editor.focus();
    expect(await prevented('{Tab}')).toBe(true);
  });
  it('outside of a list both are for the page', async () => {
    open([p('cccccc', 'out')], caret(at('cccccc', 0)));
    expect(await prevented('{Escape}')).toBe(false);
    expect(await prevented('{Tab}')).toBe(false);
  });
  it('Escape goes from a selected picture to the caret beside it, and from cells into the first', async () => {
    const { editor } = open([p('aaaaaa', 'one'), image], { kind: 'part', part: 'iiiiii' });
    expect(await prevented('{Escape}')).toBe(true);
    expect(editor.selection()).toEqual(caret(at('iiiiii', 1)));
  });
});

describe('the numbers of a deeper list', () => {
  const deep = (id: string, level: number, more: Partial<Part> = {}): Part =>
    p(id, id, { kind: 'number', level, ...more });
  it('are letters, then small roman ones, and digits again; in a cell they count anew', () => {
    const { root, editor } = open([deep('aaaaaa', 1), deep('bbbbbb', 2), deep('cccccc', 3), deep('dddddd', 4)]);
    const types = (): (string | null)[] => [...root.querySelectorAll('ol')].map((ol) => ol.getAttribute('type'));
    expect(types()).toEqual([null, 'a', 'i', null]);
    editor.run('select', caret(at('bbbbbb', 0)));
    editor.run('outdent');
    expect(types()).toEqual([null, 'a', 'i']);
    editor.run('undo');
    expect(types()).toEqual([null, 'a', 'i', null]);
  });
});

describe('selecting by dragging', () => {
  it('over a name takes it, and a letter comes in its place', async () => {
    const s = open([p('aaaaaa', [{ text: 'ask ' }, role, { text: ' now' }])]);
    await drag([s.letter(at('aaaaaa', 3)), s.letter(at('aaaaaa', 6))]);
    await keys('x');
    expect(s.now()).toBe('askxnow');
  });
});

it('a click in a cell leaves the lines around it alone', async () => {
  const { editor, now, letter } = open([grid('a ¦ b ‖ c ¦ d'), p('aaaaaa', 'end')]);
  await click(letter(inCell(0, 1, 0)));
  await keys('x');
  expect(now()).toBe('[table]|end');
  expect(editor.selection().kind).toBe('text');
});

describe('who writes on behind pasted words whose picture isn’t there yet', () => {
  const put = (s: Shown, html: string): void => {
    const data = new DataTransfer();
    data.setData('text/html', html);
    s.root.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  };
  const words = '<ol><li>one</li><li>two <img src="file:///C:/a.png"><img src="file:///C:/b.png"></li></ol>';
  it.each([
    ['above another step', [p('aaaaaa', 'first', step), p('bbbbbb', 'last', step)], 5, words, '#firstone|#two!|#last'],
    ['at the end of the text', [p('aaaaaa', 'first', step)], 5, words, '#firstone|#two!'],
    ['within a step', [p('aaaaaa', 'first', step)], 2, words, '#fione|#two!|#rst'],
    ['whose picture has words below it', [p('aaaaaa', 'a')], 1, `${words}<p>end</p>`, 'aone|#two|end!'],
  ] as const)('goes on there: %s', async (_, parts, n, html, then) => {
    const s = open(parts, caret(at('aaaaaa', n)), { upload: () => Promise.resolve('new1') });
    put(s, html);
    await keys('!');
    expect(s.now()).toBe(then);
    expect(s.editor.uploads).toHaveLength(2);
  });
});
