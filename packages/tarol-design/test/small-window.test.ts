// Popups and headings in a small window, and an Escape that a Combobox in a dialog uses (docs/migration/meridian-requests-2.md).
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import Small from './fixtures/Small.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  window.scrollTo(0, 0);
  await page.viewport(1024, 768);
});
async function render(width: number, height: number, props: ComponentProps<typeof Small> = {}): Promise<void> {
  await page.viewport(width, height);
  app = mount(Small, { target: document.body, props });
  flushSync();
}
const artist = () => page.getByRole('combobox', { name: 'Artist' });
const listbox = () => document.querySelector<HTMLElement>('.t-listbox:popover-open')!;
const values = () => JSON.parse(document.querySelector('[data-testid=values]')?.textContent ?? '{}') as object;
const frames = () => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));

/** That an element is inside the window, and inside `frame` when it scrolls there. */
function expectInView(el: Element | null | undefined, frame?: Element): void {
  const box = el!.getBoundingClientRect();
  const { top, bottom } = frame?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
  expect(box.top).toBeGreaterThanOrEqual(Math.max(top, 0) - 0.5);
  expect(box.bottom).toBeLessThanOrEqual(Math.min(bottom, window.innerHeight) + 0.5);
}

describe('the list of a combobox in a small window', () => {
  it('scrolls to the option the arrows are at', async () => {
    await render(1024, 768);
    await userEvent.click(artist());
    const active = () => document.querySelector('.t-option[data-active]');
    for (let i = 0; i < 15; i++) await userEvent.keyboard('{ArrowDown}');
    expect(active()?.textContent.trim()).toBe('Artist 15');
    expectInView(active(), listbox());
    for (let i = 0; i < 15; i++) await userEvent.keyboard('{ArrowUp}');
    expect(active()?.textContent.trim()).toBe('Artist 40'); // round the start to the end
    expectInView(active(), listbox());
    expect(window.scrollY).toBe(0);
  });

  it('stays below the input where there is room, and goes above it where there is none', async () => {
    await render(1024, 768, { top: 300 });
    const input = artist().element().getBoundingClientRect();
    await userEvent.click(artist());
    await frames();
    expect(listbox().getBoundingClientRect().top).toBeGreaterThanOrEqual(input.bottom);
    await unmount(app!);
    await render(1024, 768, { top: 600 });
    await userEvent.click(artist());
    await frames();
    expect(listbox().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      artist().element().getBoundingClientRect().top,
    );
    expectInView(listbox());
  });

  it.each([20, 130, 230])(
    'takes the roomier side of a low window, whole and not over the input (at %d px)',
    async (top) => {
      await render(800, 330, { top });
      await userEvent.click(artist());
      await frames();
      const [list, input] = [listbox().getBoundingClientRect(), artist().element().getBoundingClientRect()];
      expectInView(listbox());
      expect(list.bottom <= input.top || list.top >= input.bottom).toBe(true);
      expect(list.height).toBeGreaterThan(Math.min(256, Math.max(input.top, window.innerHeight - input.bottom)) - 12);
      expect(list.width).toBeCloseTo(input.width, 0);
      await expectAccessible();
    },
  );
});

describe('Escape in a combobox inside a dialog', () => {
  it('closes the list, then empties the text, then closes the dialog', async () => {
    await render(1024, 768);
    await page.getByRole('button', { name: 'Open' }).click();
    const painter = page.getByRole('combobox', { name: 'Painter' });
    const dialog = document.querySelector('dialog')!;
    await userEvent.click(painter);
    await userEvent.keyboard('Artist 1');
    expect(listbox()).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(listbox()).toBeNull();
    expect(dialog.open).toBe(true);
    await expect.element(painter).toHaveValue('Artist 1');
    await userEvent.keyboard('{Escape}');
    expect(dialog.open).toBe(true);
    await expect.element(painter).toHaveValue('');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog.open).toBe(false);
  });

  it('closes a dialog at once whose box was not used, and keeps its choice', async () => {
    await render(1024, 768, { initial: '4' });
    await page.getByRole('button', { name: 'Open' }).click();
    const painter = page.getByRole('combobox', { name: 'Painter' });
    expect(document.activeElement).toBe(painter.element()); // where the dialog starts
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => document.querySelector('dialog')?.open).toBe(false);
    expect(values()).toEqual({ artist: '4' });
    // used and left, it is as one not used
    await page.getByRole('button', { name: 'Open' }).click();
    await userEvent.keyboard('{ArrowDown}{Escape}{Tab}');
    painter.element().focus();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => document.querySelector('dialog')?.open).toBe(false);
    expect(values()).toEqual({ artist: '4' });
  });
});

describe('a long menu', () => {
  it.each([
    [768, 0],
    [768, 330],
    [768, 600],
    [600, 200],
    [330, 20],
    [330, 90],
    [330, 180],
  ])('fits a window of %d px and scrolls to its items (button at %d px)', async (height, top) => {
    await render(800, height, { top });
    const button = page.getByRole('button', { name: 'Actions' });
    await button.click();
    await frames();
    const menu = document.querySelector('[role=menu]')!;
    expectInView(menu);
    const [box, own] = [menu.getBoundingClientRect(), button.element().getBoundingClientRect()];
    expect(box.bottom <= own.top || box.top >= own.bottom).toBe(true);
    await userEvent.keyboard('{End}');
    expect(document.activeElement?.textContent.trim()).toBe('Artist 40');
    expectInView(document.activeElement, menu);
    await expectAccessible();
    await userEvent.keyboard('{Enter}');
    expect(values()).toMatchObject({ chosen: '39' });
  });
});

