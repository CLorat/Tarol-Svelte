import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import Shell from './fixtures/Shell.svelte';
import ShellActions from './fixtures/ShellActions.svelte';

// TS-1 (Tatalu): AppShell on a phone. Measured in Chromium at 360 × 740 (a small Android phone) and 1024 × 768.
let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  window.scrollTo(0, 0);
});
async function show(
  width: number,
  navPosition?: 'side' | 'bottom',
  more: Omit<ComponentProps<typeof Shell>, 'navPosition'> = {},
): Promise<{ nav: DOMRect; main: DOMRect }> {
  await page.viewport(width, width < 600 ? 740 : 768);
  app = mount(Shell, { target: document.body, props: { navPosition, ...more } });
  flushSync();
  const nav = document.querySelector('nav')!.getBoundingClientRect();
  const main = document.querySelector('main')!.getBoundingClientRect();
  return { nav, main };
}
const noHorizontalScroll = (): boolean => document.documentElement.scrollWidth <= window.innerWidth;

describe('AppShell on a phone (TS-1)', () => {
  it('the default is one header row with a menu button; the page keeps the full width', async () => {
    const { nav, main } = await show(360);
    expect(nav.height).toBe(0); // in the closed menu
    expect(main.width).toBe(360);
    expect(main.top).toBeLessThanOrEqual(60);
    const button = page.getByRole('button', { name: 'Menu' }).element().getBoundingClientRect();
    expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(44);
    expect(noHorizontalScroll()).toBe(true);
    // still in reach at the page's end
    window.scrollTo(0, document.documentElement.scrollHeight);
    await expect.poll(() => window.scrollY).toBeGreaterThan(100);
    expect(document.querySelector('header')!.getBoundingClientRect().top).toBe(0);
    await expectAccessible();
  });

  it('the menu button opens the site menu over the whole screen; Escape closes it and the button has the focus again', async () => {
    await show(360);
    const button = page.getByRole('button', { name: 'Menu' });
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    const dialog = page.getByRole('dialog', { name: 'Main' });
    const box = dialog.element().getBoundingClientRect();
    expect([box.left, box.top, box.width, box.height]).toEqual([0, 0, 360, 740]);
    const links = [...document.querySelectorAll('nav a')].map((a) => a.getBoundingClientRect());
    expect(links).toHaveLength(5);
    for (const l of links) expect(l.height).toBeGreaterThanOrEqual(44);
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(button.element());
  });

  it('closes on a link, also to the current page, on a hash change, and on its close button', async () => {
    await show(360);
    const button = page.getByRole('button', { name: 'Menu' });
    const menu = document.querySelector('dialog')!;
    const closes = async (act: () => unknown): Promise<void> => {
      await userEvent.click(button);
      expect(menu.open).toBe(true);
      await act();
      await expect.poll(() => menu.open).toBe(false);
    };
    location.hash = '#Today';
    await closes(() => userEvent.click(page.getByRole('link', { name: 'Today' })));
    // a path router takes the click itself: no hashchange, no popstate
    const routed = (e: Event): void => {
      e.preventDefault();
    };
    document.addEventListener('click', routed);
    await closes(() => userEvent.click(page.getByRole('link', { name: 'Children' })));
    document.removeEventListener('click', routed);
    await closes(() => (location.hash = '#Messages')); // the app's own search opens a hit
    await closes(() => userEvent.click(page.getByRole('button', { name: 'Close' })));
  });

  it("the header's actions are in the site menu, and in the header on a wide screen", async () => {
    await page.viewport(360, 740);
    app = mount(ShellActions, { target: document.body });
    flushSync();
    const search = (): Element => document.querySelector('input[type="search"]')!;
    expect(search().checkVisibility()).toBe(false);
    await userEvent.click(page.getByRole('button', { name: 'Menu' }));
    expect(search().checkVisibility()).toBe(true);
    expect(search().getBoundingClientRect().right).toBeLessThanOrEqual(360);
    await page.viewport(1024, 768);
    await expect.poll(() => search().closest('header')).not.toBeNull();
    expect(document.querySelector('dialog')).toBeNull();
    expect(page.getByRole('button', { name: 'Menu' }).query()).toBeNull();
  });

  it('navPosition="bottom" is a one-row bar at the bottom of the viewport with targets of at least 44 px', async () => {
    const { nav, main } = await show(360, 'bottom');
    expect(main.width).toBe(360);
    expect(nav.bottom).toBe(window.innerHeight); // at the thumb while the page scrolls
    expect(nav.height).toBeLessThanOrEqual(64);
    const links = [...document.querySelectorAll('nav a')].map((a) => a.getBoundingClientRect());
    expect(new Set(links.map((l) => Math.round(l.top))).size).toBe(1); // one row
    for (const l of links) expect(l.height).toBeGreaterThanOrEqual(44);
    expect(noHorizontalScroll()).toBe(true);
    page.getByTestId('last').element().scrollIntoView();
    const last = page.getByTestId('last').element().getBoundingClientRect();
    expect(last.bottom).toBeLessThanOrEqual(document.querySelector('nav')!.getBoundingClientRect().top); // never under the bar
    await expectAccessible();
  });

  it('navPosition="bottom": the page scrolls in its own area above the bar, never under it, the document not at all (TS-19)', async () => {
    const { nav } = await show(360, 'bottom');
    const main = document.querySelector('main')!;
    // the document has no scroll, not even by the bar's height (Tatalu FB-INT-2)
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(window.innerHeight);
    expect(main.scrollHeight).toBeGreaterThan(main.clientHeight);
    main.scrollTop = main.scrollHeight / 2; // mid-scroll: with a sticky bar, lines pass under it here
    expect(main.getBoundingClientRect().bottom).toBeLessThanOrEqual(nav.top + 0.5);
    // the scroll area ends where the bar begins: nothing of the page is ever under the bar
    expect(nav.bottom).toBe(window.innerHeight);
    await expectAccessible();
  });

  it('navPosition="bottom" is the side nav on a wide screen', async () => {
    const { nav, main } = await show(1024, 'bottom');
    expect(nav.right).toBeLessThanOrEqual(main.left + 1);
    expect(nav.top).toBeLessThan(100);
    await expectAccessible();
  });
});

