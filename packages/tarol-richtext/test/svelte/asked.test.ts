import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Found, Search } from '../../src/lib/svelte/index.js';
import { field, found, inText, p, select, status, text, tool } from './field.js';

const option = (name: string) => page.getByRole('option', { name: new RegExp(name) });
const options = () =>
  [...document.querySelectorAll('[role=option]')].map((o) => o.textContent.trim().replace(/\s+/g, ' '));
/** A search whose answers a test gives. */
function asked(): {
  search: Search;
  calls: {
    words: string;
    kinds: readonly string[];
    signal: AbortSignal;
    give(found: readonly Found[]): void;
    fail(): void;
  }[];
} {
  const calls: ReturnType<typeof asked>['calls'] = [];
  return {
    calls,
    search: (words, kinds, signal) =>
      new Promise((give, no) => {
        calls.push({
          words,
          kinds,
          signal,
          give,
          fail: () => {
            no(new Error('no'));
          },
        });
      }),
  };
}

describe('"@"', () => {
  it('shows the list at once, the arrows and Enter choose, and the name stands in the text', async () => {
    const shown = await field({ value: text(p('a', 'Ask ')), names: {} });
    await select(shown.editor, 'a', 4);
    await userEvent.keyboard('@');
    await expect.element(option('Driver')).toHaveAttribute('aria-selected', 'true');
    expect(options()).toEqual(['Driver Role', 'Dispatcher Role · Hall 2', 'Dock 3 Asset']);
    const list = page.getByRole('listbox', { name: 'What was found' });
    expect(shown.text.getAttribute('aria-controls')).toBe(list.element().id);
    expect(shown.text.getAttribute('aria-activedescendant')).toBe(option('Driver').element().id);
    expect(status()).toBe('3 found');
    inText(shown);
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(option('Dock 3')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expect.element(option('Dispatcher')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Enter}');
    expect(shown.editor.stored().parts[0]?.runs).toEqual([{ text: 'Ask ' }, { target: 'role', id: 'dispatcher' }]);
    // the page doesn't know the name yet
    expect(shown.text.querySelector('[data-target]')?.textContent).toBe('Dispatcher');
    expect(document.querySelector('[role=option]')).toBeNull();
    expect(shown.text.hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('a click chooses too, and Tab', async () => {
    const shown = await field({ value: text(p('a', 'Ask ')) });
    await select(shown.editor, 'a', 4);
    await userEvent.keyboard('@');
    await option('Dock 3').click();
    expect(shown.editor.stored().parts[0]?.runs?.[1]).toEqual({ target: 'asset', id: 'a1' });
    inText(shown);
    await userEvent.keyboard(' @dri');
    await vi.waitFor(() => {
      expect(options()).toEqual(['Driver Role']);
    });
    await userEvent.keyboard('{Tab}');
    expect(shown.editor.stored().parts[0]?.runs?.at(-1)).toEqual({ target: 'role', id: 'r1' });
    inText(shown);
  });

  it('Escape leaves what was typed, a blank directly behind the sign too, and leaving the field closes the list', async () => {
    const shown = await field({ value: text(p('a', 'Ask ')) });
    await select(shown.editor, 'a', 4);
    await userEvent.keyboard('@dri');
    await expect.element(option('Driver')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByRole('listbox')).not.toBeInTheDocument();
    expect(shown.editor.stored().parts[0]?.runs).toEqual([{ text: 'Ask @dri' }]);
    await userEvent.keyboard(' @');
    await expect.element(option('Driver')).toBeVisible();
    await userEvent.keyboard(' ');
    await expect.element(page.getByRole('listbox')).not.toBeInTheDocument();
    await userEvent.keyboard(' @');
    await expect.element(option('Driver')).toBeVisible();
    await page.getByLabelText('After').click();
    await expect.element(page.getByRole('listbox')).not.toBeInTheDocument();
  });

  it('the button asks as well', async () => {
    const shown = await field({ value: text(p('a', 'Ask ')) });
    await select(shown.editor, 'a', 4);
    if (!shown.editor.can('ask')) return; // the engine's `ask` comes with its page
    await tool('Link to something').click();
    await expect.element(option('Driver')).toBeVisible();
  });
});

describe('the search', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const type = (shown: Awaited<ReturnType<typeof field>>, words: string) => {
    shown.editor.run('insertText', { text: words });
  };
  /** What the list says, when it says something. */
  const says = () => document.querySelector('.t-asked p')?.textContent.trim().replace(/\s+/g, ' ');
  const now = () => new Promise((done) => requestAnimationFrame(done));

  it('is asked 150 ms after the last letter; an answer to older words is dropped, and its request ended', async () => {
    const { search, calls } = asked();
    vi.useRealTimers();
    const shown = await field({ value: text(p('a', 'Ask ')), search });
    await select(shown.editor, 'a', 4);
    await userEvent.keyboard('@');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    expect(calls.map((c) => [c.words, c.kinds])).toEqual([['', ['asset', 'role']]]);
    type(shown, 'd');
    vi.advanceTimersByTime(149);
    type(shown, 'r');
    vi.advanceTimersByTime(149);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.signal.aborted).toBe(true);
    vi.advanceTimersByTime(1);
    expect(calls.map((c) => c.words)).toEqual(['', 'dr']);
    calls[1]?.give(found.slice(0, 1));
    await now();
    expect(options()).toEqual(['Driver Role']);
    // late, to words that nobody asks for any more
    calls[0]?.give(found);
    await now();
    expect(options()).toEqual(['Driver Role']);
  });

  it('says that it takes long, that nothing was found, and that it failed, with another try', async () => {
    const { search, calls } = asked();
    vi.useRealTimers();
    const shown = await field({ value: text(p('a', 'Ask ')), search }, { lang: 'de' });
    await select(shown.editor, 'a', 4);
    await userEvent.keyboard('@');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    type(shown, 'x');
    vi.advanceTimersByTime(150);
    await now();
    expect(says()).toBeUndefined();
    vi.advanceTimersByTime(300);
    await now();
    expect(says()).toBe('Suche läuft …');
    calls.at(-1)?.fail();
    await now();
    expect(says()).toBe('Die Suche ist fehlgeschlagen. Erneut versuchen');
    vi.useRealTimers();
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    inText(shown);
    calls.at(-1)?.give([]);
    await now();
    expect(says()).toBe('Nichts gefunden für „x“');
    // Enter is Enter again
    await userEvent.keyboard('{Enter}');
    expect(shown.editor.parts()).toHaveLength(2);
  });

  it('gives at most 8, and none of a kind that the field doesn’t allow', async () => {
    vi.useRealTimers();
    const many = Array.from({ length: 12 }, (_, i) => ({
      target: i === 0 ? 'other' : 'asset',
      id: String(i),
      name: `Dock ${String(i)}`,
    }));
    const shown = await field({ value: text(p('a', 'Ask ')), search: () => Promise.resolve(many) });
    await select(shown.editor, 'a', 4);
    await userEvent.keyboard('@');
    await expect.element(option('Dock 1')).toBeVisible();
    expect(options()).toHaveLength(8);
    expect(options()[0]).toBe('Dock 1 Asset');
  });
});
