import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorOptions } from '../../src/lib/editor.js';
import type { Part, Run } from '../../src/lib/form/types.js';
import type { Point, TextSelection } from '../../src/lib/model/point.js';
import { textOfRuns } from '../../src/lib/model/runs.js';
import { cells, grid, inCell, saidOf } from '../grid.js';
import { click, drag, keys, settled, spot } from './hand.js';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());

const p = (id: string, text = '', more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: text ? [{ text }] : [],
  ...more,
});
const item = (id: string, text: string, level = 1): Part => p(id, text, { kind: 'number', level });
const image = (id: string): Part => ({ id, kind: 'image', image: 'pic1' });
const point = (part: string, at: number): Point => ({ part, at });
const from = (anchor: Point, head: Point): TextSelection => ({ kind: 'text', anchor, head });
// 40 × 20, blue
const url = (() => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [40, 20];
  canvas.getContext('2d')!.fillRect(0, 0, 40, 20);
  return canvas.toDataURL();
})();

interface Played extends Shown {
  readonly now: () => string;
  readonly marker: () => DOMRect | undefined;
  /** The place on the screen of a letter. */
  readonly at: (point: Point) => readonly [number, number];
}
async function open(parts: readonly Part[], o: Partial<EditorOptions> = {}): Promise<Played> {
  shown = show({ v: 1, parts }, { image: () => Promise.resolve({ url, width: 40, height: 20 }), ...o });
  const { editor, root } = shown;
  editor.focus();
  await settled();
  for (const img of root.querySelectorAll('img')) await img.decode();
  return {
    ...shown,
    now: () =>
      editor
        .parts()
        .map(
          (x) =>
            '>'.repeat(x.level ?? 0) +
            (x.rows ? saidOf(x) : x.runs ? textOfRuns(x.runs) : x.image !== undefined ? '[]' : x.kind),
        )
        .join('|'),
    marker: () => document.querySelector('[data-drop]')?.getBoundingClientRect(),
    at: (of) => {
      const box = editor.box(of)!;
      return [box.x, box.y + box.height / 2];
    },
  };
}

