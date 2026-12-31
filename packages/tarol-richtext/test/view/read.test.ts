import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Part, Run } from '../../src/lib/form/types.js';
import { pageOf, show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());
const line = (id: string, ...runs: (Run | string)[]): Part => ({
  id,
  kind: 'paragraph',
  runs: runs.map((r) => (typeof r === 'string' ? { text: r } : r)),
});
function open(...parts: Part[]): Shown {
  shown = show({ v: 1, parts });
  shown.editor.focus();
  return shown;
}
const texts = ({ editor }: Shown): string[] =>
  editor.parts().map((p) => (p.runs ?? []).map((r) => r.text ?? '*').join(''));
const text = (of: Element): Text => document.createTreeWalker(of, NodeFilter.SHOW_TEXT).nextNode() as Text;
const caret = (node: Node, at: number): void => document.getSelection()?.setBaseAndExtent(node, at, node, at);
const say = (root: Element, inputType: string, o: InputEventInit = {}): boolean =>
  root.dispatchEvent(new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true, ...o }));

/** What a phone does whose keyboard can't be stopped: the event comes, the page changes, the event comes. */
function unstoppable(s: Shown, inputType: string, what: () => void): void {
  say(s.root, inputType, { cancelable: false });
  what();
  s.root.dispatchEvent(new InputEvent('input', { inputType, bubbles: true }));
}

describe('what another program writes into the page', () => {
  it('is taken over in one line while the focus is there: an autocorrection without an event', async () => {
    const s = open(line('a', 'one tow three'), line('b', 'x'));
    text(s.part('a')).data = 'one two three';
    await Promise.resolve();
    expect(texts(s)).toEqual(['one two three', 'x']);
    expect(s.editor.run('undo')).toBe(true);
    expect(texts(s)).toEqual(['one tow three', 'x']);
  });

  it('is put right if it wraps the words in elements of its own: a translation', async () => {
    const s = open(line('a', 'one'), line('b', 'two'));
    const before = pageOf(s.root);
    for (const id of ['a', 'b']) s.part(id).innerHTML = '<font style="vertical-align: inherit"><font>uno</font></font>';
    await Promise.resolve();
    expect(pageOf(s.root)).toBe(before);
    expect(texts(s)).toEqual(['one', 'two']);
  });

  it('is put right if nobody is in the text', async () => {
    const s = open(line('a', 'one'));
    s.root.blur();
    text(s.part('a')).data = 'none';
    await Promise.resolve();
    expect(texts(s)).toEqual(['one']);
    expect(s.part('a').textContent).toBe('one');
  });

  it('is put right if parts are gone, doubled or in another order', async () => {
    const s = open(line('a', 'one'), line('b', 'two'), line('c', 'three'));
    const before = pageOf(s.root);
    s.part('b').remove();
    s.root.append(s.part('a'), document.createElement('grammar-popup'));
    await Promise.resolve();
    expect(pageOf(s.root)).toBe(before);
    expect(texts(s)).toEqual(['one', 'two', 'three']);
  });

  it('is let alone after three times within a second, and said: two programs would fight for ever', async () => {
    const s = open(line('a', 'one'));
    s.root.blur();
    for (let i = 0; i < 6; i++) {
      text(s.part('a')).data = 'none';
      await Promise.resolve();
    }
    expect(s.part('a').textContent).toBe('none');
    expect(s.errors).toHaveLength(1);
    expect(texts(s)).toEqual(['one']);
  });

  it('doesn’t count within an own kind: that is the application’s', async () => {
    const s = open({ id: 'a', kind: 'demo.assets', alt: 'Servers', data: { type: 'server' } }, line('b', 'x'));
    s.part('a').append('more');
    await Promise.resolve();
    expect(s.part('a').textContent).toContain('more');
  });
});

describe('what can’t be stopped', () => {
  it('Enter that the browser did: the page is drawn again, and the command does it', () => {
    const s = open(line('a', 'one two'));
    caret(text(s.part('a')), 3);
    unstoppable(s, 'insertParagraph', () => {
      const copy = s.part('a').cloneNode() as HTMLElement;
      copy.textContent = ' two';
      text(s.part('a')).data = 'one';
      s.part('a').after(copy);
      caret(copy, 0);
    });
    expect(texts(s)).toEqual(['one', ' two']);
    expect(s.editor.selection()).toMatchObject({ head: { part: s.editor.parts()[1]?.id, at: 0 } });
    expect(s.root.children).toHaveLength(2);
  });

  it('Backspace that joined two parts', () => {
    const s = open(line('a', 'one'), line('b', 'two'));
    caret(text(s.part('b')), 0);
    unstoppable(s, 'deleteContentBackward', () => {
      s.part('a').append('two');
      s.part('b').remove();
    });
    expect(texts(s)).toEqual(['onetwo']);
    expect(s.editor.selection()).toMatchObject({ head: { part: 'a', at: 3 } });
  });

  it('Backspace that took a target out', () => {
    const s = open(line('a', 'x', { target: 'role', id: 'r1' }, 'y'));
    caret(s.part('a').lastChild as Node, 0);
    unstoppable(s, 'deleteContentBackward', () => s.part('a').querySelector('[data-target]')?.remove());
    expect(texts(s)).toEqual(['xy']);
  });
});

