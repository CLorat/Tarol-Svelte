// Pictures that a function fetches, where an address can't say who is signed in (docs/migration/plans-3.md).
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { mostBytes } from '../src/lib/plans/pictures.js';
import {
  sheetsOf,
  type FetchPicture,
  type PlanItem,
  type PlanPlace,
  type PlanSheet,
  type PlanSheets,
} from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';

// named here: typescript-eslint can't read the types of a .svelte file
interface View {
  label: string;
  sheets: readonly PlanSheet[];
  items: readonly PlanItem[];
  sheet?: string;
  at?: string;
  onplace?: () => Promise<undefined>;
}
interface Cutout {
  name: string;
  sheet: PlanSheet | undefined;
  place: PlanPlace;
  plan?: string;
  href?: string;
}

const drawing = (bytes = 0): Blob =>
  new Blob(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="100%" height="100%" fill="#eee"/></svg>`,
      ' '.repeat(bytes),
    ],
    { type: 'image/svg+xml' },
  );
/** A server that wants to know who asks: what was asked for, and what becomes of it. */
class Files {
  readonly asked: string[] = [];
  readonly ended: string[] = [];
  bytes = 0;
  fail: Error | undefined;
  hold: Promise<void> = Promise.resolve();
  answer: ((id: string) => Blob | string) | undefined;
  readonly fetch =
    (id: string): FetchPicture =>
    async (signal) => {
      this.asked.push(id);
      signal.addEventListener('abort', () => this.ended.push(id));
      await this.hold;
      if (this.fail) throw this.fail;
      return this.answer?.(id) ?? drawing(this.bytes);
    };
}
const building = (n: number): PlanSheets => ({
  sheets: Array.from({ length: n }, (_, i) => ({
    id: `s${String(i)}`,
    name: `Floor ${String(i)}`,
    picture: { id: `large${String(i)}`, width: 4000, height: 2000, small: `small${String(i)}` },
  })),
});
const items: PlanItem[] = [
  { key: 'c0', name: 'Camera 0', href: '#c0', place: { sheet: 's0', x: 5000, y: 2500 } },
  { key: 'c1', name: 'Camera 1', href: '#c1', place: { sheet: 's1', x: 5000, y: 2500 } },
  { key: 'c2', name: 'Camera 2', href: '#c2' },
];

/** The addresses that the browser made and that weren't given back. */
const live = new Map<string, number>();
let app: ReturnType<typeof mount> | undefined;
beforeEach(async () => {
  await page.viewport(1100, 900);
  live.clear();
  const [make, give] = [URL.createObjectURL.bind(URL), URL.revokeObjectURL.bind(URL)];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = make(blob);
    live.set(url, (blob as Blob).size);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
    live.delete(url);
    give(url);
  });
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});
interface More {
  locale?: string;
  theme?: 'light' | 'dark';
  width?: string;
}
function view(files: Files, change: Partial<View> = {}, more: More = {}, floors = 3): View {
  const given = $state<View>({
    label: 'Building 2',
    sheets: sheetsOf(building(floors), files.fetch),
    items,
    ...change,
  });
  app = mount(Plan, { target: document.body, props: { ...more, given } });
  flushSync();
  return given;
}
function cutout(change: Partial<Cutout>, more: More = {}): Cutout {
  const given = $state<Cutout>({
    name: 'Camera 0',
    plan: 'Building 2',
    sheet: undefined,
    place: { sheet: 's0', x: 5000, y: 2500 },
    href: '#plan',
    ...change,
  });
  app = mount(Plan, { target: document.body, props: { ...more, cutout: given } });
  flushSync();
  return given;
}
const images = (within = '.t-plan-sheet') => [...document.querySelectorAll<HTMLImageElement>(`${within} img`)];
const drawn = (within?: string) => images(within).filter((i) => i.naturalWidth > 0).length;
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const sheet = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}:`) });
const missing = () => document.querySelector('.t-plan-stage [role=status]:not(.t-plan-hidden)')?.textContent.trim();
const rest = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const later = (): [Promise<void>, () => void] => {
  let go = (): void => undefined;
  const hold = new Promise<void>((r) => (go = r));
  return [hold, go];
};