describe('by a real mouse', () => {
  it('selected words go to another line, and a mark stands between the letters', async () => {
    const { editor, at, now, marker, root } = await open([p('aaaaaa', 'one two'), p('bbbbbb', 'three')]);
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 4)));
    const [x, y] = at(point('bbbbbb', 2));
    await drag([at(point('aaaaaa', 2)), at(point('bbbbbb', 2))], () => {
      expect(editor.marker()).toEqual(point('bbbbbb', 2));
      const line = marker()!;
      expect(line.width).toBe(2);
      expect(Math.abs(line.x + 1 - x)).toBeLessThan(1);
      expect([line.top < y, line.bottom > y]).toEqual([true, true]);
      expect(now(), 'nothing changes before it drops').toBe('one two|three');
    });
    expect(now()).toBe('two|thone ree');
    expect(marker()).toBeUndefined();
    expect(editor.marker()).toBeNull();
    expect(document.activeElement).toBe(root);
    await keys('x');
    expect(now()).toBe('two|thone xree');
    await keys('{Control>}z{/Control}{Control>}z{/Control}');
    expect(now()).toBe('one two|three');
    expect(editor.selection()).toEqual(from(point('aaaaaa', 0), point('aaaaaa', 4)));
  });
  it('with Ctrl they stay, too', async () => {
    const { editor, at, now } = await open([p('aaaaaa', 'one two'), p('bbbbbb', 'three')]);
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 3)));
    await drag([at(point('aaaaaa', 2)), at(point('bbbbbb', 5))], undefined, 2);
    expect(now()).toBe('one two|threeone');
  });
  it('a part of a newer version can go elsewhere, not twice, and who tries hears of it', async () => {
    const onLost = vi.fn();
    const later: Part = { id: 'llllll', kind: 'columns', alt: 'Two columns' };
    const { at, now, part, editor } = await open([later, p('aaaaaa', 'one'), p('bbbbbb', 'two')], { onLost });
    const below = (): readonly [number, number] => {
      const [x, y] = at(point('bbbbbb', 1));
      return [x, y + 8];
    };
    await drag([spot(part('llllll')), below()], undefined, 2);
    expect(now()).toBe('columns|one|two');
    expect(onLost.mock.calls.map(([lost]: { newer?: number }[]) => lost?.newer)).toEqual([1]);
    await drag([spot(part('llllll')), below()]);
    expect(now()).toBe('one|two|columns');
    expect(editor.parts()[2]?.id).toBe('llllll');
    expect(onLost).toHaveBeenCalledTimes(1);
  });
  it('a picture is selected by the press, and goes between two parts', async () => {
    const { editor, now, part, marker, root } = await open([
      image('iiiiii'),
      item('aaaaaa', 'one'),
      item('bbbbbb', 'two', 2),
      p('cccccc', 'three'),
    ]);
    const line = (id: string): DOMRect => part(id).getBoundingClientRect();
    const [one, two, three] = [line('aaaaaa'), line('bbbbbb'), part('cccccc').getBoundingClientRect()];
    const img = root.querySelector('img')!;
    const beside = (box: DOMRect, y: number): readonly [number, number] => [box.x + 3, box.y + box.height * y];
    // upper half: above, as deep as it will be; lower half: below
    const places: [readonly [number, number], Point, number, number][] = [
      [beside(one, 0.1), point('aaaaaa', 0), one.top, root.getBoundingClientRect().left],
      [beside(one, 0.9), point('aaaaaa', 3), one.bottom, one.left],
      [beside(two, 0.1), point('bbbbbb', 0), two.top, one.left],
      [beside(two, 0.9), point('bbbbbb', 3), two.bottom, two.left],
      [beside(three, 0.1), point('cccccc', 0), three.top, root.getBoundingClientRect().left],
    ];
    for (const [to, where, top, left] of places)
      await drag([spot(img), to, [1, innerHeight - 1]], async () => {
        expect(editor.selection()).toEqual({ kind: 'part', part: 'iiiiii' });
        expect(marker(), 'outside of the text there is none').toBeUndefined();
        await Promise.resolve();
      }).then(async () => {
        await drag([spot(img), to], () => {
          expect(editor.marker()).toEqual(where);
          expect(marker()!.height).toBe(2);
          expect(Math.abs(marker()!.top + 1 - top), where.part).toBeLessThan(1);
          expect(Math.abs(marker()!.left - left), `${where.part} ${String(where.at)}`).toBeLessThan(2);
        });
        await keys('{Control>}z{/Control}');
      });
    expect(now()).toBe('[]|>one|>>two|three');
    await drag([spot(img), beside(two, 0.9)]);
    expect(now()).toBe('>one|>>two|>>[]|three');
    expect(editor.selection()).toEqual({ kind: 'part', part: 'iiiiii' });
  });
  it('a click on a picture selects it, and the next key is for it', async () => {
    const { editor, root, now } = await open([p('aaaaaa', 'a'), image('iiiiii'), p('bbbbbb', 'b')]);
    await click(spot(root.querySelector('img')!));
    await new Promise((done) => setTimeout(done, 20));
    expect(editor.selection()).toEqual({ kind: 'part', part: 'iiiiii' });
    // the browser has put its caret where the button was let go: it is back in the hidden line, where a letter is noticed
    expect(root.querySelector('[data-ghost]')!.contains(getSelection()!.anchorNode)).toBe(true);
    await keys('{ArrowUp}{ArrowDown}{Delete}');
    expect(now()).toBe('a|b');
  });
  it('a click that comes before the end of the one before was dealt with counts', async () => {
    const { editor, root, now } = await open([image('iiiiii'), p('bbbbbb', 'below')]);
    await click(spot(root.querySelector('img')!));
    // all in one moment, as it is on a busy machine: the picture, then a letter in the line below
    root.querySelector('img')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.dispatchEvent(new PointerEvent('pointerup'));
    document.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse' }));
    getSelection()!.collapse(root.querySelector('[data-part=bbbbbb]')!.firstChild, 2);
    document.dispatchEvent(new PointerEvent('pointerup'));
    await new Promise((done) => setTimeout(done, 20));
    expect(editor.selection()).toEqual(from(point('bbbbbb', 2), point('bbbbbb', 2)));
    await keys('x');
    expect(now()).toBe('[]|bexlow');
  });
  it('a target goes as one, beside another one and never into it', async () => {
    const name = (id: string): Run => ({ target: 'role', id });
    const { editor, root, now } = await open([
      { id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'a ' }, name('r1'), { text: ' b' }] },
      { id: 'bbbbbb', kind: 'paragraph', runs: [name('warehouse-manager'), { text: ' c' }] },
    ]);
    const [first, second] = root.querySelectorAll('[data-target]');
    await drag([spot(first!), spot(second!, 0.8)], () => {
      expect(editor.marker()).toEqual(point('bbbbbb', 1));
    });
    expect(editor.parts()[1]?.runs?.map((r) => r.id ?? r.text)).toEqual(['warehouse-manager', 'r1', ' c']);
    expect(now().startsWith('a  b|')).toBe(true);
    await click(spot(root.querySelectorAll('[data-target]')[0]!));
    await new Promise((done) => setTimeout(done, 20));
    expect(editor.selection()).toEqual(from(point('bbbbbb', 0), point('bbbbbb', 1)));
  });
  it('words go into a cell, and from there into another one', async () => {
    const { editor, at, now } = await open([p('aaaaaa', 'one two'), grid('q ¦ r')]);
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 3)));
    await drag([at(point('aaaaaa', 1)), at(inCell(0, 0, 1))]);
    expect(now()).toBe(' two|qone ¦ r');
    editor.run('select', from(inCell(0, 0, 1), inCell(0, 0, 4)));
    await drag([at(inCell(0, 0, 2)), at(inCell(0, 1, 0))]);
    expect(now()).toBe(' two|q ¦ oner');
  });
  it('nothing goes from a text that can only be read, nor into one', async () => {
    const { editor, at, now, marker } = await open([p('aaaaaa', 'one two'), p('bbbbbb', 'three')], { readOnly: true });
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('[data-part=aaaaaa]')!);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
    await drag([at(point('aaaaaa', 2)), at(point('bbbbbb', 2))], () => {
      expect(marker()).toBeUndefined();
    });
    expect(now()).toBe('one two|three');
    expect(editor.marker()).toBeNull();
  });
  it('a selection that goes over a link takes the link along', async () => {
    const link = 'https://example.org/';
    const { editor, now, root, at } = await open([
      { id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'a ' }, { text: 'link', link }, { text: ' b' }] },
      p('bbbbbb', 'c'),
    ]);
    editor.run('select', from(point('aaaaaa', 2), point('aaaaaa', 6)));
    await drag([spot(root.querySelector('a')!), at(point('bbbbbb', 1))]);
    expect(now()).toBe('a  b|clink');
    expect(editor.parts()[1]?.runs?.[1]).toEqual({ text: 'link', link });
    // one that isn't selected would go alone, as an address
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 1)));
    await drag([spot(root.querySelector('a')!), at(point('aaaaaa', 3))]);
    expect(now()).toBe('a  b|clink');
  });
  it('whose thing is drawn anew on the way ends too, although the browser doesn’t say so', async () => {
    const { editor, root, now, part } = await open([
      { id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'At ' }, { target: 'asset', id: 'a1' }] },
      p('bbbbbb', 'another line'),
    ]);
    const away = document.createElement('div');
    away.style.cssText = 'block-size: 80px';
    root.parentElement!.append(away);
    const thing = root.querySelector('[data-target]')!;
    await click(spot(thing));
    await settled();
    await drag([spot(thing), spot(part('bbbbbb')), spot(away)], async () => {
      editor.names = { asset: { a1: 'Another name' } };
      await settled();
    });
    await click(spot(part('bbbbbb'), 0.001));
    await settled();
    expect(editor.selection()).toEqual(from(point('bbbbbb', 0), point('bbbbbb', 0)));
    await keys('x');
    expect(now()).toBe('At \ufffc|xanother line');
  });
});

