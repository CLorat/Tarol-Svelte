import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Drawing, Drawn, Extension } from '../../src/lib/extension.js';
import type { Part, Run } from '../../src/lib/form/types.js';
import { changeOf } from '../../src/lib/model/change.js';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());

const events: string[] = [];
const fail = (): never => {
  throw new Error('no');
};
/** Draws a button that says which one it is, and writes down what happens to it. */
const button = (host: HTMLElement, first: Drawn): Drawing => {
  const name = first.alt;
  const e = document.createElement('button');
  e.textContent = name;
  e.tabIndex = -1;
  host.append(e);
  events.push(`+${name}`);
  return {
    update: () => undefined,
    destroy: () => void events.push(`-${name}`),
    focus: () => {
      e.focus();
    },
  };
};
const own: Extension = {
  name: 'own',
  blocks: [
    { kind: 'own.line', place: 'line', draw: button },
    { kind: 'own.thing', place: 'object', draw: button },
  ],
  inlines: [{ kind: 'own.sign', draw: button }],
};
const rules = {
  tables: true,
  images: true,
  blocks: ['own.line', 'own.thing', 'bad.line'],
  inlines: ['own.sign'],
  bold: true,
};
const line = (id: string, ...runs: Run[]): Part => ({ id, kind: 'paragraph', runs });
const sign = (alt: string): Run => ({ inline: 'own.sign', alt });
const open = (parts: Part[], extension = own): Shown => {
  events.length = 0;
  shown = show({ v: 1, parts }, { extensions: [extension], rules });
  shown.editor.focus();
  return shown;
};
const press = (on: Element, key: string): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true });
  on.dispatchEvent(e);
  return e;
};

describe('an own kind', () => {
  it('is let go when it leaves the page, wherever it stood', () => {
    const cell = (run: Run) => ({ lines: [{ kind: 'paragraph', runs: [run] }] });
    const s = open([
      { ...line('a', { text: 'x' }), kind: 'own.line', level: 1, alt: 'line' },
      { id: 'b', kind: 'own.thing', alt: 'thing' },
      line('c', sign('sign'), sign('other')),
      { id: 'd', kind: 'table', columns: [{ id: 'k' }], rows: [{ id: 'r', cells: [cell(sign('cell'))] }] },
      line('e', { text: 'end' }),
    ]);
    expect(events).toEqual(['+line', '+thing', '+sign', '+other', '+cell']);
    events.length = 0;
    s.editor.run('select', { kind: 'text', anchor: { part: 'c', at: 0 }, head: { part: 'c', at: 1 } });
    s.editor.run('backspace');
    expect(events).toEqual(['-sign']);
    s.editor.run('selectAll');
    s.editor.run('backspace');
    // the first line stays what it is, without its words
    expect(events.slice(1).sort()).toEqual(['-cell', '-other', '-thing']);
    s.editor.run('undo');
    events.length = 0;
    s.end();
    expect(events.sort()).toEqual(['-cell', '-line', '-other', '-thing']);
  });

  it('is let go with the line of a cell that it stands in', () => {
    const lines = ['one', 'two'].map((alt) => ({ kind: 'paragraph', runs: [sign(alt)] }));
    const table = { id: 'd', kind: 'table', columns: [{ id: 'k' }], rows: [{ id: 'r', cells: [{ lines }] }] };
    const s = open([table]);
    expect(events).toEqual(['+one', '+two']);
    events.length = 0;
    const at = { part: 'd', row: 'r', column: 'k' };
    s.editor.run('select', { kind: 'text', anchor: { ...at, line: 0, at: 1 }, head: { ...at, line: 1, at: 1 } });
    s.editor.run('backspace');
    expect(events).toEqual(['-two']);
  });

  it('hears that the text can only be read, and that it can be written again', () => {
    const heard: string[] = [];
    const told: Extension = {
      name: 'own',
      blocks: [
        {
          kind: 'own.thing',
          place: 'object',
          draw: (_, first) => {
            const hear = ({ editing }: Drawn): void => void heard.push(editing ? 'write' : 'read');
            hear(first);
            return { update: hear, destroy: () => undefined };
          },
        },
      ],
    };
    const { editor } = open([{ id: 'b', kind: 'own.thing', alt: 'thing' }], told);
    editor.readOnly = true;
    editor.readOnly = false;
    expect(heard).toEqual(['write', 'read', 'write']);
  });

  it('that fails anywhere is told to the application, and the text goes on', () => {
    const bad: Extension = {
      name: 'bad',
      blocks: [
        {
          kind: 'bad.line',
          place: 'line',
          draw: () => ({ update: fail, destroy: fail }),
          check: fail,
          alt: fail,
          targets: fail,
        },
      ],
      commands: { 'bad.run': { run: fail, on: fail } },
      inputRules: [{ at: /^!$/, run: 'bad.run' }],
    };
    const s = open(
      [line('aaaaaa', { text: 'one' }), { ...line('bbbbbb', { text: 'two' }), kind: 'bad.line', level: 1 }],
      bad,
    );
    expect(s.editor.can('bad.run')).toBe(false);
    expect(s.editor.on('bad.run')).toBe(false);
    expect(s.editor.run('bad.run')).toBe(false);
    s.editor.goTo('bbbbbb');
    expect(s.editor.run('insertText', { text: '!' })).toBe(true);
    expect(s.editor.toDos().map((e) => e.code)).toEqual(['Text.Data']);
    expect(s.editor.run('kind', { kind: 'paragraph' })).toBe(true);
    expect(s.part('bbbbbb').textContent).toBe('!two');
    s.editor.load({ v: 1, parts: [line('cccccc')] });
    expect(s.part('cccccc').textContent).toBe('');
    // each of them is told, but not again and again: `can` is asked after every key
    const told = s.errors.length;
    expect(told).toBeGreaterThanOrEqual(6);
    s.editor.can('bad.run');
    expect(s.errors).toHaveLength(told);
  });

  it('is reached by F2, and left by Escape: Tab goes past it', () => {
    const s = open([
      { ...line('a', { text: 'x' }), kind: 'own.line', level: 1, alt: 'line' },
      { id: 'b', kind: 'own.thing', alt: 'thing' },
      line('c', sign('sign')),
      line('d', { text: 'end' }),
    ]);
    const caret = (part: string, at = 0, to = at): void =>
      void s.editor.run('select', { kind: 'text', anchor: { part, at }, head: { part, at: to } });
    const reached = (): string | null => {
      s.root.focus();
      expect(press(s.root, 'F2').defaultPrevented).toBe(document.activeElement !== s.root);
      return document.activeElement === s.root ? null : (document.activeElement?.textContent ?? null);
    };
    caret('a', 1);
    expect(reached()).toBe('line');
    press(document.activeElement!, 'Escape');
    expect(document.activeElement).toBe(s.root);
    expect(s.editor.selection()).toMatchObject({ head: { part: 'a', at: 1 } });
    s.editor.run('select', { kind: 'part', part: 'b' });
    expect(reached()).toBe('thing');
    caret('c', 0, 1);
    expect(reached()).toBe('sign');
    caret('d');
    expect(reached()).toBeNull();
    // who has a use for Escape keeps it: a list that closes
    caret('a', 1);
    reached();
    const box = document.activeElement!;
    box.addEventListener('keydown', (e) => {
      e.preventDefault();
    });
    press(box, 'Escape');
    expect(document.activeElement).toBe(box);
  });
});

