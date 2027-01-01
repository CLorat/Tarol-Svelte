import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Asked, EditorOptions, Lost } from '../../src/lib/editor.js';
import type { Part } from '../../src/lib/form/types.js';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());

const open = (parts: Part[], o: Partial<EditorOptions> = {}): Shown => {
  shown = show({ v: 1, parts }, o);
  shown.editor.focus();
  return shown;
};
const press = (on: Element, key: string, more: KeyboardEventInit = {}): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...more });
  on.dispatchEvent(e);
  return e;
};
const input = (inputType: string, data: string | null = null): void =>
  void document.activeElement?.dispatchEvent(
    new InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true }),
  );
const write = (text: string): void => {
  input('insertText', text);
};
const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const empty: Part = { id: 'aaaaaa', kind: 'paragraph', runs: [] };

/** What stands beside the text, such as a toolbar and a list of what was found, hears of these. */
describe('beside the text', () => {
  it('hears of a question, of what is typed for it, and of its end', () => {
    const heard: (Asked | null)[] = [];
    const { editor } = open([empty], { onAsked: (now) => heard.push(now) });
    for (const letter of '@Dr') write(letter);
    expect(heard.map((a) => a?.words)).toEqual(['', 'D', 'Dr']);
    expect(editor.box('asked')?.left).toBeLessThan(editor.box('caret')?.left ?? 0);
    editor.closeAsked();
    expect(heard.at(-1)).toBeNull();
    expect(editor.asked()).toBeNull();
    write('i');
    expect(heard).toHaveLength(4);
    expect(editor.stored().parts[0]?.runs).toEqual([{ text: '@Dri' }]);
  });

  it('may use a key while the question is open, and only then', () => {
    const onAskedKey = vi.fn((key: string) => key !== 'Tab');
    const { editor, root } = open([empty], { onAskedKey });
    press(root, 'ArrowDown');
    expect(onAskedKey).not.toHaveBeenCalled();
    write('@');
    expect(press(root, 'ArrowDown').defaultPrevented).toBe(true);
    // a phone sends no key for it
    input('insertParagraph');
    expect(onAskedKey.mock.calls).toEqual([['ArrowDown'], ['Enter']]);
    expect(editor.parts()).toHaveLength(1);
  });

  it('is asked for by a key, and the key stays the browser’s without an answer', () => {
    const onOpen = vi.fn();
    const picture: Part = { id: 'bbbbbb', kind: 'image', image: 'x' };
    const { editor, root } = open([empty, picture], { onOpen });
    expect(press(root, 'k', { ctrlKey: true, code: 'KeyK' }).defaultPrevented).toBe(true);
    press(root, 'F10', { altKey: true });
    editor.run('select', { kind: 'part', part: 'bbbbbb' });
    press(root, 'F2');
    expect(onOpen.mock.calls).toEqual([['link'], ['toolbar'], ['picture']]);
    shown?.end();
    expect(press(open([empty]).root, 'k', { ctrlKey: true, code: 'KeyK' }).defaultPrevented).toBe(false);
  });

  it('says what is covered, so that the caret isn’t left there', () => {
    const parts = Array.from({ length: 60 }, (_, i) => ({ ...empty, id: `part${String(i).padStart(2, '0')}` }));
    const covered = vi.fn(() => ({ above: 0, below: 200 }));
    const { editor } = open(parts, { covered });
    editor.run('select', {
      kind: 'text',
      anchor: { part: 'part40', at: 0 },
      head: { part: 'part40', at: 0 },
    });
    editor.run('insertText', { text: 'x' });
    expect(editor.box('caret')?.bottom).toBeLessThanOrEqual(innerHeight - 200);
    expect(covered).toHaveBeenCalled();
  });

  it('counts pictures that nobody can send', () => {
    const lost: Lost[] = [];
    const { root } = open([empty], { onLost: (l) => lost.push(l) });
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File(['x'], 'a.png', { type: 'image/png' }));
    root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    expect(lost.map((l) => l.pictures)).toEqual([1]);
  });
});

describe('what an application gives', () => {
  const picture: Part = { id: 'bbbbbb', kind: 'image', image: 'pic1' };
  it('may come later, or be another one: functions are asked when they are needed', async () => {
    const o: { -readonly [K in 'upload' | 'scope' | 'onFollow']?: EditorOptions[K] } = {};
    const { editor } = open([empty], {
      get upload() {
        return o.upload;
      },
      get scope() {
        return o.scope;
      },
    });
    const file = new Blob([Uint8Array.from(atob(pixel), (c) => c.charCodeAt(0))], { type: 'image/png' });
    expect(editor.upload([file])).toHaveLength(0);
    o.upload = () => Promise.resolve('new1');
    expect(editor.upload([file])).toHaveLength(1);
    await expect.poll(() => editor.parts().map((x) => x.image)).toContain('new1');
    const copied = (): string => {
      const clipboardData = new DataTransfer();
      editor.run('selectAll');
      document.activeElement?.dispatchEvent(
        new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }),
      );
      return clipboardData.getData('application/x-tarol-richtext+json');
    };
    o.scope = 'another';
    expect(JSON.parse(copied())).toMatchObject({ scope: 'another' });
  });
  it('the styles can change', () => {
    const line: Part = { id: 'aaaaaa', kind: 'paragraph', style: 'note', runs: [{ text: 'a' }] };
    const { editor, part } = open([line], { styles: { note: { color: 'rgb(1, 2, 3)' } } });
    expect(getComputedStyle(part('aaaaaa')).color).toBe('rgb(1, 2, 3)');
    const sheets = document.adoptedStyleSheets.length;
    editor.styles = { note: { color: 'rgb(4, 5, 6)' } };
    expect(getComputedStyle(part('aaaaaa')).color).toBe('rgb(4, 5, 6)');
    expect(document.adoptedStyleSheets).toHaveLength(sheets);
  });
  it('a picture that can’t come in while the text is saved is said', () => {
    const onLost = vi.fn();
    const { editor } = open([empty, picture], { onLost, upload: () => Promise.resolve('x'), readOnly: true });
    expect(editor.upload([new Blob()])).toEqual([]);
    expect(onLost.mock.calls.map(([lost]: Lost[]) => lost?.pictures)).toEqual([1]);
  });
  it('each command says what it takes, and a name of the application’s own takes anything', () => {
    const { editor } = open([empty]);
    // @ts-expect-error: text alone is no argument
    expect(editor.can('insertText', 'x')).toBe(false);
    // @ts-expect-error: and it needs one
    expect(editor.can('link')).toBe(false);
    expect(editor.can('bold')).toBe(true);
    expect(editor.can('mine', 7)).toBe(false);
  });
});

it('a text that nobody could store doesn’t come in, neither pasted nor by a phone’s keyboard', () => {
  const onLost = vi.fn();
  const { editor, root } = open([empty], { onLost });
  const long = 'x\n'.repeat(1501);
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', long);
  root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  write(long);
  expect(editor.parts()).toEqual([empty]);
  expect(onLost.mock.calls.map(([lost]: Lost[]) => lost?.tooLong)).toEqual([1, 1]);
});