describe('what is fetched', () => {
  it('is the small one of each sheet in view, and the large one with the first zoom', async () => {
    const files = new Files();
    view(files, {}, { width: '340px' }, 10);
    await expect.poll(() => drawn()).toBe(1);
    await rest();
    // the row shows two or three of ten buttons
    expect(files.asked.length).toBeLessThan(5);
    expect(files.asked.every((id) => id.startsWith('small'))).toBe(true);
    // once for the button and the plan
    expect(new Set(files.asked).size).toBe(files.asked.length);
    document.querySelector('.t-plan-sheets')!.scrollLeft = 10_000;
    await expect.poll(() => files.asked).toContain('small9');
    expect(files.asked).not.toContain('small5');
    while (!files.asked.includes('large0')) await userEvent.click(button('Zoom in'));
    expect(files.asked.filter((id) => id.startsWith('large'))).toEqual(['large0']);
    await expect.poll(() => drawn()).toBe(2);
  });

  it('isn’t fetched again when the sheets are read again, unless the file is another one', async () => {
    const files = new Files();
    const given = view(files, {}, {}, 1);
    await expect.poll(() => drawn()).toBe(1);
    const [before] = images();
    const src = before!.src;
    given.sheets = sheetsOf(building(1), files.fetch);
    flushSync();
    await rest();
    expect([images()[0], before!.src]).toEqual([before, src]);
    expect(files.asked).toEqual(['small0']);
    const other = building(1).sheets.map((s) => ({ ...s, picture: { ...s.picture, id: 'new', small: 'newSmall' } }));
    given.sheets = sheetsOf({ sheets: other }, files.fetch);
    await expect.poll(() => before!.src).not.toBe(src);
    expect(files.asked).toEqual(['small0', 'newSmall']);
  });

  it('is still on its way when the sheets are read again meanwhile', async () => {
    const files = new Files();
    const [hold, go] = later();
    files.hold = hold;
    const given = view(files, {}, {}, 2);
    await expect.poll(() => files.asked.length).toBe(2);
    given.sheets = sheetsOf(building(2), files.fetch);
    flushSync();
    await rest();
    expect([files.asked.length, files.ended]).toEqual([2, []]);
    go();
    await expect.poll(() => drawn()).toBe(1);
  });

  it('takes another function for another picture where nothing says which file it is', async () => {
    const files = new Files();
    const plain = (): PlanSheet[] => [{ id: 's0', name: 'Floor', width: 400, height: 200, src: files.fetch('a') }];
    const given = view(files, { sheets: plain() });
    await expect.poll(() => drawn()).toBe(1);
    given.sheets = [...given.sheets];
    flushSync();
    await rest();
    expect(files.asked).toEqual(['a']);
    given.sheets = plain();
    await expect.poll(() => files.asked).toEqual(['a', 'a']);
  });

  it('ends when somebody turns away, and everything when the plan goes', async () => {
    const files = new Files();
    view(files);
    await expect.poll(() => drawn()).toBe(1);
    const [hold, go] = later();
    files.hold = hold;
    while (!files.asked.includes('large0')) await userEvent.click(button('Zoom in'));
    await userEvent.click(sheet('Floor 1'));
    await expect.poll(() => files.ended).toEqual(['large0']);
    await userEvent.click(sheet('Floor 0'));
    while (files.asked.filter((id) => id === 'large0').length < 2) await userEvent.click(button('Zoom in'));
    await unmount(app!);
    app = undefined;
    expect(files.ended).toContain('large0');
    expect(live.size).toBe(0);
    go();
    await rest();
    // what comes too late makes no address
    expect(live.size).toBe(0);
  });

  it('is kept for who comes back, as long as it isn’t too much', async () => {
    const files = new Files();
    files.answer = (id) => (id.startsWith('large') ? drawing(0.4 * mostBytes) : drawing());
    view(files, {}, {}, 4);
    const zoom = async (n: number) => {
      await userEvent.click(sheet(`Floor ${String(n)}`));
      while (!files.asked.includes(`large${String(n)}`)) await userEvent.click(button('Zoom in'));
      while (images().length < 2) await userEvent.click(button('Zoom in'));
      await expect.poll(() => drawn()).toBe(2);
    };
    const large = () => files.asked.filter((id) => id.startsWith('large'));
    await zoom(0);
    await zoom(1);
    await zoom(0);
    expect(large()).toEqual(['large0', 'large1']);
    await zoom(2);
    await zoom(3);
    expect([...live.values()].reduce((a, b) => a + b)).toBeLessThanOrEqual(mostBytes);
    // the one that was looked at longest ago went
    await zoom(2);
    expect(large()).toEqual(['large0', 'large1', 'large2', 'large3']);
    files.asked.length = 0;
    await zoom(1);
    expect(large()).toEqual(['large1']);
  });

  it('is the same picture while somebody places', async () => {
    const files = new Files();
    view(files, { onplace: () => Promise.resolve(undefined) });
    await expect.poll(() => drawn()).toBe(1);
    await userEvent.click(document.querySelector('[data-pin="c0"]')!);
    await expect.poll(() => files.asked.length).toBe(3);
    await userEvent.click(button('Move'));
    await expect.poll(() => drawn('.t-placing-sheet')).toBe(1);
    await expect.poll(() => drawn('.t-placing-sheets')).toBe(3);
    expect(files.asked.filter((id) => id.startsWith('small')).length).toBe(3);
    expect(files.ended).toEqual([]);
  });

  it('is an address that works for a while: a new one is asked for when it doesn’t any more', async () => {
    const files = new Files();
    const urls = [1, 2, 3].map(() => URL.createObjectURL(drawing()));
    files.answer = () => urls[files.asked.length - 1] ?? '';
    const stored = building(2).sheets.map((s) => ({ ...s, picture: { id: s.picture.id, width: 400, height: 200 } }));
    view(files, { sheets: sheetsOf({ sheets: stored }, files.fetch) });
    await expect.poll(() => drawn()).toBe(1);
    await userEvent.click(sheet('Floor 1'));
    await expect.poll(() => drawn()).toBe(1);
    expect(files.asked).toEqual(['large0', 'large1']);
    // it has run out, and nobody is told: the next one is there
    URL.revokeObjectURL(urls[0]!);
    await userEvent.click(sheet('Floor 0'));
    await expect.poll(() => files.asked).toEqual(['large0', 'large1', 'large0']);
    await expect.poll(() => drawn()).toBe(1);
    expect(missing()).toBe('');
    // those are the application's: it gives them back
    await unmount(app!);
    app = undefined;
    expect(live.has(urls[1]!)).toBe(true);
  });
});

