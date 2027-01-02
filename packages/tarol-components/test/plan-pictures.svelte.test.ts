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
import PlanCutouts from './fixtures/PlanCutouts.svelte';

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
interface Placing {
  sheets: readonly PlanSheet[];
  items: readonly PlanItem[];
  item: string;
  onplace: () => Promise<undefined>;
  onclose: () => void;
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
  answer: ((id: string) => Blob | string | Promise<Blob>) | undefined;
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
const svg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"/>')}`;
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
function placing(files: Files, floors: number, more: More = {}): void {
  const given = $state<Placing>({
    sheets: sheetsOf(building(floors), files.fetch),
    items,
    item: 'c0',
    onplace: () => Promise.resolve(undefined),
    onclose: () => undefined,
  });
  app = mount(Plan, { target: document.body, props: { ...more, placing: given } });
  flushSync();
}
/** The same building with other drawings on its first sheets. */
const redrawn = (n: number): PlanSheets => ({
  sheets: building(n).sheets.map((s) => ({ ...s, picture: { ...s.picture, id: 'new', small: 'newSmall' } })),
});
const images = (within = '.t-plan-sheet') => [...document.querySelectorAll<HTMLImageElement>(`${within} img`)];
const drawn = (within?: string) => images(within).filter((i) => i.naturalWidth > 0).length;
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const sheet = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}:`) });
const missing = () => document.querySelector('.t-plan .t-plan-missing')?.textContent.trim();
const loading = () => page.getByText('The picture is loading.');
/** What a finger would meet in the middle of an element, if that isn't the element. */
const covers = (e: Element): Element | undefined => {
  const { left, top, width, height } = e.getBoundingClientRect();
  const met = document.elementFromPoint(left + width / 2, top + height / 2);
  return met && !e.contains(met) ? met : undefined;
};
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
    given.sheets = sheetsOf(redrawn(1), files.fetch);
    await expect.poll(() => files.asked).toEqual(['small0', 'newSmall']);
    await expect.poll(() => drawn()).toBe(1);
    expect(before!.src).not.toBe(src);
  });

  it('leaves nothing of the drawing before while another one is on its way', async () => {
    const files = new Files();
    const given = view(files, {}, {}, 2);
    await expect.poll(() => drawn()).toBe(1);
    while (!files.asked.includes('large0')) await userEvent.click(button('Zoom in'));
    await expect.poll(() => drawn()).toBe(2);
    await userEvent.click(button('Whole sheet'));
    const [hold, go] = later();
    files.hold = hold;
    files.asked.length = 0;
    given.sheets = sheetsOf(redrawn(2), files.fetch);
    given.items = [{ key: 'c9', name: 'Camera 9', place: { sheet: 's0', x: 2500, y: 2500 } }];
    flushSync();
    expect(document.querySelector('[data-pin="c9"]')).not.toBeNull();
    expect([...images(), ...images('.t-plan-sheets')].map((i) => i.getAttribute('src'))).toEqual([null, null, null]);
    await expect.element(loading()).toBeVisible();
    go();
    await expect.poll(() => drawn()).toBe(1);
    await expect.element(loading()).not.toBeInTheDocument();
    // somebody looked closely at the one before, not at this one
    expect(files.asked).toEqual(['newSmall']);
  });

  it('keeps an address that is signed anew on the screen until the new one is there', async () => {
    const signed = (n: number): PlanSheet[] => [
      {
        id: 's0',
        name: 'Floor',
        src: `${svg}#a${String(n)}`,
        small: `${svg}#b${String(n)}`,
        width: 4000,
        height: 2000,
      },
    ];
    const given = view(new Files(), { sheets: signed(1) });
    for (let i = 0; i < 8; i++) await userEvent.click(button('Zoom in'));
    await expect.poll(() => drawn()).toBe(2);
    const before = images();
    given.sheets = signed(2);
    flushSync();
    expect(images()).toEqual(before);
    await rest(600);
    expect([drawn(), loading().query()]).toEqual([2, null]);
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

  it('stays as long as something shows it, however much that is', async () => {
    const files = new Files();
    files.bytes = 0.4 * mostBytes;
    view(files);
    await expect.poll(() => drawn('.t-plan-sheets')).toBe(3);
    await rest();
    expect(live.size).toBe(3);
    await userEvent.click(sheet('Floor 1'));
    await expect.poll(() => drawn()).toBe(1);
    expect(files.asked.length).toBe(3);
  });

  it('is only the small ones in view where somebody places, too', async () => {
    const files = new Files();
    placing(files, 10, { width: '340px' });
    await expect.poll(() => drawn('.t-placing-sheet')).toBe(1);
    await rest();
    expect(files.asked.length).toBeLessThan(5);
    document.querySelector('.t-placing-sheets')!.scrollLeft = 10_000;
    await expect.poll(() => files.asked).toContain('small9');
    expect(files.asked).not.toContain('small5');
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
    await expect.poll(missing).toBe('');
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
    await expect.poll(missing).toBe('');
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
    await expect.poll(missing).toBe('');
    expect(files.asked.filter((id) => id.endsWith('0'))).toEqual(['small0', 'large0', 'large0']);
  });

  it.each(['function', 'address'])('keeps the focus if the large one fails again, by %s', async (by) => {
    const files = new Files();
    const change = {
      sheets: [
        { id: 's0', name: 'Floor 0', src: `${location.origin}/none.png`, small: svg, width: 4000, height: 2000 },
      ],
    };
    view(files, by === 'address' ? change : {});
    await expect.poll(() => drawn()).toBe(1);
    files.fail = new TypeError('Failed to fetch');
    const coarse = page.getByText('Only the small picture of this sheet can be shown.');
    while (!coarse.query()) await userEvent.click(button('Zoom in'));
    const [hold, go] = later();
    files.hold = hold;
    const words: (string | undefined)[] = [];
    const seen = new MutationObserver(() => words.push(missing()));
    seen.observe(document.querySelector('.t-plan .t-plan-missing')!, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    await userEvent.click(button('Try again'));
    if (by === 'function') {
      await expect.element(loading()).toBeVisible();
      await expect.element(button('Try again')).toHaveFocus();
      await expect.element(button('Try again')).toHaveAttribute('aria-busy', 'true');
      // the small one is still there
      expect(drawn()).toBe(1);
    }
    go();
    await expect.poll(() => words[0]).toContain('The picture is loading.');
    await expect.element(coarse).toBeVisible();
    await expect.element(button('Try again')).toHaveFocus();
    await expect.element(button('Try again')).not.toHaveAttribute('aria-busy');
    seen.disconnect();
  });

  it('isn’t said any more once something else has fetched it', async () => {
    const files = new Files();
    files.fail = new TypeError('Failed to fetch');
    view(files, { onplace: () => Promise.resolve(undefined) }, {}, 1);
    const words = page.getByText('The picture of this sheet can’t be shown.');
    await expect.element(words).toBeVisible();
    await rest(1100);
    files.fail = undefined;
    await userEvent.click(document.querySelector('[data-pin="c0"]')!);
    await userEvent.click(button('Move'));
    await expect.poll(() => drawn('.t-placing-sheet')).toBe(1);
    await userEvent.click(button('Cancel'));
    await expect.poll(() => drawn()).toBeGreaterThan(0);
    await expect.poll(missing).toBe('');
  });

  it('is an empty address, too, and can be asked for again', async () => {
    const files = new Files();
    files.answer = () => '';
    view(files, {}, {}, 1);
    await expect.element(button('Try again')).toBeVisible();
    files.answer = undefined;
    files.asked.length = 0;
    await userEvent.click(button('Try again'));
    await expect.poll(() => drawn()).toBe(1);
    await expect.poll(missing).toBe('');
    expect(files.asked).toEqual(['small0']);
  });

  it('is asked for again where somebody places, too', async () => {
    const files = new Files();
    files.fail = new Error();
    placing(files, 1);
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    files.fail = undefined;
    await userEvent.click(button('Try again'));
    await expect.poll(() => drawn('.t-placing-sheet')).toBe(1);
    await expect.element(page.getByRole('application')).toHaveFocus();
  });

  it.each([360, 1100])('covers no pin and no cross at %i pixels', async (width) => {
    await page.viewport(width, 800);
    const gone = `${location.origin}/nothing-there.png`;
    const grid = Array.from({ length: 40 }, (_, i): PlanItem => ({
      key: `c${String(i)}`,
      name: `Camera ${String(i)}`,
      place: { sheet: 's0', x: 500 + 1285 * (i % 8), y: 200 + 1150 * Math.floor(i / 8) },
    }));
    const at = (small: string): PlanSheet[] => [
      { id: 's0', name: 'Floor', src: gone, small, width: 4000, height: 2000 },
    ];
    const given = view(new Files(), { sheets: at(svg), items: grid });
    const free = async () => {
      // the view is measured a moment after it is there
      await expect.poll(() => document.querySelectorAll('[data-pin]').length).toBeGreaterThan(20);
      expect([...document.querySelectorAll('[data-pin]')].map(covers).filter(Boolean)).toEqual([]);
    };
    await expect.poll(() => drawn()).toBe(1);
    await free();
    while (!missing()) await userEvent.click(button('Zoom in'));
    await userEvent.click(button('Whole sheet'));
    await expect.element(page.getByText('Only the small picture of this sheet can be shown.')).toBeVisible();
    await free();
    given.sheets = at(gone);
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    await free();
    await unmount(app!);
    const files = new Files();
    files.fail = new Error();
    placing(files, 1, { locale: 'de' });
    await expect.element(button('Noch einmal versuchen')).toBeVisible();
    const [cross, box] = ['.t-placing-cross', '.t-plan-missing'].map((s) =>
      document.querySelector(s)!.getBoundingClientRect(),
    );
    expect(box!.top >= cross!.bottom || box!.bottom <= cross!.top || box!.right <= cross!.left).toBe(true);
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
    given.sheets = sheetsOf(redrawn(1), files.fetch);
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
    await expect.poll(missing).toBe('');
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

  it('shares its picture with the others where the page says so', async () => {
    const files = new Files();
    const names = ['Camera 0', 'Camera 1', 'Camera 2'];
    const cutouts = names.map((name) => ({ name, sheet: one(files), place: { sheet: 's0', x: 5000, y: 2500 } }));
    app = mount(PlanCutouts, { target: document.body, props: { cutouts, share: false } });
    await expect.poll(() => drawn('.t-cutout')).toBe(3);
    expect(files.asked.length).toBe(3);
    await unmount(app);
    expect(live.size).toBe(0);
    files.asked.length = 0;
    files.fail = new Error();
    app = mount(PlanCutouts, { target: document.body, props: { cutouts } });
    await expect.element(button('Try again: Camera 1')).toBeVisible();
    expect(files.asked).toEqual(['small0']);
    // one try is for all of them
    files.fail = undefined;
    await userEvent.click(button('Try again: Camera 1'));
    await expect.poll(() => drawn('.t-cutout')).toBe(3);
    await expect.element(button(/Try again/)).not.toBeInTheDocument();
    expect([files.asked, live.size]).toEqual([['small0', 'small0'], 1]);
    await unmount(app);
    app = undefined;
    expect(live.size).toBe(0);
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

  it.each(['refused', 'no picture'])('has the large one where the small one is %s', async (how) => {
    const files = new Files();
    const bad = new Blob(['{}'], { type: 'application/json' });
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    files.answer = (id) => {
      // it takes its time, and the print waits for it
      if (!id.startsWith('small')) return rest(300).then(() => drawing());
      if (how === 'refused') throw new Error();
      return bad;
    };
    // the last sheet's button is out of view: nobody has asked for its small one before
    const far: PlanItem = { key: 'far', name: 'Far', place: { sheet: 's9', x: 1, y: 1 } };
    view(files, { items: [items[0]!, far] }, { width: '200px' }, 10);
    await expect.poll(() => drawn()).toBe(1);
    expect(files.asked).not.toContain('small9');
    const printed: boolean[][] = [];
    print.mockImplementation(() => {
      printed.push(
        [...document.querySelectorAll('.t-paper .sheet')].map((s) =>
          [...s.querySelectorAll('img')].some((i) => i.naturalWidth > 0),
        ),
      );
    });
    await userEvent.click(button('Print'));
    await expect.poll(() => printed).toEqual([[true, true]]);
    expect(files.asked).toContain('large9');
    dispatchEvent(new Event('afterprint'));
    await tick();
  });

  it.each(['a small one', 'no small one'])(
    'takes the words away from a sheet with %s that it has fetched',
    async (has) => {
      const files = new Files();
      files.fail = new TypeError('Failed to fetch');
      const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
      const sheets = sheetsOf(building(1), files.fetch);
      view(files, { sheets: has === 'a small one' ? sheets : sheets.map((s) => ({ ...s, small: undefined })) });
      await expect.element(button('Try again')).toBeVisible();
      await rest(1100);
      files.fail = undefined;
      files.asked.length = 0;
      await userEvent.click(button('Print'));
      await expect.poll(() => print.mock.calls.length).toBe(1);
      dispatchEvent(new Event('afterprint'));
      await expect.poll(() => drawn()).toBe(1);
      await expect.poll(missing).toBe('');
      await rest();
      // the large one was only wanted in the place of the small one
      expect(files.asked).toEqual([has === 'a small one' ? 'small0' : 'large0']);
    },
  );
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
  // below the sheet, near it
  expect(zoomed.top - box.bottom).toBeGreaterThan(0);
  expect(zoomed.top - box.bottom).toBeLessThan(60);
  await expectAccessible();
  await page.screenshot({ path: `../.vitest/attachments/missing-${theme}.png` });
  await unmount(app!);
  cutout({ sheet: sheetsOf(building(1), files.fetch)[0] }, { locale: 'de', theme });
  await expect.element(button('Noch einmal versuchen: Camera 0')).toBeVisible();
  await expectAccessible();
  await page.screenshot({ path: `../.vitest/attachments/cutout-${theme}.png` });
});
