import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { toJson } from '../../src/lib/form/normal.js';
import { all } from '../view/page.js';
import { field, frame, inText, p, select, status, text, tool } from './field.js';

const long = (id: string, n: number) => p(id, 'x'.repeat(n));

describe('the value', () => {
  it('is set only when the text changes, in normal form', async () => {
    const { editor, values } = await field({
      value: { v: 1, parts: [{ id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'a' }, { text: 'b' }] }] },
    });
    expect(values).toHaveLength(1);
    await select(editor, 'aaaaaa', 2);
    // an empty paragraph at the end is no change of what is stored
    await userEvent.keyboard('{Enter}');
    await frame();
    expect(values).toHaveLength(1);
    await userEvent.keyboard('c');
    await frame();
    expect(values).toHaveLength(2);
    expect(toJson(values[1]!)).toBe(toJson(editor.stored()));
    expect(values[1]?.parts[0]?.runs).toEqual([{ text: 'ab' }]);
  });

  it('from outside it is another text, and the history begins anew; the same one again is no change', async () => {
    const { editor, set } = await field();
    await select(editor, 'a', 0, 5);
    await tool('Bold').click();
    set({ value: JSON.parse(JSON.stringify(editor.stored())) as ReturnType<typeof text> });
    await frame();
    expect(editor.can('undo')).toBe(true);
    set({ value: text(p('n', 'New')) });
    await frame();
    expect(editor.stored().parts.map((x) => x.id)).toEqual(['n']);
    expect(editor.can('undo')).toBe(false);
  });

  it('what is saved may stay although the rules don’t allow it, and `stored` says what is saved', async () => {
    const bold = text(p('aaaaaa', '', { runs: [{ text: 'Close', bold: true }] }));
    const { editor, set } = await field({ value: bold, stored: text(), rules: {} });
    expect(editor.errors()).toHaveLength(1);
    set({ stored: bold });
    expect(editor.errors()).toHaveLength(0);
    // something to do it is all the same, and the line below the text says so
    expect(editor.toDos()).toHaveLength(1);
    await expect.element(page.getByRole('button', { name: '1 thing to do' })).toBeVisible();
  });

  it('other rules and other names count at once', async () => {
    const {
      editor,
      set,
      text: root,
    } = await field({
      value: text(p('a', '', { runs: [{ target: 'role', id: 'x' }] })),
      rules: { bold: true, targets: ['role'] },
    });
    expect(root.textContent).toContain('[Role]');
    set({ names: { role: { x: 'Planner' } }, rules: { italic: true } });
    await frame();
    expect(root.textContent).toContain('Planner');
    expect(editor.rules).toEqual({ italic: true });
    await expect.element(tool('Italic')).toBeVisible();
    await expect.element(tool('Bold')).not.toBeInTheDocument();
  });
});

describe('the field', () => {
  it('has a name, a hint and an error that a screen reader hears, and a click on the name goes to the text', async () => {
    const shown = await field({ description: 'For whoever loads', error: 'Say what to do.', required: true });
    const { text: root } = shown;
    await expect.element(page.getByRole('textbox', { name: 'Guide' })).toBeVisible();
    const said = root
      .getAttribute('aria-describedby')
      ?.split(' ')
      .map((id) => document.getElementById(id)?.textContent.trim());
    const leave =
      'In a list and in a table Tab indents. Escape and then Tab leave the text. Alt+F10 goes to the buttons.';
    expect(said).toEqual(['For whoever loads', 'Say what to do.', leave]);
    expect([root.getAttribute('aria-invalid'), root.getAttribute('aria-required')]).toEqual(['true', 'true']);
    await page.getByText(/^Guide/).click();
    inText(shown);
    shown.set({ error: undefined });
    expect(root.hasAttribute('aria-invalid')).toBe(false);
  });

  it('read only the text can be read and nothing be changed; the bar is there and off', async () => {
    const { editor, set, text: root } = await field();
    await select(editor, 'a', 0, 5);
    set({ readOnly: true });
    await frame();
    expect(root.getAttribute('aria-readonly')).toBe('true');
    const on = [...document.querySelectorAll('[data-tool] > button:not([aria-disabled=true])')].map((b) =>
      b.getAttribute('aria-label'),
    );
    expect(on).toEqual(['More']);
    set({ readOnly: false });
    await frame();
    await expect.element(tool('Bold')).not.toHaveAttribute('aria-disabled');
  });

  it('a text of a newer version is said to be one, and isn’t touched', async () => {
    const { mount, unmount } = await import('svelte');
    const { FormattedTextEditor } = await import('../../src/lib/svelte/index.js');
    const app = mount(FormattedTextEditor, {
      target: document.body,
      props: { value: { v: 2, parts: [] }, rules: all, label: 'Guide' },
    });
    await expect
      .element(page.getByText('This text was written with a newer version. It can’t be changed here.'))
      .toBeVisible();
    expect(document.querySelector('[role=textbox]')).toBeNull();
    await unmount(app);
  });
});

