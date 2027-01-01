import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorOptions } from '../../src/lib/editor.js';
import type { Part } from '../../src/lib/form/types.js';
import { caret, type TextSelection } from '../../src/lib/model/point.js';
import { cells, column, grid, inCell, row, saidOf, whereIs } from '../grid.js';
import { counted } from '../../src/lib/view/view.js';
import { click, drag, keys, settled, spot, touch } from './hand.js';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());

const p = (id: string, text = ''): Part => ({ id, kind: 'paragraph', runs: text ? [{ text }] : [] });
const nine = 'a ¦ b ¦ c ‖ d ¦ e ¦ f ‖ g ¦ h ¦ i';
interface Played extends Shown {
  readonly td: (y: number, x: number) => HTMLElement;
  readonly table: () => string;
  readonly at: () => string;
}
function open(what: string | readonly Part[], selection?: TextSelection, o: Partial<EditorOptions> = {}): Played {
  const parts = typeof what === 'string' ? [p('aaaaaa', 'above'), grid(what), p('bbbbbb', 'below')] : what;
  shown = show({ v: 1, parts }, o);
  const { editor, root } = shown;
  editor.focus();
  if (selection) editor.run('select', selection);
  return {
    ...shown,
    td: (y, x) => root.querySelector<HTMLElement>(`[data-cell="${row(y)}/${column(x)}"]`)!,
    table: () => saidOf(editor.parts().find((x) => x.rows)),
    at: () => whereIs(editor.parts(), editor.selection()),
  };
}
const picked = (root: Element): string[] =>
  Array.from(root.querySelectorAll('[data-selected]'), (e) => e.textContent.replaceAll('\ufeff', ''));

describe('a table in the page', () => {
  it('has its head apart, and as many cells as the text', () => {
    const { root, editor } = open([grid(nine, { head: true })]);
    expect(Array.from(root.querySelectorAll('thead th'), (e) => e.getAttribute('scope'))).toEqual(Array(3).fill('col'));
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2);
    editor.run('select', caret(inCell(1, 1)));
    editor.run('head');
    expect(root.querySelectorAll('thead,th')).toHaveLength(0);
    expect(root.querySelectorAll('tbody td')).toHaveLength(9);
  });
  it('draws one line for a letter in one of a thousand cells', async () => {
    const { editor } = open([grid(Array(200).fill('a ¦ b ¦ c ¦ d ¦ e').join('‖'))], caret(inCell(100, 2, 1)));
    counted();
    await keys('x');
    await keys('{Control>}b{/Control}');
    counted();
    await keys('y');
    expect(counted()).toEqual({ parts: 0, lines: 1 });
    expect(editor.parts()[0]?.rows?.[100]?.cells[2]?.lines[0]?.runs).toEqual([
      { text: 'cx' },
      { text: 'y', bold: true },
    ]);
  });
  it('is gone to by the path of a check: to its cell, or to all of it', () => {
    const { editor, at, td } = open([
      p('aaaaaa', 'above'),
      grid(Array(80).fill('a ¦ b').join('‖')),
      p('bbbbbb', 'below'),
    ]);
    editor.goTo(`tttttt/${row(70)}/${column(1)}`);
    expect(editor.selection()).toEqual(caret(inCell(70, 1)));
    const { top, bottom } = td(70, 1).getBoundingClientRect();
    expect(top).toBeGreaterThan(0);
    expect(bottom).toBeLessThan(innerHeight);
    editor.goTo('tttttt');
    expect(editor.selection()).toEqual({ kind: 'part', part: 'tttttt' });
    // the check is older than the text: the part is still there
    editor.goTo(`tttttt/${row(99)}/${column(1)}`);
    expect(at()).toBe('0,1:0');
    editor.goTo(`gone/${row(1)}/${column(1)}`);
  });
  it('keeps the elements of cells whose rows and columns move', () => {
    const { editor, td } = open(nine, caret(inCell(1, 1)));
    const [e, line] = [td(1, 1), td(1, 1).firstElementChild];
    counted();
    for (const [name, op] of [
      ['row', 'back'],
      ['column', 'on'],
      ['row', 'before'],
      ['column', 'before'],
    ] as const)
      editor.run(name, { op });
    expect(td(1, 1)).toBe(e);
    expect(e.firstElementChild).toBe(line);
    // the empty cells of the new row and the new column, and nothing else
    expect(counted().lines).toBe(3 + 4);
  });
  it('keeps the elements of the lines around one that comes or goes', async () => {
    const { td } = open('one/two/three ¦ x', caret(inCell(0, 0, 1, 1)));
    const [first, , last] = td(0, 0).children;
    await keys('{Enter}');
    const now = td(0, 0).children;
    expect(Array.from(now, (e) => e.textContent)).toEqual(['one', 't', 'wo', 'three']);
    expect([now[0], now[3]]).toEqual([first, last]);
    await keys('{Backspace}');
    expect(Array.from(td(0, 0).children, (e) => e.textContent)).toEqual(['one', 'two', 'three']);
    expect(td(0, 0).children[2]).toBe(last);
  });
  it('shows a list in a cell as one', async () => {
    const { td } = open('x ¦ y', caret(inCell(0, 0, 0)));
    await keys('- ');
    await keys('{End}{Enter}z');
    expect(td(0, 0).querySelectorAll(':scope > ul > li')).toHaveLength(2);
    await keys('{Control>}]{/Control}');
  });
  it('scrolls to the side in its own frame, and shows the cell that somebody goes to', async () => {
    const { editor, root, td, part } = open([grid(Array(12).fill('Unbreakable').join('¦'))]);
    root.style.inlineSize = '20rem';
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    editor.run('select', caret(inCell(0, 0)));
    for (let i = 0; i < 11; i++) await keys('{Tab}');
    const [frame, cell] = [part('tttttt').getBoundingClientRect(), td(0, 11).getBoundingClientRect()];
    expect(cell.right).toBeLessThanOrEqual(frame.right + 1);
    expect(cell.left).toBeGreaterThanOrEqual(frame.left - 1);
    editor.run('select', caret(inCell(0, 11, 1)));
    for (let i = 0; i < 11; i++) await keys('{Shift>}{Tab}{/Shift}');
    expect(part('tttttt').scrollLeft).toBeLessThan(2);
  });
  it('is mended when another program takes one of its lines', async () => {
    const { td, table, root, errors } = open('one/two ¦ x', caret(inCell(0, 0, 1)));
    td(0, 0).children[1]?.remove();
    await settled();
    expect(Array.from(td(0, 0).children, (e) => e.textContent)).toEqual(['one', 'two']);
    td(0, 1).remove();
    await settled();
    expect(root.querySelectorAll('td')).toHaveLength(2);
    expect(table()).toBe('one/two ¦ x');
    expect(errors).toEqual([]);
  });
});

