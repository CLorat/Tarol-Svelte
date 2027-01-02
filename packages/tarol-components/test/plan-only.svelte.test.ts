// A drawing on which nothing is meant to stand, and the small picture that opens one (docs/migration/plans-4.md).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type { PlanItem, PlanPlace, PlanSheet } from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';
import Thumbnails from './fixtures/Thumbnails.svelte';

const svg = (w: number, h: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}"><rect width="100%" height="100%" fill="white"/></svg>`;
const picture = (w: number, h: number) => `data:image/svg+xml,${encodeURIComponent(svg(w, h))}`;
const sheets: PlanSheet[] = ['ground', 'first', 'roof'].map((id) => ({
  id,
  name: `The ${id} floor`,
  src: picture(4000, 2000),
  small: picture(1600, 800),
  width: 4000,
  height: 2000,
}));
interface Given {
  label: string;
  sheets: PlanSheet[];
  items?: PlanItem[];
  note?: string;
  sheet?: string;
  onspot?: (place: PlanPlace) => void;
}
let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  vi.restoreAllMocks();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  window.scrollTo(0, 0);
});
interface Look {
  locale?: string;
  theme?: 'light' | 'dark';
}
function render(change: Partial<Given> = {}, more: Look = {}): Given {
  const given = $state<Given>({ label: 'How it is wired', sheets, ...change });
  app = mount(Plan, { target: document.body, props: { ...more, given } });
  flushSync();
  return given;
}
const text = () => document.querySelector('.t-plan')!.textContent.replace(/\s+/g, ' ').trim();
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const one = (selector: string) => document.querySelector<HTMLElement>(selector);
/** Words that only make sense where something stands on the plan. */
const ofEntries = /entr|shown|pin|Nothing|placed|\b0\b|Eintr|gezeigt|Markierung|Nichts|nichts/i;