describe('what is to do, and the limits', () => {
  it('nothing to do, nothing said', async () => {
    await field({ value: text(p('aaaaaa', 'One')) });
    await new Promise((done) => setTimeout(done, 500));
    expect(document.querySelector('.t-line')?.textContent.trim()).toBe('');
  });

  it('a list of what keeps the text from being saved, each leading there', async () => {
    const shown = await field({
      value: text(p('aaaaaa', 'One', { style: 'gone' }), p('bbbbbb', '', { runs: [{ target: 'vehicle', id: 'v1' }] })),
      stored: text(),
    });
    const open = page.getByRole('button', { name: '2 things to do' });
    await expect.element(open).toHaveAttribute('aria-expanded', 'false');
    await open.click();
    await expect
      .element(page.getByRole('button', { name: 'The style “Gone” isn’t possible in this text.' }))
      .toBeVisible();
    await page.getByRole('button', { name: '“Vehicle” isn’t possible in this text.' }).click();
    inText(shown);
    expect(shown.editor.selection()).toMatchObject({ head: { part: 'bbbbbb' } });
    shown.editor.run('delete', {});
    shown.editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: 0 }, head: { part: 'aaaaaa', at: 0 } });
    shown.editor.run('style', null);
    await expect.element(open).not.toBeInTheDocument();
  });

  it.each([
    [79, undefined, false],
    [82, '82% of the length is used', false],
    [100, '100% of the length is used', false],
    [101, '1 letter too many: the text can’t be saved.', true],
  ])('%i of 100 letters', async (n, says, error) => {
    await field({ value: text(long('aaaaaa', n)), rules: { max: 100 } });
    await new Promise((done) => setTimeout(done, 450));
    const line = document.querySelector(error ? '.t-head .t-told' : '.t-line span');
    expect(line?.textContent.trim()).toBe(says);
    expect(line?.classList.contains('t-error') ?? false).toBe(error);
  });

  it('pictures are counted, and with 20 no more can come', async () => {
    const pictures = Array.from({ length: 20 }, (_, i) => ({
      id: `pict${String(i).padStart(2, '0')}`,
      kind: 'image',
      image: 'pic1',
    }));
    await field({ value: text(...pictures) });
    await expect.element(page.getByText('20 of 20 pictures are used')).toBeVisible();
    await expect.element(tool('Picture: a text has at most 20')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('what didn’t come along', () => {
  /** What a copy puts on the clipboard, pasted into the same field under other rules. */
  const lose = async (value: ReturnType<typeof text>, lang: 'de' | 'en' = 'en') => {
    const shown = await field({ value }, { lang });
    const send = (type: 'copy' | 'paste', clipboardData: DataTransfer) =>
      shown.text.dispatchEvent(new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true }));
    const copied = new DataTransfer();
    shown.editor.focus();
    shown.editor.run('selectAll');
    send('copy', copied);
    const again = new DataTransfer();
    for (const type of copied.types) again.setData(type, copied.getData(type));
    shown.set({ rules: {}, value: text() });
    await frame();
    send('paste', again);
    await frame();
    return shown;
  };

  it('content: a line for each sort that stays until it is closed', async () => {
    const shown = await lose(
      text(
        p('h', 'Title', { kind: 'heading', level: 1 }),
        p('l', '', { runs: [{ text: 'here', link: 'https://example.org' }] }),
      ),
    );
    const line = page.getByText('1 heading became plain text.', { exact: true });
    await expect.element(line).toBeVisible();
    expect(status()).toBe('1 link became plain words. 1 heading became plain text.');
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();
    await frame();
    await expect.element(line).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect.element(line).not.toBeInTheDocument();
    inText(shown);
  });

  it('only looks: a line that goes by itself', async () => {
    const styled = text(p('a', '', { runs: [{ text: 'here', style: 'term' }] }), p('b', 'Two'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    await lose(styled, 'de');
    const line = () => document.querySelector('.t-lost p')?.textContent;
    expect(line()).toBe('Schriften und andere Gestaltung wurden weggelassen.');
    vi.advanceTimersByTime(6000);
    vi.useRealTimers();
    await frame();
    expect(line()).toBeUndefined();
  });
});