describe('an event of input', () => {
  it('that nobody knows is stopped', () => {
    const s = open(line('a', 'one'));
    caret(text(s.part('a')), 1);
    for (const type of ['formatFontColor', 'insertHorizontalRule', 'insertFromYank', 'formatSetBlockTextDirection'])
      expect(say(s.root, type)).toBe(false);
    expect(texts(s)).toEqual(['one']);
  });

  it('of the browser’s own menu does the same as ours', () => {
    const s = open(line('a', 'one'));
    document.getSelection()?.setBaseAndExtent(text(s.part('a')), 0, text(s.part('a')), 3);
    expect(say(s.root, 'formatBold')).toBe(false);
    expect(s.editor.parts()[0]?.runs).toEqual([{ text: 'one', bold: true }]);
    say(s.root, 'historyUndo');
    expect(s.editor.parts()[0]?.runs).toEqual([{ text: 'one' }]);
  });
});

describe('an editor', () => {
  it('works without a page, and shows what it has when it gets one', () => {
    const { editor } = (shown = show({ v: 1, parts: [line('a', 'one')] }));
    const unmount = editor.mount(document.createElement('div'));
    unmount();
    editor.run('select', { kind: 'text', anchor: { part: 'a', at: 3 }, head: { part: 'a', at: 3 } });
    editor.run('insertText', { text: '!' });
    const host = document.createElement('div');
    editor.mount(host);
    expect(host.textContent).toBe('one!');
  });

  it('tells about each change once, also about one that the listener makes', () => {
    const onChange = vi.fn(() => {
      if (onChange.mock.calls.length === 1) editor.run('insertText', { text: '?' });
    });
    const { editor } = (shown = show({ v: 1, parts: [line('a', 'one')] }, { onChange }));
    editor.run('insertText', { text: '!' });
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(editor.stored().parts[0]?.runs).toEqual([{ text: '!?one' }]);
  });

  it('that can only be read has no caret, says so, and still shows what is loaded', () => {
    const s = (shown = show({ v: 1, parts: [line('a', 'one')] }, { readOnly: true }));
    expect(s.root.isContentEditable).toBe(false);
    expect(s.root.getAttribute('aria-readonly')).toBe('true');
    expect(s.editor.run('insertText', { text: 'x' })).toBe(false);
    s.editor.load({ v: 1, parts: [line('b', 'two')] });
    expect(s.root.textContent).toBe('two');
    s.editor.readOnly = false;
    expect(s.root.isContentEditable).toBe(true);
    expect(s.root.hasAttribute('aria-readonly')).toBe(false);
  });

  it('of a text of a newer version can only be read', () => {
    const s = (shown = show({ v: 2, parts: [line('a', 'one')] }));
    expect(s.root.isContentEditable).toBe(false);
    expect(s.editor.run('insertText', { text: 'x' })).toBe(false);
  });

  it('leaves the focus where it is when the application runs a command', () => {
    const s = open(line('a', 'one'));
    const search = document.createElement('input');
    document.body.append(search);
    search.focus();
    s.editor.run('kind', { kind: 'bullet' });
    expect(document.activeElement).toBe(search);
    search.remove();
  });

  it('takes the focus back from a control that a command takes out of the text', () => {
    const box: Part = { id: 'b', kind: 'demo.check', level: 1, alt: '[ ]', runs: [{ text: 'two' }] };
    const s = open(line('a', 'one'), box);
    s.root.querySelector('input')?.focus();
    expect(document.activeElement).not.toBe(s.root);
    s.editor.run('kind', { kind: 'bullet' });
    expect(document.activeElement).toBe(s.root);
  });

  it('that is over listens to nothing any more', () => {
    const s = (shown = show({ v: 1, parts: [line('a', 'one')] }));
    const { root } = s;
    s.editor.destroy();
    // nor does anything of it stay in the page
    expect(root.isConnected).toBe(false);
    expect(document.querySelector('[data-richtext],[data-richtext-layer]')).toBeNull();
    document.body.append(root);
    expect(say(root, 'formatBold')).toBe(true);
    root.remove();
  });

  it('a click on the words of an own object selects it, one on its field does not', () => {
    const table: Part = { id: 'b', kind: 'demo.assets', alt: 'All', data: { type: 'machine' } };
    const s = open(line('a', 'one'), table);
    const press = (on: Element): boolean =>
      on.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    const own = s.part('b');
    const button = document.createElement('button');
    own.append(button);
    press(button);
    expect(s.editor.selection()).toMatchObject({ kind: 'text' });
    press(own);
    expect(s.editor.selection()).toEqual({ kind: 'part', part: 'b' });
  });

  it('shows the part of an error, with the caret in it', () => {
    const s = open(line('a', 'one'), line('b', 'two'));
    s.editor.goTo('b');
    expect(s.editor.selection()).toMatchObject({ head: { part: 'b', at: 0 } });
    expect(document.activeElement).toBe(s.root);
  });

  it('follows a link in a new tab, and asks the application about a target', () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    const s = open(line('a', { text: 'site', link: 'https://a.example' }, { target: 'role', id: 'r1' }));
    const click = (of: Element | null, ctrlKey = true): boolean => {
      for (const name of ['mousedown', 'mouseup'])
        of?.dispatchEvent(new MouseEvent(name, { ctrlKey, bubbles: true, cancelable: true }));
      // true: the browser would go to the address itself, and what isn't stored yet would be gone
      return !!of?.dispatchEvent(new MouseEvent('click', { ctrlKey, bubbles: true, cancelable: true }));
    };
    expect(click(s.root.querySelector('a'), false)).toBe(false);
    expect(opened).not.toHaveBeenCalled();
    expect(click(s.root.querySelector('a'))).toBe(false);
    expect(opened).toHaveBeenCalledExactlyOnceWith('https://a.example', '_blank', 'noopener,noreferrer');
    // who only reads follows a link with a click alone, also in a new tab
    s.editor.readOnly = true;
    expect(click(s.root.querySelector('a'), false)).toBe(false);
    expect(opened).toHaveBeenCalledTimes(2);
    s.end();
    const onFollow = vi.fn();
    const t = (shown = show({ v: 1, parts: [line('a', { target: 'role', id: 'r1' })] }, { onFollow }));
    click(t.root.querySelector('[data-target]'));
    expect(onFollow).toHaveBeenCalledWith({ target: 'role', id: 'r1' });
    opened.mockRestore();
  });
});