describe('AppShell beside a long page', () => {
  const nav = () => document.querySelector('nav')!;
  const header = () => document.querySelector('header')!.getBoundingClientRect();
  const scrolled = async (y: number): Promise<void> => {
    window.scrollTo(0, y);
    await expect.poll(() => window.scrollY).toBeGreaterThan(0);
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
  };

  it.each(['side', 'bottom'] as const)('the menu stays in view to the page’s end (%s)', async (navPosition) => {
    await show(1024, navPosition, { foot: true });
    const ends = (): number[] => [nav(), page.getByText('Ada').element()].map((e) => e.getBoundingClientRect().bottom);
    const inView = (): void => {
      const [menu, foot] = ends();
      expect(menu).toBeGreaterThan(window.innerHeight - 1.5); // its line goes down the whole window
      expect(menu).toBeLessThanOrEqual(window.innerHeight + 0.5);
      expect(foot).toBeLessThanOrEqual(window.innerHeight);
    };
    expect(nav().getBoundingClientRect().top).toBeCloseTo(header().bottom, 0);
    inView();
    await scrolled(20); // the header is half away
    inView();
    await scrolled(document.documentElement.scrollHeight);
    expect(header().bottom).toBeLessThan(0);
    expect(nav().getBoundingClientRect().top).toBe(0);
    inView();
    await expect.element(page.getByRole('link', { name: 'Today' })).toBeInViewport({ ratio: 1 });
    await expectAccessible();
  });

  it('a menu higher than the window scrolls by itself, and its last entry is reached without the page', async () => {
    await show(1024, 'side', { more: 60, foot: true });
    expect(nav().scrollHeight).toBeGreaterThan(nav().clientHeight);
    expect(nav().scrollWidth).toBe(nav().clientWidth);
    page.getByRole('link', { name: 'Entry 59' }).element().focus();
    await expect.element(page.getByRole('link', { name: 'Entry 59' })).toBeInViewport({ ratio: 1 });
    expect(window.scrollY).toBe(0);
    await expectAccessible();
  });

  it('a shell further down in a page keeps its height while that page scrolls', async () => {
    await show(1024, 'side', { lines: 2, foot: true });
    document.body.style.paddingTop = '2000px';
    const height = (): number => document.querySelector('.t-shell')!.getBoundingClientRect().height;
    const before = height();
    await scrolled(1000);
    expect(height()).toBe(before);
    document.body.style.paddingTop = '';
  });

  it('a page that fits isn’t made longer, neither by a short menu nor by a long one', async () => {
    for (const more of [0, 60]) {
      await show(1024, 'side', { more, lines: 2, foot: true });
      expect(document.documentElement.scrollHeight).toBe(window.innerHeight);
      await unmount(app!);
      app = undefined;
    }
  });
});