describe('arrows in a table', () => {
  it('go through the end of a cell into the next, and out behind the last', async () => {
    const { at } = open('a ¦ b ‖ c ¦ d', caret(inCell(0, 0, 1)));
    const way: string[] = [];
    for (let i = 0; i < 7; i++) {
      await keys('{ArrowRight}');
      way.push(at());
    }
    expect(way).toEqual(['0,1:0', '0,1:1', '1,0:0', '1,0:1', '1,1:0', '1,1:1', 'bbbbbb:0']);
    way.length = 0;
    for (let i = 0; i < 8; i++) {
      await keys('{ArrowLeft}');
      way.push(at());
    }
    expect(way).toEqual(['1,1:1', '1,1:0', '1,0:1', '1,0:0', '0,1:1', '0,1:0', '0,0:1', '0,0:0']);
    await keys('{ArrowLeft}');
    expect(at()).toBe('aaaaaa:5');
  });
  it('go to the cell below and above, and out at the edge', async () => {
    const { at } = open('a ¦ b ‖ c ¦ d/e', caret(inCell(0, 1, 1)));
    const way: string[] = [];
    for (const key of ['Down', 'Down', 'Down', 'Up', 'Up', 'Up', 'Up']) {
      await keys(`{Arrow${key}}`);
      way.push(at().replace(/:.*/, ''));
    }
    expect(way).toEqual(['1,1', '1,1/1', 'bbbbbb', '1,0', '0,0', 'aaaaaa', 'aaaaaa']);
  });
  it('go into the column under the caret', async () => {
    const { at, td, root, editor } = open([
      p('aaaaaa', 'words '.repeat(200)),
      grid(nine),
      p('bbbbbb', 'words '.repeat(200)),
    ]);
    const under = (): number =>
      [0, 1, 2].findIndex((x) => td(0, x).getBoundingClientRect().right > (editor.box('caret')?.x ?? 0));
    for (const x of [0, 1, 2]) {
      const line = root.firstElementChild!.getBoundingClientRect();
      await click([spot(td(0, x))[0], line.bottom - 4]);
      const down = under();
      await keys('{ArrowDown}');
      expect(at(), 'down').toMatch(new RegExp(`^0,${String(down)}:`));
      await click([spot(td(0, x))[0], root.lastElementChild!.getBoundingClientRect().top + 4]);
      const up = under();
      await keys('{ArrowUp}');
      expect(at(), 'up').toMatch(new RegExp(`^2,${String(up)}:`));
    }
  });
  it('with Shift select cells, one more or one less, as far as the table goes', async () => {
    const { at, root } = open(nine, caret(inCell(1, 1, 1)));
    await keys('{Shift>}{ArrowRight}{/Shift}');
    expect(at()).toBe('[1,1 1,2]');
    expect(picked(root)).toEqual(['e', 'f']);
    await keys('{Shift>}{ArrowRight}{ArrowDown}{ArrowDown}{/Shift}');
    expect(at()).toBe('[1,1 2,2]');
    await keys('{Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowUp}{ArrowUp}{ArrowUp}{/Shift}');
    expect(at()).toBe('[1,1 0,0]');
    await keys('{Shift>}{End}{/Shift}');
    expect(at()).toBe('[1,1 0,2]');
    await keys('{Shift>}{Home}{/Shift}');
    expect(picked(root)).toEqual(['a', 'b', 'd', 'e']);
    await keys('{ArrowRight}');
    expect(at()).toBe('0,0:0');
    expect(picked(root)).toEqual([]);
  });
  it('with Shift in a table from right to left select the cell on the side of the key', async () => {
    const { editor, root } = open(nine, cells(1, 1));
    root.dir = 'rtl';
    await keys('{Shift>}{ArrowLeft}{/Shift}');
    expect(editor.selection()).toEqual(cells(1, 1, 1, 2));
    await keys('{Shift>}{ArrowRight}{ArrowRight}{/Shift}');
    expect(editor.selection()).toEqual(cells(1, 1, 1, 0));
  });
  it('with Shift from the text above take the whole table along', async () => {
    const { at } = open(nine, caret({ part: 'aaaaaa', at: 5 }));
    await keys('{Shift>}{ArrowRight}{/Shift}');
    expect(at()).toBe('aaaaaa:5 tttttt:1');
    await keys('{Backspace}');
    expect(at()).toBe('aaaaaa:5');
  });
  it('leave a table that ends the text: there is a place behind it', async () => {
    const { at, editor } = open([grid('a')], caret(inCell(0, 0, 1)));
    await keys('{ArrowRight}');
    expect(at()).toBe('tttttt:1');
    await keys('x');
    expect(editor.parts().map((x) => x.kind)).toEqual(['table', 'paragraph']);
    await keys('{ArrowUp}{ArrowLeft}{ArrowLeft}');
    expect(at()).toBe('tttttt:0');
  });
});

