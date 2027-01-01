import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorOptions } from '../../src/lib/editor.js';
import type { Extension } from '../../src/lib/extension.js';
import type { Part, Run } from '../../src/lib/form/types.js';
import { caret, type Point, type TextSelection } from '../../src/lib/model/point.js';
import { textOfRuns } from '../../src/lib/model/runs.js';
import { grid } from '../grid.js';
import { click, compose, keys, settled, spot } from './hand.js';
import { show, type Shown } from './page.js';

// What part 1 left without a test in the browser: places that could be broken without one noticing.

let shown: Shown | undefined;
afterEach(() => shown?.end());

const p = (id: string, what: string | readonly Run[] = '', more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: typeof what === 'string' ? (what ? [{ text: what }] : []) : [...what],
  ...more,
});
const image: Part = { id: 'iiiiii', kind: 'image', image: 'pic1', alt: 'Hall' };
const target: Run = { target: 'role', id: 'r1' };
const from = (anchor: Point, head: Point): TextSelection => ({ kind: 'text', anchor, head });
const at = (part: string, n: number): Point => ({ part, at: n });
interface Played extends Shown {
  readonly now: () => string;
  /** The place on the screen beside a letter. */
  readonly letter: (point: Point) => readonly [number, number];
}
function open(parts: readonly Part[], selection?: TextSelection, o: Partial<EditorOptions> = {}): Played {
  shown = show({ v: 1, parts }, o);
  const { editor } = shown;
  editor.focus();
  if (selection) editor.run('select', selection);
  return {
    ...shown,
    now: () =>
      editor
        .parts()
        .map((x) => (x.runs ? textOfRuns(x.runs) : `[${x.kind}]`))
        .join('|'),
    letter: (point) => {
      const box = editor.box(point)!;
      return [box.x + 1, box.y + box.height / 2];
    },
  };
}

describe('three clicks', () => {
  it('take one paragraph, and not the start of the next one', async () => {
    const { editor, letter, now } = open([p('aaaaaa', 'one two'), p('bbbbbb', 'below')]);
    await click(letter(at('aaaaaa', 1)), { count: 3 });
    expect(editor.selection()).toEqual(from(at('aaaaaa', 0), at('aaaaaa', 7)));
    await keys('x');
    expect(now()).toBe('x|below');
  });
  it('take all of it, also over a target', async () => {
    const { editor, letter } = open([p('aaaaaa', [{ text: 'ask ' }, target, { text: ' now' }]), p('bbbbbb', 'below')]);
    await click(letter(at('aaaaaa', 1)), { count: 3 });
    expect(editor.selection()).toEqual(from(at('aaaaaa', 0), at('aaaaaa', 9)));
  });
  it('take the last one before a picture', async () => {
    const { editor, letter } = open([p('aaaaaa', 'one'), image, p('bbbbbb', 'below')]);
    await click(letter(at('aaaaaa', 1)), { count: 3 });
    expect(editor.selection()).toEqual(from(at('aaaaaa', 0), at('aaaaaa', 3)));
  });
});

describe('Ctrl+Home and Ctrl+End', () => {
  it('go beside a picture that begins or ends the text', async () => {
    const parts = [image, p('aaaaaa', 'one'), { ...image, id: 'jjjjjj' }];
    const { editor } = open(parts, caret(at('aaaaaa', 1)));
    await keys('{Control>}{End}{/Control}');
    expect(editor.selection()).toEqual(caret(at('jjjjjj', 1)));
    await keys('{Control>}{Home}{/Control}');
    expect(editor.selection()).toEqual(caret(at('iiiiii', 0)));
    editor.run('select', caret(at('aaaaaa', 1)));
    await keys('{Control>}{Shift>}{End}{/Shift}{/Control}');
    expect(editor.selection()).toEqual(from(at('aaaaaa', 1), at('jjjjjj', 1)));
  });
  it('and into the first and the last line, if the text has some there', async () => {
    const { editor } = open([p('aaaaaa', 'one'), image, p('bbbbbb', 'two')], caret(at('aaaaaa', 1)));
    await keys('{Control>}{End}{/Control}');
    expect(editor.selection()).toEqual(caret(at('bbbbbb', 3)));
    await keys('{Control>}{Home}{/Control}');
    expect(editor.selection()).toEqual(caret(at('aaaaaa', 0)));
  });
});