describe('what can’t be had', () => {
  it('is said, and asked for again by a button that keeps the focus until the picture is there', async () => {
    const files = new Files();
    files.fail = Object.assign(new Error('Forbidden'), { status: 403 });
    view(files);
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    // the small one first, then the large one: as with addresses
    expect(files.asked.filter((id) => id.endsWith('0'))).toEqual(['small0', 'large0']);
    const pin = document.querySelector<HTMLElement>('[data-pin="c0"]')!;
    expect(pin.checkVisibility()).toBe(true);
    let [hold, go] = later();
    files.hold = hold;
    await userEvent.click(button('Try again'));
    await expect.element(page.getByText('The picture is loading.')).toBeVisible();
    await expect.element(button('Try again')).toHaveFocus();
    await expect.element(button('Try again')).toHaveAttribute('aria-busy', 'true');
    go();
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    await expect.element(button('Try again')).toHaveFocus();
    [hold, go] = later();
    files.hold = hold;
    files.fail = undefined;
    files.asked.length = 0;
    await userEvent.click(button('Try again'));
    go();
    await expect.poll(() => drawn()).toBe(1);
    await expect.element(button('Try again')).not.toBeInTheDocument();
    expect(files.asked).toEqual(['small0']);
    await expect.element(pin).toHaveFocus();
    // its button has the picture too
    await expect.poll(() => images('.t-plan-sheets').map((i) => i.naturalWidth > 0)).toEqual([true, false, false]);
  });

  it('is asked for again when somebody turns to its sheet', async () => {
    const files = new Files();
    files.fail = new TypeError('Failed to fetch');
    view(files);
    await expect.element(button('Try again')).toBeVisible();
    files.fail = undefined;
    files.asked.length = 0;
    await rest(1100);
    await userEvent.click(sheet('Floor 1'));
    await expect.poll(() => drawn()).toBe(1);
    expect(files.asked).toEqual(['small1']);
    expect(missing()).toBe('');
  });

  it('says it when only the small one is there, and gets the large one', async () => {
    const files = new Files();
    view(files);
    await expect.poll(() => drawn()).toBe(1);
    files.fail = new TypeError('Failed to fetch');
    while (!files.asked.includes('large0')) await userEvent.click(button('Zoom in'));
    await expect.element(page.getByText('Only the small picture of this sheet can be shown.')).toBeVisible();
    expect(drawn()).toBe(1);
    files.fail = undefined;
    await userEvent.click(button('Try again'));
    await expect.poll(() => drawn()).toBe(2);
    expect(missing()).toBe('');
    expect(files.asked.filter((id) => id.endsWith('0'))).toEqual(['small0', 'large0', 'large0']);
  });

  it('is a file that is no picture, too, and nothing is kept of it', async () => {
    const files = new Files();
    files.answer = () => new Blob(['{"status":404}'], { type: 'application/json' });
    view(files, {}, {}, 1);
    await expect.element(button('Try again')).toBeVisible();
    await expect.poll(() => live.size).toBe(0);
    files.answer = undefined;
    await userEvent.click(button('Try again'));
    await expect.poll(() => drawn()).toBe(1);
  });

  it('doesn’t leave the drawing from before there', async () => {
    const files = new Files();
    const given = view(files, {}, {}, 1);
    await expect.poll(() => drawn()).toBe(1);
    files.fail = new Error();
    const other = building(1).sheets.map((s) => ({ ...s, picture: { ...s.picture, id: 'new', small: 'newSmall' } }));
    given.sheets = sheetsOf({ sheets: other }, files.fetch);
    await expect.element(button('Try again')).toBeVisible();
    expect(drawn()).toBe(0);
  });

  it('has the same words and the same button with an address', async () => {
    const good = URL.createObjectURL(drawing());
    const gone = `${location.origin}/nothing-there.png`;
    const given = view(new Files(), {
      sheets: [{ id: 's0', name: 'Floor 0', src: gone, small: gone, width: 400, height: 200 }],
    });
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    const [before] = images();
    await userEvent.click(button('Try again'));
    await expect.element(button('Try again')).not.toHaveAttribute('aria-busy');
    expect(images()[0]).not.toBe(before);
    given.sheets = [{ ...given.sheets[0]!, src: good, small: undefined }];
    await expect.poll(() => drawn()).toBe(1);
    expect(missing()).toBe('');
  });

  it('keeps the pins where they are while nothing is there', async () => {
    const files = new Files();
    const [hold, go] = later();
    files.hold = hold;
    view(files);
    const pin = document.querySelector('[data-pin="c0"]')!;
    const before = pin.getBoundingClientRect().toJSON() as unknown;
    await expect.element(page.getByText('The picture is loading.')).toBeVisible();
    go();
    await expect.poll(() => drawn()).toBe(1);
    expect(pin.getBoundingClientRect().toJSON()).toEqual(before);
  });
});