describe('the start and the end of a drag', () => {
  const event = (type: string, on: Element): DragEvent => {
    const e = new DragEvent(type, { dataTransfer: new DataTransfer(), bubbles: true, cancelable: true });
    on.dispatchEvent(e);
    return e;
  };
  it('what is selected after the end counts again', async () => {
    const { editor, root, part } = await open([p('aaaaaa', 'one'), p('bbbbbb', 'two')]);
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 3)));
    expect(event('dragstart', root).defaultPrevented).toBe(false);
    event('dragend', root);
    getSelection()!.collapse(part('bbbbbb').firstChild, 1);
    await settled();
    expect(editor.selection()).toEqual(from(point('bbbbbb', 1), point('bbbbbb', 1)));
  });
  it('says what will happen to what is dragged: it moves, with Ctrl it is copied, from outside always', async () => {
    const { editor, root, at } = await open([p('aaaaaa', 'one'), p('bbbbbb', 'two')]);
    const hangs = (o: DragEventInit = {}): string => {
      const dataTransfer = new DataTransfer();
      // one that a page made keeps nothing that is set
      Object.defineProperty(dataTransfer, 'dropEffect', { value: 'none', writable: true });
      const [clientX, clientY] = at(point('bbbbbb', 1));
      root.dispatchEvent(new DragEvent('dragover', { dataTransfer, clientX, clientY, cancelable: true, ...o }));
      return dataTransfer.dropEffect;
    };
    expect(hangs()).toBe('copy');
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 3)));
    event('dragstart', root);
    expect(hangs()).toBe('move');
    expect(hangs({ ctrlKey: true })).toBe('copy');
    event('dragend', root);
    expect(hangs()).toBe('copy');
  });
  it('a link that isn’t selected doesn’t go, nor anything by a finger, which moves the page', async () => {
    const parts: Part[] = [
      { id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'a ' }, { text: 'link', link: 'https://example.org/' }] },
    ];
    const first = await open(parts);
    const link = (): Element => document.querySelector('[data-part] a')!;
    first.editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 1)));
    expect(event('dragstart', link()).defaultPrevented).toBe(true);
    first.editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 6)));
    expect(event('dragstart', link()).defaultPrevented).toBe(false);
    first.end();
    const coarse = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const second = await open(parts);
    coarse.mockRestore();
    second.editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 6)));
    expect(event('dragstart', second.root).defaultPrevented).toBe(true);
  });
});