describe('selected cells', () => {
  it('are selected by the mouse, and what is typed takes the place of all', async () => {
    const { at, td, root, table } = open(nine);
    await drag([spot(td(0, 1)), spot(td(1, 2))], () => {
      expect(at()).toBe('[0,1 1,2]');
      expect(picked(root)).toEqual(['b', 'c', 'e', 'f']);
      expect(getComputedStyle(td(0, 1).firstElementChild!, '::selection').backgroundColor).toBe('rgba(0, 0, 0, 0)');
    });
    expect(at(), 'and stay when it is let go').toBe('[0,1 1,2]');
    await keys('x');
    expect(table()).toBe('a ¦ x ¦  ‖ d ¦  ¦  ‖ g ¦ h ¦ i');
    expect(at()).toBe('0,1:1');
    await keys('{Control>}z{/Control}');
    expect(table()).toBe(nine);
    expect(at()).toBe('[0,1 1,2]');
  });
  it('end at the cell that is clicked, also when that is the head', async () => {
    const { at, td } = open(nine, cells(0, 0, 1, 1));
    await click(spot(td(1, 1), 0.3));
    expect(at()).toMatch(/^1,1:/);
  });
  it('grow and shrink by Shift and a click', async () => {
    const { at, td } = open(nine, caret(inCell(1, 1)));
    await click(spot(td(2, 2)), { shift: true });
    expect(at()).toBe('[1,1 2,2]');
    await click(spot(td(0, 1)), { shift: true });
    expect(at()).toBe('[1,1 0,1]');
    await click(spot(td(1, 1)), { shift: true });
    expect(at()).toBe('[1,1 1,1]');
  });
  it('are left by Escape and by Enter, and emptied by Backspace and Delete', async () => {
    const { at, table, editor } = open(nine, cells(0, 0, 0, 1));
    await keys('{Escape}');
    expect(at()).toBe('0,1:0');
    editor.run('select', cells(0, 0, 0, 1));
    await keys('{Enter}');
    expect(at()).toBe('0,1:0');
    editor.run('select', cells(0, 0, 0, 1));
    await keys('{Backspace}');
    expect(table()).toBe(' ¦  ¦ c ‖ d ¦ e ¦ f ‖ g ¦ h ¦ i');
    expect(at()).toBe('[0,0 0,1]');
    editor.run('select', cells(2, 0, 2, 2));
    await keys('{Delete}');
    expect(table()).toBe(' ¦  ¦ c ‖ d ¦ e ¦ f ‖  ¦  ¦ ');
  });
  it('have two handles where a finger selects, and only there', async () => {
    const { at, td, editor } = open(nine, cells(0, 0, 0, 1));
    const handle = (name: string): Element | null => document.querySelector(`[data-handle=${name}]`);
    expect(handle('from')).toBeNull();
    await touch([spot(td(2, 2))]);
    editor.run('select', cells(0, 0, 0, 1));
    const middle = (name: string): number[] => spot(handle(name)!).map(Math.round);
    expect(handle('from')?.getBoundingClientRect()).toMatchObject({ width: 44, height: 44 });
    // nobody who listens can do anything with them
    expect(handle('from')?.closest('[aria-hidden=true]')).not.toBeNull();
    const [a, b] = [td(0, 0).getBoundingClientRect(), td(0, 1).getBoundingClientRect()];
    // at the edge of the window a finger still finds it
    expect(middle('from')).toEqual([22, Math.round(a.top)]);
    expect(middle('to')).toEqual([b.right, b.bottom].map(Math.round));
    await touch([spot(handle('to')!), spot(td(1, 1)), spot(td(2, 2))]);
    expect(at()).toBe('[0,0 2,2]');
    await touch([spot(handle('from')!), spot(td(1, 2))]);
    expect(at()).toBe('[2,2 1,2]');
    // over the corner that stays
    await touch([spot(handle('to')!), spot(td(0, 1))]);
    expect(at()).toBe('[1,2 0,1]');
    // out of the table, and back into it
    await touch([spot(handle('to')!), spot(document.querySelector('[data-part=bbbbbb]')!), spot(td(2, 1))]);
    expect(at()).toBe('[0,1 2,1]');
    // a mouse beside the screen moves it on too, when it has left the handle at once
    const to = handle('to')!;
    const capture = vi.spyOn(to, 'setPointerCapture').mockReturnValue();
    to.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, bubbles: true, cancelable: true }));
    expect(capture).toHaveBeenCalledWith(7);
    await keys('{Escape}');
    expect(handle('from')).toBeNull();
  });
  it('are emptied by what is composed, and nothing of the cell with the caret is taken up', () => {
    const { table, root } = open(nine, cells(0, 0, 1, 1));
    const now = document.getSelection()!;
    expect(now.isCollapsed).toBe(true);
    expect(root.querySelector('td [data-ghost]')?.contains(now.anchorNode)).toBe(true);
    now.anchorNode!.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    expect(table()).toBe(' ¦  ¦ c ‖  ¦  ¦ f ‖ g ¦ h ¦ i');
  });
  it('are one line after three clicks', async () => {
    const { at, td } = open('one two/three ¦ b');
    await click(spot(td(0, 0).firstElementChild!, 0.01), { count: 3 });
    expect(at()).toBe('0,0:0 0,0:7');
  });
});

