import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { demo } from '../../lab/demo.js';
import type { FormattedText, Part, Picture, Row, Run } from '../../src/lib/editor.js';
import { FormattedTextView, type FormattedTextViewProps } from '../../src/lib/svelte/index.js';
import words from '../corpus/words.json' with { type: 'json' };
import { names } from '../play.js';
import { show as engine } from '../view/page.js';
import { p, show as render, text } from './field.js';

const show = (props: FormattedTextViewProps, more?: Parameters<typeof render>[2]) =>
  render(FormattedTextView, { ...props }, more);
const root = () => document.querySelector<HTMLElement>('.t-root [data-richtext]')!;
describe('the reading view', () => {
  it('has lists within lists, with a picture within its step, and the numbers count on behind it', () => {
    show({
      text: text(
        p('t', 'Loading', { kind: 'heading', level: 1 }),
        p('a', 'One', { kind: 'number', level: 1 }),
        { id: 'i', kind: 'image', image: 'x', level: 1 },
        p('b', 'Deeper', { kind: 'bullet', level: 2 }),
        p('c', 'Two', { kind: 'number', level: 1 }),
        p('d', 'Five', { kind: 'number', level: 1, start: 5 }),
      ),
    });
    expect(root().querySelector('h2')?.textContent).toBe('Loading');
    const [first, second] = root().querySelectorAll(':scope > ol > li');
    expect(first?.querySelector('figure')).not.toBeNull();
    expect(first?.querySelector('ul > li')?.textContent.trim()).toBe('Deeper');
    expect(second?.textContent.trim()).toBe('Two');
    expect([...root().querySelectorAll('ol > li')].map((li) => (li as HTMLLIElement).value)).toEqual([1, 2, 5]);
  });

  it('shows the same words as the editor, for every text of the corpus', async () => {
    for (const { name, text: t } of words.words as unknown as { name: string; text: FormattedText }[]) {
      const editor = engine(t, { names });
      render(FormattedTextView, {
        text: t,
        names,
        kinds: [demo],
        image: () => Promise.resolve({ url: 'data:,', width: 1, height: 1 }),
      });
      await Promise.resolve();
      flushSync();
      const drawn = [...document.querySelectorAll('.t-root [data-richtext]')].at(-1)!;
      for (const { id } of t.parts) {
        const [read, written] = [drawn, editor.root].map((e) => e.querySelector(`[data-part="${id}"]`));
        // what needs a newer version says so to a reader, and what it is to a writer
        if (read?.hasAttribute('data-newer') || written?.textContent.startsWith('[paragraph]')) continue;
        // blanks between elements are drawing, a line and a cell end in both somewhere else; a kind without a name is `[Role]` here
        const words = (e: Element | null | undefined) =>
          e?.textContent.replace(/[\s\u200b\u2060\ufeff]+/g, '').toLowerCase();
        expect(words(read), `${name}: ${id}`).toBe(words(written));
      }
      editor.end();
    }
  });

  it('a piece of a newer version is said, never left out', () => {
    show({ text: text(p('a', '', { runs: [{ text: 'a ' }, { emoji: 'wave' } as Run] })) });
    expect(root().textContent).toBe('a […]');
    expect(root().querySelector('[title]')?.getAttribute('title')).toBe('This part needs a newer version.');
  });

  it('the rank of its headings is what the page needs', () => {
    show({ rank: 4, text: text(...[1, 2, 3].map((level) => p(`h${String(level)}`, 'x', { kind: 'heading', level }))) });
    expect([...root().children].map((e) => e.localName)).toEqual(['h4', 'h5', 'h6']);
  });

  it('nothing in a text becomes markup, and an address that isn’t one is words', () => {
    show({
      text: text(
        p('a', '<img src=x onerror=alert(1)>', { alt: '<b>' }),
        p('b', '', {
          runs: [
            // eslint-disable-next-line no-script-url -- it must be words
            { text: 'bad', link: 'javascript:alert(1)' },
            { text: 'good', link: 'https://example.org' },
          ],
        }),
        { id: 'c', kind: '"><script>', runs: [{ text: 'odd' }] },
      ),
    });
    expect(root().querySelector('img, script')).toBeNull();
    const links = [...root().querySelectorAll('a')];
    expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.rel, a.target])).toEqual([
      ['good', 'https://example.org', 'noopener noreferrer', '_blank'],
    ]);
    expect(root().textContent).toContain('This part needs a newer version.');
  });

  it('a target has the name of this reader and leads where the application says, without either it is said as its kind', () => {
    const run = (id: string): Part => p(id, '', { runs: [{ target: 'role', id }] });
    show({
      text: text(run('r1'), run('unknown')),
      names,
      href: (target: string, id: string) => (id === 'r1' ? `#/${target}/${id}` : undefined),
    });
    expect(root().querySelector('a')?.getAttribute('href')).toBe('#/role/r1');
    expect(root().querySelector('[data-part=unknown]')?.textContent.trim()).toBe('[Role]');
  });

  it('a wide table moves in a frame that the keys reach', () => {
    const line: Pick<Row, 'cells'> = { cells: [{ lines: [{ kind: 'paragraph', runs: [{ text: 'x' }] }] }] };
    show({
      text: text({
        id: 't',
        kind: 'table',
        head: true,
        columns: [{ id: 'c' }],
        rows: [
          { id: 'r', ...line },
          { id: 's', ...line },
        ],
      }),
    });
    const frame = page.getByRole('region', { name: 'Table, 1 column' });
    expect(frame.element().getAttribute('tabindex')).toBe('0');
    expect(root().querySelectorAll('th')).toHaveLength(1);
    expect(root().querySelectorAll('td')).toHaveLength(1);
  });

  it('a newer version of the format is said to be one', async () => {
    show({ text: { v: 2, parts: [] } });
    await expect
      .element(page.getByText('This text was written with a newer version and can’t be shown here.'))
      .toBeVisible();
  });
});

describe('a picture', () => {
  const picture = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>';
  const one = text({ id: 'a', kind: 'image', image: 'x', alt: 'The lever' });

  it('opens large by a click or Enter, and Escape gives the focus back', async () => {
    show({ text: one, image: () => Promise.resolve({ url: picture, width: 40, height: 20 }) });
    const open = page.getByRole('button', { name: 'Show larger: The lever' });
    await open.click();
    await expect.element(page.getByRole('dialog', { name: 'The lever' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(open).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Escape}');
    await expect.element(open).toHaveFocus();
  });

  it('not found, or with nobody to ask, it says so and keeps its description', async () => {
    const shown = show({ text: one, image: () => Promise.reject(new Error('gone')) });
    await expect.element(page.getByText('The picture can’t be shown. (The lever)')).toBeVisible();
    shown.set({ image: undefined });
    await expect.element(page.getByText('The picture can’t be shown. (The lever)')).toBeVisible();
  });

  it('an answer for a picture that isn’t shown any more is dropped', async () => {
    const gives: ((p: Picture) => void)[] = [];
    const image = vi.fn(() => new Promise<Picture>((give) => gives.push(give)));
    const shown = show({ text: one, image, enlarge: false });
    shown.set({ text: text({ id: 'a', kind: 'image', image: 'y', alt: 'The door' }) });
    gives[1]?.({ url: `${picture}#second`, width: 40, height: 20 });
    gives[0]?.({ url: `${picture}#first`, width: 40, height: 20 });
    await expect.element(page.getByRole('img', { name: 'The door' })).toHaveAttribute('src', `${picture}#second`);
  });
});