describe('an object', () => {
  const picture: Part = { id: 'p', kind: 'image', image: 'pic1' };

  it('is told when it is selected and when it goes: nobody hears it otherwise', () => {
    const told: string[] = [];
    shown = show(
      { v: 1, parts: [line('a', { text: 'one' }), picture, line('b', { text: 'two' })] },
      { onObject: (what, part) => void told.push(`${what} ${part.id}`) },
    );
    const { editor } = shown;
    editor.focus();
    editor.run('select', { kind: 'part', part: 'p' });
    editor.run('select', { kind: 'part', part: 'p' });
    expect(told).toEqual(['selected p']);
    editor.run('move', { by: -1 });
    expect(told).toEqual(['selected p']);
    editor.run('backspace');
    expect(told).toEqual(['selected p', 'removed p']);
    editor.run('undo');
    editor.run('selectAll');
    editor.run('insertText', { text: 'x' });
    expect(told.slice(2)).toEqual(['selected p', 'removed p']);
  });

  it('a picture without a description has the name that the application gives it', () => {
    shown = show({ v: 1, parts: [picture] }, { names: { image: { pic1: 'hall.jpg' } } });
    const img = shown.root.querySelector('img')!;
    expect(img.alt).toBe('hall.jpg');
    expect(shown.root.querySelector('figcaption')?.textContent).toBe('');
    shown.editor.names = {};
    expect(img.alt).toBe('[image]');
  });

  it('a picture of another store is not pasted, one of the same is', () => {
    const paste = (scope: string): number => {
      const onLost = vi.fn();
      const s = show({ v: 1, parts: [line('a')] }, { scope: 'here', onLost });
      const clipboardData = new DataTransfer();
      const piece = { v: 1, piece: 'x', scope, open: [false, false], parts: [picture] };
      clipboardData.setData('application/x-tarol-richtext+json', JSON.stringify(piece));
      s.editor.focus();
      s.root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
      const { length } = s.editor.parts().filter((p) => p.kind === 'image');
      expect(onLost).toHaveBeenCalledTimes(length ? 0 : 1);
      s.end();
      return length;
    };
    expect(paste('there')).toBe(0);
    expect(paste('here')).toBe(1);
  });

  it('a picture that comes late is not shown under the name of another', async () => {
    const pixel = (n: number): string => `data:image/gif;base64,R0lGODlhAQABAAAAACw=#${String(n)}`;
    const answers = new Map<string, () => void>();
    shown = show(
      { v: 1, parts: [picture] },
      {
        image: (id) =>
          new Promise((done) => {
            answers.set(id, () => {
              done({ url: pixel(id === 'pic1' ? 1 : 2), width: 1, height: 1 });
            });
          }),
        extensions: [
          {
            name: 'other',
            commands: { 'other.picture': { run: (state) => changeOf(state).set('p', { image: 'pic2' }) } },
          },
        ],
      },
    );
    const img = shown.root.querySelector('img')!;
    expect(shown.editor.run('other.picture')).toBe(true);
    answers.get('pic2')?.();
    await expect.poll(() => img.src).toBe(pixel(2));
    answers.get('pic1')?.();
    await new Promise((r) => setTimeout(r, 20));
    expect(img.src).toBe(pixel(2));
  });
});