describe('a cutout', () => {
  const one = (files: Files): PlanSheet => sheetsOf(building(1), files.fetch)[0]!;
  it('fetches its picture once it is in view', async () => {
    const files = new Files();
    const space = document.createElement('div');
    space.style.height = '3000px';
    document.body.append(space);
    cutout({ sheet: one(files) });
    await rest(150);
    expect(files.asked).toEqual([]);
    document.querySelector('.t-cutout')!.scrollIntoView();
    await expect.poll(() => drawn('.t-cutout')).toBe(1);
    expect(files.asked).toEqual(['small0']);
  });

  it('says that it can’t be had beside the link, and tries again', async () => {
    const files = new Files();
    files.fail = new Error();
    cutout({ sheet: one(files) });
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    const link = page.getByRole('link', { name: 'Camera 0 on the plan: Building 2, Floor 0', exact: true });
    await expect.element(link).toBeVisible();
    files.fail = undefined;
    await userEvent.click(button('Try again: Camera 0'));
    await expect.poll(() => drawn('.t-cutout')).toBe(1);
    await expect.element(link).toHaveFocus();
    await expect.element(button(/Try again/)).not.toBeInTheDocument();
  });

  it('has nothing to try again where the place doesn’t count any more', async () => {
    const files = new Files();
    files.fail = new Error();
    const given = cutout({ sheet: one(files) });
    await expect.element(button('Try again: Camera 0')).toBeVisible();
    given.sheet = undefined;
    flushSync();
    expect(button('Try again: Camera 0').query()).toBeNull();
  });
});