describe('an arrow beside a picture', () => {
  it('leaves the picture for the line on that side, and stops beside it where there is none', async () => {
    const parts = [p('aaaaaa', 'one'), image, p('bbbbbb', 'two')];
    const { editor, now } = open(parts);
    for (const [key, to] of [
      ['ArrowRight', at('bbbbbb', 0)],
      ['ArrowDown', at('bbbbbb', 0)],
      ['ArrowLeft', at('aaaaaa', 3)],
    ] as const) {
      editor.run('select', { kind: 'part', part: 'iiiiii' });
      await keys(`{${key}}`);
      expect(editor.selection(), key).toEqual(caret(to));
    }
    editor.run('select', { kind: 'part', part: 'iiiiii' });
    await keys('{Shift>}{ArrowLeft}{ArrowLeft}{/Shift}');
    // the picture stays selected, and what is beside it comes along
    await keys('x');
    expect(now()).toBe('onx|two');
  });
});

describe('Shift and an arrow on a picture that ends the text', () => {
  it('leaves it selected, and takes the picture before it along', async () => {
    const { editor, now } = open([p('aaaaaa', 'one'), image, { ...image, id: 'jjjjjj' }], {
      kind: 'part',
      part: 'jjjjjj',
    });
    await keys('{Shift>}{ArrowRight}{/Shift}');
    expect(editor.selection()).toEqual({ kind: 'part', part: 'jjjjjj' });
    await keys('{Shift>}{ArrowLeft}{/Shift}{Delete}');
    expect(now()).toBe('one');
  });
});

describe('a paste while a word is composed', () => {
  it('comes behind the word, and the word stays', async () => {
    const { root, now } = open([p('aaaaaa', 'a ')], caret(at('aaaaaa', 2)));
    await compose(['w', 'wo']);
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '+new');
    root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    await settled();
    expect(now()).toBe('a wo+new');
  });
});

describe('an arrow in a text from right to left', () => {
  const words = 'שלום';
  it('goes to the picture behind it with the left one, and back with the right one', async () => {
    const parts = [p('aaaaaa', words), image, p('bbbbbb', words)];
    const { editor } = open(parts, caret(at('aaaaaa', 4)));
    await keys('{ArrowLeft}');
    expect(editor.selection()).toEqual({ kind: 'part', part: 'iiiiii' });
    editor.run('select', caret(at('bbbbbb', 0)));
    await keys('{ArrowRight}');
    expect(editor.selection()).toEqual({ kind: 'part', part: 'iiiiii' });
  });
});

