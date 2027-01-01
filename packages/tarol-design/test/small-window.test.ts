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