describe('a menu with long entries', () => {
  const word = 'Donaudampfschifffahrtsgesellschaft'.repeat(3);
  const sentence = 'Send the painting to the restorer at once, with everything that hangs beside it in the hall';

  it.each([
    [320, 0],
    [320, 110],
    [320, 230],
    [360, 130],
    [1024, 0],
    [1024, 500],
    [1024, 930],
  ])('stays in a window of %d px and shows every letter (button at %d px)', async (width, left) => {
    // below the button while there is room, over it at the window's end
    for (const [height, top] of [
      [740, 90],
      [740, 320],
      [330, 90],
      [740, 620],
    ] as const) {
      await render(width, height, { left, top, entries: ['Edit', word, sentence] });
      const button = page.getByRole('button', { name: 'Actions' });
      await button.click();
      await frames();
      const menu = document.querySelector('[role=menu]')!;
      const [box, own] = [menu.getBoundingClientRect(), button.element().getBoundingClientRect()];
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      expectInView(menu);
      expect(menu.scrollWidth).toBe(menu.clientWidth);
      expect(top === 620 ? own.top - box.bottom : box.top - own.bottom).toBeCloseTo(4, 0); // a little off the button
      // no narrow column of letters where the window has more room than one side of the button
      expect(box.width).toBeGreaterThan(Math.min(480, width - 20) - 1);
      await unmount(app!);
      app = undefined;
    }
  });

  it('opens beside its button as before when its entries are short', async () => {
    await render(1024, 768, { left: 400, entries: ['Edit', 'Delete'] });
    const button = page.getByRole('button', { name: 'Actions' });
    await button.click();
    await frames();
    const box = document.querySelector('[role=menu]')!.getBoundingClientRect();
    expect(box.left).toBeCloseTo(button.element().getBoundingClientRect().left, 0);
    expect(box.width).toBe(160); // 10rem
  });
});

describe('a letter in a menu', () => {
  it('moves to the next entry that begins with it, round the end, and passes over one that is off', async () => {
    await render(1024, 768, { entries: ['Edit', 'Away', 'archive', 'Übersetzen', 'Add', 'Delete'] });
    await page.getByRole('button', { name: 'Actions' }).click();
    const at = () => document.activeElement?.textContent.trim();
    const typed = async (key: string) => {
      await userEvent.keyboard(key);
      return at();
    };
    expect(at()).toBe('Edit');
    expect([await typed('a'), await typed('A'), await typed('a')]).toEqual(['archive', 'Add', 'archive']);
    expect(await typed('d')).toBe('Delete');
    // the test's keyboard has no such key and would only insert the letter
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ü', bubbles: true }));
    expect(at()).toBe('Übersetzen');
    expect(await typed('x')).toBe('Übersetzen'); // none: it stays
    expect(await typed('{Control>}d{/Control}')).toBe('Übersetzen'); // a shortcut is no letter
    expect(await typed('{Alt>}d{/Alt}')).toBe('Übersetzen');
    expect(await typed('{End}')).toBe('Delete');
    await userEvent.keyboard('e{Enter}');
    expect(values()).toMatchObject({ chosen: '0' });
  });
});

describe('a menu that is cut', () => {
  const fade = () => getComputedStyle(document.querySelector('[role=menu]')!, '::after').opacity;
  it('uses all the room there is, and its last item fades while more of them follow', async () => {
    await render(800, 768);
    await page.getByRole('button', { name: 'Actions' }).click();
    await frames();
    const menu = document.querySelector('[role=menu]')!;
    expect(menu.getBoundingClientRect().bottom).toBeGreaterThan(740);
    expect(fade()).toBe('1');
    await userEvent.keyboard('{End}');
    await frames();
    expect(fade()).toBe('0');
  });
  it('doesn’t fade when everything is in it', async () => {
    await render(800, 2000);
    await page.getByRole('button', { name: 'Actions' }).click();
    await frames();
    const menu = document.querySelector('[role=menu]')!;
    expect(menu.scrollHeight).toBe(menu.clientHeight);
    expect(fade()).toBe('0');
  });
});

describe('a long label', () => {
  it('of a field breaks inside a word instead of leaving a phone', async () => {
    const label = 'Donaudampfschifffahrtsgesellschaft'.repeat(2).slice(0, 60);
    await render(320, 640, { label });
    expect(document.documentElement.scrollWidth).toBe(window.innerWidth);
    const box = document.querySelector('label')!.getBoundingClientRect();
    expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    expect(box.height).toBeGreaterThan(30); // two lines: nothing is cut off
    await expect.element(page.getByRole('combobox', { name: label })).toBeVisible();
  });
});

describe('a long heading', () => {
  it('of a dialog breaks inside a word instead of leaving a phone', async () => {
    await render(320, 640, { title: 'Informationssicherheitsbeauftragte'.repeat(3).slice(0, 80) });
    await page.getByRole('button', { name: 'Open' }).click();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    const close = page.getByRole('button', { name: 'Close' }).element().getBoundingClientRect();
    expect(close.right).toBeLessThanOrEqual(dialog.getBoundingClientRect().right);
  });
});