describe('an own kind', () => {
  it('keeps the focus in the text when a box is ticked, and takes it for what else is pressed', async () => {
    const check: Part = p('cccccc', 'do it', { kind: 'demo.check', data: {} });
    const { root, editor } = open([check, p('aaaaaa', 'a')], caret(at('aaaaaa', 1)));
    const press = (on: Element): boolean => {
      const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      on.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const box = root.querySelector('input')!;
    expect(press(box)).toBe(true);
    await click(spot(box));
    expect(document.activeElement).toBe(root);
    expect(editor.parts()[0]?.data).toEqual({ done: true });
    // who isn't in the text goes to the box
    root.blur();
    expect(press(root.querySelector('input')!)).toBe(false);
  });
  it('a key to undo in a field to write in is for the field, and on a box for the text', async () => {
    const field: Extension = {
      name: 'field',
      blocks: [
        {
          kind: 'demo.field',
          place: 'object',
          alt: () => 'field',
          draw(host) {
            host.innerHTML = '<input><input type=checkbox>';
            return { update: () => undefined, destroy: () => undefined };
          },
        },
      ],
    };
    const { root, now, editor } = open(
      [p('aaaaaa', 'a'), { id: 'ffffff', kind: 'demo.field' }],
      caret(at('aaaaaa', 1)),
      {
        rules: { blocks: ['demo.field'] },
        extensions: [field],
      },
    );
    await keys('x');
    const [input, box] = root.querySelectorAll('input');
    input!.focus();
    await keys('one{Control>}z{/Control}');
    expect(now()).toBe('ax|[demo.field]');
    box!.focus();
    await keys('{Control>}z{/Control}');
    expect(now()).toBe('a|[demo.field]');
    expect(editor.can('redo')).toBe(true);
  });
  it('that takes no focus leaves F2 to the ones behind it', async () => {
    const focus = vi.fn();
    const quiet: Extension = {
      name: 'quiet',
      blocks: [
        {
          kind: 'demo.quiet',
          place: 'object',
          alt: () => 'quiet',
          draw: () => ({ update: () => undefined, destroy: () => undefined, focus }),
        },
      ],
    };
    const { root } = open(
      [{ id: 'oooooo', kind: 'demo.quiet' }],
      { kind: 'part', part: 'oooooo' },
      {
        rules: { blocks: ['demo.quiet'] },
        extensions: [quiet],
      },
    );
    let prevented: boolean | undefined;
    root.addEventListener('keydown', (e) => (prevented = e.defaultPrevented));
    await keys('{F2}');
    expect(focus).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(root);
    expect(prevented).toBe(false);
  });
});

describe('a line that is drawn again', () => {
  it('keeps the element of each target and each sign in it', () => {
    const formula: Run = { inline: 'demo.formula', data: { source: 'a' }, alt: 'a' };
    const other: Run = { inline: 'demo.formula', data: { source: 'b' }, alt: 'b' };
    const { editor, root } = open(
      [p('aaaaaa', [target, { text: ' x ' }, formula, { text: ' y ' }, other, { text: ' z' }])],
      from(at('aaaaaa', 2), at('aaaaaa', 3)),
    );
    const things = (): Element[] => Array.from(root.querySelectorAll('[data-target],[data-inline]'));
    const were = things();
    expect(were).toHaveLength(3);
    editor.run('bold');
    expect(things()).toEqual(were);
    things().forEach((e, i) => {
      expect(e).toBe(were[i]);
    });
  });
});

describe('a text that can only be read', () => {
  const data = (): DataTransfer => {
    const d = new DataTransfer();
    d.setData('text/plain', 'new');
    return d;
  };
  it('takes nothing in, gives nothing away, and can be copied', async () => {
    const { root, now, editor } = open([p('aaaaaa', 'one two')], undefined, { readOnly: true });
    const text = root.querySelector('p')!.firstChild!;
    getSelection()!.setBaseAndExtent(text, 0, text, 3);
    await settled();
    const send = (type: string): ClipboardEvent => {
      const e = new ClipboardEvent(type, { clipboardData: data(), bubbles: true, cancelable: true });
      root.dispatchEvent(e);
      return e;
    };
    send('paste');
    send('cut');
    expect(now()).toBe('one two');
    expect(editor.can('undo')).toBe(false);
  });
});

describe('the caret', () => {
  it('and what is selected say where they are, for a menu that stands there', () => {
    const { editor, part } = open([p('aaaaaa', 'one two'), grid('a ‖ b')], caret(at('aaaaaa', 3)));
    const [a, b] = [editor.box(at('aaaaaa', 0))!, editor.box(at('aaaaaa', 3))!];
    expect(editor.box('selection')).toMatchObject({ x: b.x, width: 0 });
    editor.run('select', from(at('aaaaaa', 0), at('aaaaaa', 3)));
    expect(editor.box('selection')?.left).toBeCloseTo(a.x, 0);
    expect(editor.box('selection')?.right).toBeCloseTo(b.x, 0);
    editor.run('select', { kind: 'part', part: 'tttttt' });
    expect(editor.box('selection')?.toJSON()).toEqual(part('tttttt').getBoundingClientRect().toJSON());
  });
  it('is where the mouse was let go, beside a target too, and at the end of a line behind one', async () => {
    const { editor, root } = open([p('aaaaaa', [{ text: 'to ' }, target]), p('bbbbbb', 'b')]);
    const box = root.querySelector('[data-target]')!.getBoundingClientRect();
    await click([box.right + 60, box.y + box.height / 2]);
    expect(editor.selection()).toEqual(caret(at('aaaaaa', 4)));
    await keys('x');
    expect(editor.parts()[0]?.runs).toEqual([{ text: 'to ' }, target, { text: 'x' }]);
  });
  it('goes on from its place in a table, and comes back into the line above', async () => {
    const { editor, now } = open([p('aaaaaa', 'one'), grid('a ¦ b')], caret(at('aaaaaa', 2)));
    await keys('x{ArrowDown}');
    expect(editor.selection()).toMatchObject({ head: { part: 'tttttt' } });
    await keys('{ArrowUp}{End}y');
    expect(now()).toBe('onxey|[table]');
  });
});
