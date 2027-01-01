import { describe, expect, it, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import type { Picture } from '../../src/lib/editor.js';
import type { TextPartChange } from '../../src/lib/form/comparison.js';
import { FormattedTextComparison, FormattedTextView } from '../../src/lib/svelte/index.js';
import { cells, grid, inCell } from '../grid.js';
import { field, frame, p, select, show, text, tool, type Shown } from './field.js';

declare module 'vitest/browser' {
  interface BrowserCommands {
    media(value: 'print' | 'screen'): Promise<void>;
  }
}

// What people looked for and didn't find, or saw and misread.

const image = { id: 'i', kind: 'image', image: 'pic1' };
const step = { kind: 'number', level: 1 };
const box = (e: Element | null): DOMRect => e!.getBoundingClientRect();
const paste = async (shown: Shown, html: string): Promise<void> => {
  const data = new DataTransfer();
  data.setData('text/html', html);
  shown.text.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  await frame();
};
const pictured = (): Promise<Picture> =>
  Promise.resolve({
    url: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"/>',
    width: 400,
    height: 300,
  });

describe('what a paste lost', () => {
  it('stands with the toolbar until it is closed, and each place where a picture was is marked', async () => {
    const upload = vi.fn(() => Promise.resolve('new1'));
    const shown = await field({ upload });
    await select(shown.editor, 'b', 6);
    await paste(shown, '<p>one</p><p><img src="file:///C:/a.png" alt="Valve"></p><p>two</p>');
    const lost = page.getByText(/^1 picture didn’t come along/);
    await expect.element(lost).toBeVisible();
    expect(lost.element().closest('.t-head')).not.toBeNull();
    await expect.element(page.getByText('Picture missing', { exact: true })).toBeVisible();
    await expect.element(page.getByText('1 picture is missing and is not saved.')).toBeVisible();
    expect(shown.editor.stored().parts.some((x) => x.kind === 'image')).toBe(false);
    await page.getByRole('button', { name: 'Choose a file' }).click();
    await commands.files(['valve.png']);
    await vi.waitFor(() => {
      expect(shown.editor.stored().parts.map((x) => x.image ?? x.runs?.[0]?.text)).toEqual([
        'Close the door',
        'Secondone',
        'new1',
        'two',
      ]);
    });
    await expect.element(page.getByText('1 picture is missing and is not saved.')).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect.element(lost).not.toBeInTheDocument();
  });
});

describe('the bar of a picture', () => {
  const props = { value: text(p('a', 'Lower the bridge', step), { ...image, level: 1 }), image: pictured };
  it('covers nothing of its step, and stays within the picture', async () => {
    const { editor } = await field(props);
    await vi.waitFor(() => {
      expect(box(document.querySelector('[data-part=i] img')).height).toBeGreaterThan(200);
    });
    editor.run('select', { kind: 'part', part: 'i' });
    await frame();
    await frame();
    const bar = box(page.getByRole('group', { name: 'Picture' }).element());
    expect(bar.top).toBeGreaterThanOrEqual(box(document.querySelector('[data-part=a]')).bottom);
    expect(bar.top).toBeGreaterThanOrEqual(box(document.querySelector('[data-part=i]')).top);
    expect(bar.bottom).toBeLessThanOrEqual(box(document.querySelector('[data-part=i]')).bottom);
  });
  it('keeps its open menu while another picture is on its way, and says what can be done now', async () => {
    let told: ((part: number) => void) | undefined;
    const { editor } = await field({
      value: text(p('a', 'One'), image, p('b', 'Two')),
      image: pictured,
      upload: (_, how) => {
        told = how.progress;
        return new Promise(() => undefined);
      },
    });
    await commands.files(['x.png']);
    editor.run('select', { kind: 'part', part: 'i' });
    await frame();
    const bar = page.getByRole('group', { name: 'Picture' });
    await bar.getByRole('button', { name: 'More' }).click();
    const up = bar.getByRole('menuitem', { name: 'Move up' });
    await expect.element(up).toBeVisible();
    await vi.waitFor(() => {
      expect(told).toBeDefined();
    });
    told?.(0.4);
    await frame();
    await frame();
    await expect.element(up).toBeVisible();
    await up.click();
    await bar.getByRole('button', { name: 'More' }).click();
    await expect.element(up).toHaveAttribute('aria-disabled', 'true');
  });
});

it('the address of a link stands below the link, not below the whole text', async () => {
  const linked = p('a', '', { runs: [{ text: 'See ' }, { text: 'the plan', link: 'https://example.org/plan' }] });
  const more = Array.from({ length: 60 }, (_, i) => p(`x${String(i)}`, 'more'));
  const { editor } = await field({ value: text(linked, ...more) });
  await select(editor, 'a', 7);
  await frame();
  const line = box(document.querySelector('[data-part=a]'));
  const link = box(page.getByText('https://example.org/plan').element());
  expect(link.top).toBeGreaterThanOrEqual(line.bottom);
  expect(link.top).toBeLessThan(line.bottom + 30);
  await expect.element(page.getByRole('button', { name: 'Change' })).toBeVisible();
});

it('the first Escape closes the menu of a grip, the next one lets the cells go', async () => {
  const { editor } = await field({ value: text(grid('a ¦ b ‖ c ¦ d'), p('a', 'x')) });
  editor.focus();
  editor.run('select', { kind: 'text', anchor: inCell(0, 0), head: inCell(0, 0) });
  await frame();
  await page.getByRole('button', { name: 'Row' }).click();
  const item = page.getByRole('menuitem', { name: 'Row below' });
  await expect.element(item).toBeVisible();
  expect(editor.selection().kind).toBe('cells');
  await userEvent.keyboard('{Escape}');
  await expect.element(item).not.toBeInTheDocument();
  expect(editor.selection().kind).toBe('cells');
  await userEvent.keyboard('{Escape}');
  expect(editor.selection().kind).toBe('text');
});

describe('the description of a picture', () => {
  it('is applied by Enter, and the hint says where it stands', async () => {
    const shown = await field({ value: text(p('a', 'One'), image) });
    shown.editor.focus();
    shown.editor.run('select', { kind: 'part', part: 'i' });
    await frame();
    await userEvent.keyboard('{F2}');
    await expect.element(page.getByText('Stands under the picture and is read aloud')).toBeVisible();
    await userEvent.keyboard('The lever{Enter}');
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(shown.editor.stored().parts[1]?.alt).toBe('The lever');
  });
});

it('behind the last picture the toolbar says that text is written there', async () => {
  const { editor } = await field({ value: text(p('a', 'One', step), { ...image, level: 1 }) });
  editor.focus();
  editor.run('select', { kind: 'text', anchor: { part: 'i', at: 1 }, head: { part: 'i', at: 1 } });
  await frame();
  await expect.element(tool(/^Kind of paragraph/)).toHaveTextContent('Text');
});

describe('a menu', () => {
  it('stays in the window, wherever the toolbar of a phone is, and uses the room there is', async () => {
    await page.viewport(360, 400);
    const shown = await field({ value: text(p('a', 'One')) });
    await select(shown.editor, 'a', 1);
    for (const name of ['More', 'Text look']) {
      await tool(name).click();
      const menu = [...document.querySelectorAll('[role=menu]')].find((m) => m.matches(':popover-open'))!;
      const { left, right, top, bottom } = box(menu);
      expect([left >= 0, right <= 360, top >= 0, bottom <= 400], name).toEqual([true, true, true, true]);
      await userEvent.keyboard('{Escape}');
    }
    await page.viewport(1000, 800);
    await frame();
    shown.editor.run('insertTable', { rows: 2, columns: 2, head: true });
    await frame();
    await tool('Table').click();
    const menu = document.querySelector('[data-tool=table] [role=menu]')!;
    expect(menu.scrollHeight, 'nothing of it is cut').toBe(menu.clientHeight);
  });
});

describe('letters twice as large on a phone', () => {
  it('leave the address of a link to be read, and its dialog within its frame', async () => {
    await page.viewport(360, 640);
    document.documentElement.style.fontSize = '200%';
    try {
      const linked = p('a', '', { runs: [{ text: 'See ' }, { text: 'the plan', link: 'https://example.org/plan' }] });
      const { editor } = await field({ value: text(linked) });
      await select(editor, 'a', 7);
      await frame();
      expect(box(page.getByText('https://example.org/plan').element()).width).toBeGreaterThan(200);
      await page.getByRole('button', { name: 'Change' }).click();
      const dialog = page.getByRole('dialog').element();
      await frame();
      expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    } finally {
      document.documentElement.style.fontSize = '';
      await page.viewport(1000, 800);
    }
  });
});

describe('what the application changes later', () => {
  it('counts at once: its picture and its sender, the name, the language and the styles', async () => {
    const shown = await field({ value: text(p('a', 'One', { style: 'note' })), styles: {} });
    const upload = vi.fn(() => Promise.resolve('late1'));
    const late = vi.fn(pictured);
    shown.set({ upload, image: late, label: 'Other', lang: 'fr', styles: { note: { 'font-style': 'italic' } } });
    await frame();
    expect([shown.text.getAttribute('aria-label'), shown.text.lang]).toEqual(['Other', 'fr']);
    expect(getComputedStyle(document.querySelector('[data-part=a]')!).fontStyle).toBe('italic');
    await commands.files(['x.png']);
    await vi.waitFor(() => {
      expect(shown.editor.stored().parts.some((x) => x.image === 'late1')).toBe(true);
    });
    expect(upload).toHaveBeenCalledOnce();
    shown.set({ value: text({ ...image, image: 'pic9' }) });
    await vi.waitFor(() => {
      expect(late).toHaveBeenCalledWith('pic9');
    });
  });
  it('a name is no other picture: it is asked for once, and stays open as large as the window', async () => {
    const ask = vi.fn(pictured);
    const { set } = show(FormattedTextView, { text: text({ ...image, alt: 'Hall' }), image: ask, names: {} });
    await page.getByRole('button', { name: /Hall/ }).click();
    await expect.element(page.getByRole('dialog', { name: 'Hall' })).toBeVisible();
    set({ names: { role: { r1: 'Driver' } } });
    await frame();
    await expect.element(page.getByRole('dialog', { name: 'Hall' })).toBeVisible();
    expect(ask).toHaveBeenCalledOnce();
  });
});

it('on paper a field is its text alone', async () => {
  const shown = await field({ value: text(p('a', 'One'), image), image: pictured });
  shown.editor.focus();
  shown.editor.run('select', { kind: 'part', part: 'i' });
  await frame();
  await commands.media('print');
  try {
    await frame();
    expect(getComputedStyle(document.querySelector('.t-head')!).display).toBe('none');
    expect(getComputedStyle(document.querySelector('.t-over')!).display).toBe('none');
    expect(box(shown.text).height).toBeGreaterThan(50);
    // it was written in just before
    expect(document.activeElement).toBe(shown.text);
    expect(getComputedStyle(shown.text.closest('.t-field')!).outlineStyle).toBe('none');
  } finally {
    await commands.media('screen');
  }
});

describe('the comparison', () => {
  const same = (part: ReturnType<typeof p>): TextPartChange => ({ op: 'same', after: part });
  it('has what belongs to a step below its words, and the number that the step has in the text', () => {
    const parts = [
      same(p('a', 'one', step)),
      same(p('b', 'deep', { kind: 'number', level: 2 })),
      same(p('c', 'deeper', { kind: 'number', level: 3 })),
      same({ ...image, level: 1 }),
      { op: 'added' as const, after: p('d', 'two', step) },
    ];
    show(FormattedTextComparison, { comparison: { changed: 1, rough: false, parts }, onlyChanges: false });
    const signs = [...document.querySelectorAll('.t-sign')].map((e) => e.textContent.trim());
    expect(signs).toEqual(['1.', 'a.', 'i.', '2.']);
    const left = [...document.querySelectorAll('.t-content')].map((e) => Math.round(box(e).left));
    expect(left[3], 'the picture').toBe(left[0]);
    expect(left[1]).toBeGreaterThan(left[0]!);
  });
  it('calls the level of a heading so, and says which change it is at', async () => {
    const parts = [
      {
        op: 'changed' as const,
        what: ['level'],
        before: p('a', 'x', { kind: 'heading', level: 2 }),
        after: p('a', 'x', { kind: 'heading', level: 1 }),
      },
      { op: 'added' as const, after: p('d', 'two') },
    ];
    show(FormattedTextComparison, { comparison: { changed: 2, rough: false, parts } });
    await expect.element(page.getByText('Heading: was level 2, is level 1')).toBeVisible();
    await expect.element(page.getByText('2 changes', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Next change' }).click();
    await page.getByRole('button', { name: 'Next change' }).click();
    await expect.element(page.getByText('2 of 2 changes')).toBeVisible();
  });
});

describe('a field that leaves the page', () => {
  it('stops what is being sent, and hears nothing any more', async () => {
    let signal: AbortSignal | undefined;
    const shown = await field({
      upload: (_, how) => {
        signal = how.signal;
        return new Promise(() => undefined);
      },
    });
    shown.editor.focus();
    await commands.files(['x.png']);
    await vi.waitFor(() => {
      expect(signal?.aborted).toBe(false);
    });
    await shown.end();
    expect(signal?.aborted).toBe(true);
    await new Promise((done) => setTimeout(done, 50));
    const frames = vi.spyOn(window, 'requestAnimationFrame');
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(frames).not.toHaveBeenCalled();
    frames.mockRestore();
  });
});

describe('small things that nobody would notice until they are gone', () => {
  it('a text that the server refused is said to be wrong, also without words beside the field', async () => {
    const shown = await field({ refused: [{ path: 'parts.0', code: 'Text.Data', detail: '' }] });
    expect(shown.text.getAttribute('aria-invalid')).toBe('true');
    shown.set({ refused: [] });
    await frame();
    expect(shown.text.hasAttribute('aria-invalid')).toBe(false);
  });
  it('the same file can be chosen twice', async () => {
    const shown = await field({ value: text(p('a', 'One')), upload: () => Promise.resolve('new1') });
    await select(shown.editor, 'a', 3);
    await commands.files(['x.png']);
    expect(document.querySelector<HTMLInputElement>('input[type=file]')!.value, 'else it says nothing').toBe('');
  });
  it('a button that is off does nothing', async () => {
    const { editor } = await field({ value: text(p('a', 'One'), image) });
    editor.focus();
    editor.run('select', { kind: 'part', part: 'i' });
    await frame();
    const link = tool('Web address');
    await expect.element(link).toHaveAttribute('aria-disabled', 'true');
    (link.element() as HTMLElement).click();
    await frame();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  });
  it('a grip takes all rows that are selected', async () => {
    const { editor } = await field({ value: text(grid('a ¦ b ‖ c ¦ d ‖ e ¦ f'), p('a', 'x')) });
    editor.focus();
    editor.run('select', cells(0, 0, 1, 0));
    await frame();
    await page.getByRole('button', { name: 'Row' }).click();
    expect(editor.selection()).toEqual(cells(0, 0, 1, 1));
    await page.getByRole('menuitem', { name: 'Remove 2 rows' }).click();
    expect(editor.stored().parts[0]?.rows).toHaveLength(1);
  });
  it('an address is no answer to the form around the text', async () => {
    const { editor } = await field();
    await select(editor, 'a', 0, 5);
    const sent = vi.fn((e: Event) => {
      e.preventDefault();
    });
    document.body.addEventListener('submit', sent);
    await userEvent.keyboard('{Control>}k{/Control}');
    await page.getByRole('textbox', { name: 'Address' }).fill('example.org');
    await userEvent.keyboard('{Enter}');
    document.body.removeEventListener('submit', sent);
    expect(editor.stored().parts[0]?.runs?.[0]?.link).toBe('https://example.org');
    expect(sent).not.toHaveBeenCalled();
  });
  it('the grid for a table ends at its edges', async () => {
    const { editor } = await field();
    await select(editor, 'a', 2);
    await tool('Table').click();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowLeft}{ArrowLeft}{ArrowLeft}{Enter}');
    const table = editor.stored().parts[1];
    expect([table?.rows?.length, table?.columns?.length]).toEqual([1, 1]);
  });
});