describe('what is beside a table', () => {
  it('is asked for by F2, in a cell, on cells and on the table', async () => {
    const onOpen = vi.fn();
    const { editor } = open(nine, caret(inCell(0, 0)), { onOpen });
    await keys('{F2}');
    editor.run('select', cells(0, 0, 1, 1));
    await keys('{F2}');
    editor.run('select', { kind: 'part', part: 'tttttt' });
    await keys('{F2}');
    expect(onOpen.mock.calls).toEqual([['table'], ['table'], ['table']]);
  });
  it('knows where rows, columns and cells are', () => {
    const { editor, td } = open(nine, cells(0, 0, 1, 1));
    const [a, e, h] = [td(0, 0), td(1, 1), td(2, 1)].map((x) => x.getBoundingClientRect()) as [
      DOMRect,
      DOMRect,
      DOMRect,
    ];
    const at = { part: 'tttttt', row: row(1), column: column(1) };
    expect(editor.box(at)?.toJSON()).toEqual(e.toJSON());
    expect(editor.box({ part: 'tttttt', row: row(1) })).toMatchObject({ top: e.top, bottom: e.bottom, left: a.left });
    expect(editor.box({ part: 'tttttt', column: column(1) })).toMatchObject({
      left: e.left,
      top: a.top,
      bottom: h.bottom,
    });
    expect(editor.box({ part: 'tttttt' })?.height).toBeGreaterThanOrEqual(h.bottom - a.top);
    expect(editor.box('selection')).toMatchObject({ left: a.left, top: a.top, right: e.right, bottom: e.bottom });
    for (const no of [
      { ...at, row: 'x' },
      { ...at, column: 'x' },
      { part: 'tttttt', row: 'x' },
      { part: 'x', column: 'x' },
    ])
      expect(editor.box(no), JSON.stringify(no)).toBeUndefined();
  });
  it('cannot be written in while the text can only be read', () => {
    const { editor, root } = open(nine, caret(inCell(0, 0)), { readOnly: true });
    expect(root.querySelector('p')?.isContentEditable).toBe(false);
    expect(editor.can('row', { op: 'after' })).toBe(false);
  });
});