describe('paper', () => {
  it('waits for the small ones, and fetches no large one only to be printed', async () => {
    const files = new Files();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const far: PlanItem = { key: 'far', name: 'Far', place: { sheet: 's9', x: 1, y: 1 } };
    view(files, { items: [...items, far] }, { width: '200px' }, 10);
    await expect.poll(() => drawn()).toBe(1);
    while (!files.asked.includes('large0')) await userEvent.click(button('Zoom in'));
    await expect.poll(() => drawn()).toBe(2);
    const [hold, go] = later();
    files.hold = hold;
    const before = [...files.asked];
    await userEvent.click(button('Print'));
    await rest(150);
    expect(print).not.toHaveBeenCalled();
    go();
    await expect.poll(() => print.mock.calls.length).toBe(1);
    // three sheets; the one that somebody has zoomed in has its large one already
    expect(images('.t-paper').map((i) => i.naturalWidth > 0)).toEqual([true, true, true, true]);
    expect(files.asked.slice(before.length).filter((id) => id.startsWith('large'))).toEqual([]);
    dispatchEvent(new Event('afterprint'));
    await tick();
  });
});

it.each(['light', 'dark'] as const)('fits a phone and has no axe violation, in German, %s', async (theme) => {
  await page.viewport(360, 740);
  const files = new Files();
  files.fail = new Error();
  view(files, {}, { locale: 'de', theme });
  await expect.element(page.getByText('Das Bild dieses Blatts lässt sich nicht zeigen.')).toBeVisible();
  const again = button('Noch einmal versuchen');
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  const [box, zoomed] = [
    document.querySelector('.t-plan-view')!.getBoundingClientRect(),
    again.element().getBoundingClientRect(),
  ];
  expect(zoomed.right).toBeLessThanOrEqual(box.right);
  expect(zoomed.bottom).toBeLessThanOrEqual(box.bottom);
  await expectAccessible();
  await page.screenshot({ path: `../.vitest/attachments/missing-${theme}.png` });
  await unmount(app!);
  cutout({ sheet: sheetsOf(building(1), files.fetch)[0] }, { locale: 'de', theme });
  await expect.element(button('Noch einmal versuchen: Camera 0')).toBeVisible();
  await expectAccessible();
  await page.screenshot({ path: `../.vitest/attachments/cutout-${theme}.png` });
});