describe('a plan to look at', () => {
  it('has its sheets and nothing of entries: no list, no switch, no number, no word', async () => {
    const given = render();
    await expect.element(page.getByRole('group', { name: 'The ground floor' })).toBeVisible();
    await expect.poll(() => one('.t-plan-over')).toBeNull();
    for (const selector of [
      '.t-plan-list',
      '.t-plan-legend',
      '.t-plan-without',
      '.t-plan-count',
      '.t-plan-line',
      '.t-plan-over',
    ])
      expect(one(selector)).toBeNull();
    expect(text()).not.toMatch(ofEntries);
    expect(
      [...document.querySelectorAll('.t-plan [aria-label]')].map((e) => e.getAttribute('aria-label')).join(),
    ).not.toMatch(ofEntries);
    // the sheet has the whole width
    expect(one('.t-plan-view')!.offsetWidth).toBeGreaterThan(0.9 * one('.t-plan')!.offsetWidth);
    await expectAccessible();

    // the same with entries that aren't there says so
    given.items = [];
    flushSync();
    expect(text()).toContain('0 entries');
    await expect.element(page.getByText('Nothing to show on this sheet.')).toBeVisible();
  });

  it('goes by keys: the sheets, closer, and on', async () => {
    const given = render();
    button('The first floor').element().focus();
    await userEvent.keyboard('{Enter}');
    expect(given.sheet).toBe('first');
    await expect.element(button('The first floor')).toHaveAttribute('aria-pressed', 'true');
    const view = one('.t-plan-view')!;
    expect(view.tabIndex).toBe(0);
    view.focus();
    const wide = one('.t-plan-sheet')!.offsetWidth;
    await userEvent.keyboard('{+}{+}');
    await expect.poll(() => one('.t-plan-sheet')!.offsetWidth).toBeGreaterThan(2 * wide);
  });

  it('keeps its note, fills the window, and can still be asked for a spot', async () => {
    const onspot = vi.fn();
    render({ note: 'As built in 2024.', onspot });
    await expect.element(page.getByText('As built in 2024.')).toBeVisible();
    await userEvent.click(button('Large'));
    const view = one('.t-plan-view')!.getBoundingClientRect();
    expect(view.bottom).toBeGreaterThan(window.innerHeight - 60);
    expect(one('.t-plan')!.scrollHeight).toBeLessThanOrEqual(window.innerHeight);
    await userEvent.click(button('New here'));
    expect(text()).not.toMatch(/entr|Near/i);
    await userEvent.keyboard('{Enter}');
    expect(onspot).toHaveBeenCalledWith({ sheet: 'ground', x: 5000, y: 2500 });
  });

  it('fills the window without a note too', async () => {
    render();
    await userEvent.click(button('Large'));
    expect(one('.t-plan-view')!.getBoundingClientRect().bottom).toBeGreaterThan(window.innerHeight - 60);
  });

  it('is printed with every sheet, and with nothing below them', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const given = render({ note: 'As built in 2024.' });
    await userEvent.click(button('Print'));
    await expect.poll(() => print.mock.calls.length).toBe(1);
    const paper = one('.t-paper')!;
    expect([...paper.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(sheets.map((s) => s.name));
    expect(paper.querySelectorAll('ol, ul').length).toBe(0);
    expect(paper.querySelector('h1')?.textContent).toBe('How it is wired');
    expect(paper.querySelector('p')?.textContent).toMatch(/^As of [^·]+ · As built in 2024\.$/);
    window.dispatchEvent(new Event('afterprint'));
    await expect.poll(() => one('.t-paper')).toBeNull();

    // with entries a sheet without any isn't printed
    given.items = [{ key: 'a', name: 'A', place: { sheet: 'first', x: 1, y: 1 } }];
    flushSync();
    await userEvent.click(button('Print'));
    await expect.poll(() => print.mock.calls.length).toBe(2);
    expect([...document.querySelectorAll('.t-paper h2')].map((h) => h.textContent)).toEqual(['The first floor']);
    window.dispatchEvent(new Event('afterprint'));
  });

  for (const theme of ['light', 'dark'] as const)
    it(`fits a phone and has no axe violation, in German, ${theme}`, async () => {
      await page.viewport(360, 740);
      render({}, { locale: 'de', theme });
      await expect.element(button('The roof floor')).toBeInTheDocument();
      expect(text()).not.toMatch(ofEntries);
      expect(text()).not.toContain('Liste');
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      await expectAccessible();
    });
});

describe('the small picture of a sheet', () => {
  const show = (props: Record<string, unknown>, more: Look = {}) => {
    app = mount(Thumbnails, { target: document.body, props: { sheets, ...props, ...more } });
    flushSync();
  };
  /** Sheets whose pictures a function fetches. */
  const fetched = (fetch: (id: string) => Promise<Blob>): PlanSheet[] =>
    sheets.map((s) => ({ ...s, src: () => fetch(`${s.id} large`), small: () => fetch(`${s.id} small`), file: s.id }));
  const blob = () => Promise.resolve(new Blob([svg(1600, 800)], { type: 'image/svg+xml' }));

  it('is a link to its plan, named after what it opens, with the whole sheet', async () => {
    show({ plan: 'Building 2' });
    const link = page.getByRole('link', { name: 'Open Building 2, The ground floor' });
    await expect.element(link).toHaveAttribute('href', '#ground');
    await expect.element(page.getByText('Building 2, The ground floor')).toBeVisible();
    const box = one('.t-thumbnail-view')!;
    expect(box.offsetWidth / box.offsetHeight).toBeCloseTo(2, 1);
    expect(one('.t-thumbnail')!.offsetWidth).toBe(320);
    await expectAccessible();
  });

  it('is a button where there is no address, and no more than a picture with its name without either', async () => {
    const onopen = vi.fn();
    show({ way: 'onopen', onopen });
    button('Open The first floor').element().focus();
    await userEvent.keyboard('{Enter}');
    expect(onopen).toHaveBeenCalledExactlyOnceWith('first');
    await unmount(app!);
    show({ way: 'none' });
    await expect.element(page.getByText('The first floor')).toBeVisible();
    expect(document.querySelectorAll('a, button').length).toBe(0);
    await expectAccessible();
  });

  it('fetches the small picture only, and that only once it is seen', async () => {
    const fetch = vi.fn(blob);
    show({ sheets: fetched(fetch) });
    await expect.poll(() => fetch.mock.calls.flat().sort()).toEqual(['first small', 'ground small']);
    await expect.poll(() => document.querySelectorAll<HTMLImageElement>('img[src]').length).toBe(2);
    document.querySelector('a[href="#roof"]')!.scrollIntoView();
    await expect.poll(() => fetch.mock.calls.flat().sort()).toEqual(['first small', 'ground small', 'roof small']);
  });

  it('shares it with others of the same sheet and with the plan, below who asks for that', async () => {
    const fetch = vi.fn(blob);
    const [ground] = fetched(fetch);
    show({ sheets: ['ground', 'again', 'last'].map((id) => ({ ...ground!, id })), view: true, share: true });
    await expect.poll(() => document.querySelectorAll('a img[src]').length).toBe(2);
    document.querySelector('a[href="#last"]')!.scrollIntoView();
    await expect.poll(() => document.querySelectorAll('a img[src]').length).toBe(3);
    expect(fetch.mock.calls.flat()).toEqual(['ground small']);
  });

  it('that can’t be had says so beside the link, and can be tried again', async () => {
    let works = false;
    const fetch = vi.fn(() => (works ? blob() : Promise.reject(new Error('gone'))));
    show({ sheets: fetched(fetch).slice(0, 2) });
    const again = button('Try again: The ground floor');
    await expect.element(again).toBeVisible();
    expect(again.element().closest('a')).toBeNull();
    await expect.element(page.getByText('The ground floor')).toBeVisible();
    await expectAccessible();
    works = true;
    await userEvent.click(again);
    await expect.element(again).not.toBeInTheDocument();
    expect(document.activeElement).toBe(one('.t-thumbnail'));
  });

  it('of a very long or high sheet is no thread and no tower', () => {
    show({
      sheets: [
        { ...sheets[0]!, width: 9000, height: 300 },
        { ...sheets[1]!, width: 300, height: 9000 },
      ],
    });
    const [long, high] = [...document.querySelectorAll<HTMLElement>('.t-thumbnail-view')];
    expect(long!.offsetHeight).toBe(Math.round(long!.offsetWidth / 4));
    expect(high!.offsetHeight).toBe(2 * high!.offsetWidth);
  });

  for (const theme of ['light', 'dark'] as const)
    it(`fits a phone and has no axe violation, in German, ${theme}`, async () => {
      await page.viewport(360, 740);
      show({ plan: 'Verwaltungsgebäude an der Donaudampfschifffahrtsgesellschaft 12' }, { locale: 'de', theme });
      await expect.element(page.getByRole('link', { name: /The first floor öffnen$/ })).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      await expectAccessible();
    });
});