/** What another program or the system lets hang over the text, or drops. */
function outside(
  at: readonly [number, number],
  types: readonly string[],
  data: Record<string, string> = {},
  files: readonly File[] = [],
  o: DragEventInit = {},
): DragEvent[] {
  const dataTransfer = new DataTransfer();
  for (const [type, words] of Object.entries(data)) dataTransfer.setData(type, words);
  for (const f of files) dataTransfer.items.add(f);
  const [clientX, clientY] = at;
  return types.map((type) => {
    const e = new DragEvent(type, { dataTransfer, clientX, clientY, bubbles: true, cancelable: true, ...o });
    document.elementFromPoint(clientX, clientY)?.dispatchEvent(e);
    return e;
  });
}
const over = ['dragenter', 'dragover'];
const dropped = [...over, 'drop'];

describe('from outside', () => {
  const upload = (): Promise<string> => Promise.resolve('new1');
  const file = async (): Promise<File> => new File([await (await fetch(url)).blob()], 'one.png', { type: 'image/png' });
  it('words come where the mouse is, not where the caret is, and one undo takes them out', async () => {
    const { editor, at, now, root } = await open([p('aaaaaa', 'one'), p('bbbbbb', 'two')]);
    outside(at(point('bbbbbb', 1)), dropped, { 'text/plain': 'x\ny' });
    expect(now()).toBe('one|tx|ywo');
    expect(document.activeElement).toBe(root);
    editor.run('undo');
    expect(now()).toBe('one|two');
    // on what is selected: beside it, it stays
    editor.run('select', from(point('aaaaaa', 0), point('aaaaaa', 3)));
    outside(at(point('aaaaaa', 1)), dropped, { 'text/plain': 'x' });
    expect(now()).toBe('oxne|two');
  });
  it('the mark is for one place, and goes when the mouse leaves', async () => {
    const { editor, at, marker, root } = await open([p('aaaaaa', 'one'), p('bbbbbb')]);
    outside(at(point('aaaaaa', 1)), over, { 'text/plain': 'x' });
    outside(at(point('aaaaaa', 2)), over, { 'text/plain': 'x' });
    expect(document.querySelectorAll('[data-drop]')).toHaveLength(1);
    expect(editor.marker()).toEqual(point('aaaaaa', 2));
    outside(at(point('aaaaaa', 2)), ['dragleave'], {}, [], { relatedTarget: root.firstElementChild });
    expect(marker(), 'from one line to another').toBeDefined();
    outside(at(point('aaaaaa', 2)), ['dragleave']);
    expect(marker()).toBeUndefined();
    // an empty line has no letter to stand beside
    const box = root.lastElementChild!.getBoundingClientRect();
    outside([box.x + 50, box.y + box.height / 2], over, { 'text/plain': 'x' });
    expect(editor.marker()).toEqual(point('bbbbbb', 0));
    expect(Math.abs(marker()!.left - box.left)).toBeLessThan(2);
    expect(marker()!.height).toBeGreaterThan(10);
  });
  it('beside the last line, and below it, is its end', async () => {
    const { editor, root } = await open([p('aaaaaa', 'one'), p('bbbbbb', 'two')]);
    root.style.minBlockSize = '20rem';
    const box = root.getBoundingClientRect();
    outside([box.right - 5, box.bottom - 5], over, { 'text/plain': 'x' });
    expect(editor.marker()).toEqual(point('bbbbbb', 3));
  });
  it('a file comes between two parts, in the place of an empty paragraph, and below a table', async () => {
    const parts = [item('aaaaaa', 'one'), p('bbbbbb'), grid('q ¦ r'), p('cccccc', 'c')];
    const { editor, at, now, root, marker, errors } = await open(parts, { upload });
    const middle = (id: string, y: number): readonly [number, number] => {
      const box = root.querySelector(`[data-part="${id}"]`)!.getBoundingClientRect();
      return [box.x + 40, box.y + box.height * y];
    };
    for (const [where, now2] of [
      [middle('aaaaaa', 0.8), '>one|>[]||q ¦ r|c'],
      [middle('aaaaaa', 0.2), '[]|>one||q ¦ r|c'],
      [middle('bbbbbb', 0.2), '>one|[]|q ¦ r|c'],
      [at(inCell(0, 1, 1)), '>one||q ¦ r|[]|c'],
      [middle('cccccc', 0.2), '>one||q ¦ r|[]|c'],
      [middle('cccccc', 0.8), '>one||q ¦ r|c|[]'],
    ] as const) {
      // what is selected has nothing to do with a file that comes from outside
      editor.run('select', from(point('cccccc', 0), point('cccccc', 1)));
      outside(where, over, {}, [await file()]);
      expect(marker()!.height).toBe(2);
      outside(where, ['drop'], {}, [await file()]);
      await expect.poll(() => editor.busy).toBe(false);
      expect([...errors, ...editor.uploads.map((u) => u.code)], now2).toEqual([]);
      expect(now()).toBe(now2);
      editor.run('undo');
    }
  });
  it('a file with words beside it stands for the words: the mark is between letters', async () => {
    const { at, marker } = await open([p('aaaaaa', 'one')]);
    outside(at(point('aaaaaa', 1)), over, { 'text/plain': 'x' }, [await file()]);
    expect(marker()!.height).toBeGreaterThan(5);
    outside(at(point('aaaaaa', 1)), over, {}, [await file()]);
    expect(marker()!.height).toBe(2);
  });
  it('a piece of another editor comes as it is: words between letters, a picture between parts', async () => {
    const { at, now } = await open([p('aaaaaa', 'one'), p('bbbbbb', 'two')]);
    const own = (parts: Part[], first: boolean): Record<string, string> => ({
      'application/x-tarol-richtext+json': JSON.stringify({ v: 1, open: [first, first], parts }),
    });
    outside(at(point('aaaaaa', 1)), dropped, own([p('xxxxxx', 'words')], true));
    expect(now()).toBe('owordsne|two');
    outside(at(point('aaaaaa', 1)), dropped, own([{ id: 'xxxxxx', kind: 'image', image: 'p2' }], false));
    expect(now()).toBe('owordsne|[]|two');
  });
  it('nothing into a text that can only be read, and the browser doesn’t open the file instead', async () => {
    const { editor, at, now, marker } = await open([p('aaaaaa', 'one')], { upload, readOnly: true });
    const events = outside(at(point('aaaaaa', 1)), dropped, { 'text/plain': 'x' }, [await file()]);
    expect(events.map((e) => e.defaultPrevented)).toEqual([true, true, true]);
    expect(events[1]?.dataTransfer?.dropEffect).toBe('none');
    expect(marker()).toBeUndefined();
    expect(now()).toBe('one');
    expect(editor.uploads).toEqual([]);
  });
  it('nothing into the name of a target or an own kind of the application', async () => {
    const { editor, root } = await open([
      { id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'a ' }, { target: 'role', id: 'warehouse-manager' }] },
      { id: 'bbbbbb', kind: 'demo.assets', alt: 'Assets', data: { view: 'x' } },
    ]);
    const name = root.querySelector('[data-target]')!;
    outside(spot(name, 0.2), over, { 'text/plain': 'x' });
    expect(editor.marker()).toEqual(point('aaaaaa', 2));
    outside(spot(name, 0.8), over, { 'text/plain': 'x' });
    expect(editor.marker()).toEqual(point('aaaaaa', 3));
    const object = root.querySelector('[data-part=bbbbbb]')!;
    outside(spot(object, 0.5, 0.2), over, { 'text/plain': 'x' });
    expect(editor.marker()).toEqual(point('bbbbbb', 0));
    outside(spot(object, 0.5, 0.9), over, { 'text/plain': 'x' });
    expect(editor.marker()).toEqual(point('bbbbbb', 1));
  });
});

describe('selected cells', () => {
  it('are not dragged: a press in them begins a new selection', async () => {
    const { editor, now } = await open([grid('a ¦ b ‖ c ¦ d'), p('aaaaaa', 'one')]);
    editor.run('select', cells(0, 0, 1, 0));
    const [a, b] = document.querySelectorAll('td');
    await drag([spot(a!), spot(b!)]);
    expect(now()).toBe('a ¦ b ‖ c ¦ d|one');
    expect(editor.selection()).toEqual(cells(0, 0, 0, 1));
  });
});