describe('a paste', () => {
  const paste = (s: Shown, piece: object, words: string): void => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('application/x-tarol-richtext+json', JSON.stringify(piece));
    clipboardData.setData('text/plain', words);
    s.root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  };
  const all = { v: 1, open: [false, false] };

  it('of a piece without a name gets ids of its own, though nothing was cut yet', () => {
    const s = open(line('a', 'one'));
    paste(s, { ...all, parts: [line('forged', 'x'), line('second', 'y')] }, 'x');
    expect(texts(s)).toEqual(['x', 'yone']);
    expect(s.editor.parts().map((p) => p.id)).not.toContain('forged');
  });

  it('of an own kind that fails is a part all the same, and the application hears of it', () => {
    const demo = {
      name: 'demo',
      blocks: [
        {
          kind: 'demo.check',
          place: 'line' as const,
          check: () => undefined,
          alt: (): string => {
            throw new Error('no words');
          },
          draw: () => ({ update: () => undefined, destroy: () => undefined }),
        },
      ],
    };
    shown = show({ v: 1, parts: [line('a')] }, { extensions: [demo] });
    shown.editor.focus();
    paste(shown, { ...all, parts: [{ ...line('b', 'x'), kind: 'demo.check', level: 1 }] }, 'the words');
    expect(texts(shown)).toEqual(['x']);
    expect(shown.errors).toEqual([new Error('no words')]);
  });
});

describe('while a word is composed', () => {
  const compose = (s: Shown, name: string): boolean =>
    s.root.dispatchEvent(new CompositionEvent(name, { bubbles: true }));

  it('the line is let alone until the end, and then drawn as it should be', async () => {
    const s = open(line('a', 'one', { target: 'role', id: 'r1' }));
    caret(text(s.part('a')), 3);
    compose(s, 'compositionstart');
    const node = text(s.part('a'));
    node.data = 'onex';
    caret(node, 4);
    await Promise.resolve();
    s.editor.names = { role: { r1: 'Other' } };
    expect(s.part('a').firstChild).toBe(node);
    expect(texts(s)).toEqual(['onex*']);
    compose(s, 'compositionend');
    expect(s.part('a').textContent).toContain('Other');
    s.editor.run('undo');
    expect(texts(s)).toEqual(['one*']);
  });

  it('a translation of the page ends it, and nothing of it gets into the text', async () => {
    const s = open(line('a', 'one'), line('b', 'two'));
    const before = pageOf(s.root);
    caret(text(s.part('a')), 3);
    compose(s, 'compositionstart');
    for (const id of ['a', 'b']) {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- it is what the translation puts in
      const font = document.createElement('font');
      font.textContent = 'uno';
      s.part(id).replaceChildren(font);
    }
    await Promise.resolve();
    expect(pageOf(s.root)).toBe(before);
    expect(texts(s)).toEqual(['one', 'two']);
  });

  it('it is over when the caret goes into another line, though nobody says so', async () => {
    const s = open(line('a', 'one'), line('b', 'two'));
    caret(text(s.part('a')), 3);
    compose(s, 'compositionstart');
    caret(text(s.part('b')), 3);
    document.dispatchEvent(new Event('selectionchange'));
    text(s.part('b')).data = 'two!';
    await Promise.resolve();
    expect(texts(s)).toEqual(['one', 'two!']);
  });
});
