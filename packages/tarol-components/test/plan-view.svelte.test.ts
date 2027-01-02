import { createRawSnippet, flushSync, mount, tick, unmount, type Snippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type {
  PlanFilter,
  PlanItem,
  PlanKind,
  PlanNarrowed,
  PlanPlace,
  PlanSheet,
  PlanState,
} from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';

// named here: typescript-eslint can't read the types of a .svelte file
interface Given {
  label: string;
  sheets: readonly PlanSheet[];
  items: readonly PlanItem[];
  kinds?: readonly PlanKind[];
  states?: readonly PlanState[];
  filter?: PlanFilter;
  sheet?: string;
  at?: string | undefined;
  narrowed?: PlanNarrowed | undefined;
  more?: boolean;
  note?: string;
  onopen?: (item: PlanItem) => void;
  onspot?: (place: PlanPlace) => void;
  spotLabel?: string;
  symbol?: Snippet<[string]>;
  card?: Snippet<[PlanItem]>;
}
const picture = (w: number, h: number, colour = 'white') =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}"><rect width="100%" height="100%" fill="${colour}"/></svg>`)}`;
const sheets: PlanSheet[] = [
  { id: 'cellar', name: 'Cellar', src: picture(1000, 500), width: 1000, height: 500 },
  {
    id: 'ground',
    name: 'Ground floor',
    src: picture(4000, 2000),
    small: picture(1600, 800),
    width: 4000,
    height: 2000,
  },
  { id: 'first', name: 'First floor', src: picture(4000, 2000), small: picture(1600, 800), width: 4000, height: 2000 },
];
const on = (sheet: string, x: number, y: number) => ({ place: { sheet, x, y } });
const items: PlanItem[] = [
  { key: 'c1', name: 'Camera 1', kind: 'camera', state: 'ok', href: '#c1', ...on('ground', 1000, 1000), note: 'Gate' },
  { key: 'c2', name: 'Camera 2', kind: 'camera', state: 'due', href: '#c2', ...on('ground', 5000, 1000) },
  { key: 'c3', name: 'Camera 3', kind: 'camera', state: 'ok', href: '#c3', ...on('ground', 5060, 1000) },
  { key: 'd1', name: 'Door 1', kind: 'door', state: 'ok', href: '#d1', ...on('ground', 9000, 4000) },
  { key: 'room', name: 'Server room', kind: 'room', href: '#room', ...on('ground', 5000, 4000), plan: '#plan' },
  { key: 'c4', name: 'Camera 4', kind: 'camera', state: 'due', href: '#c4', inside: 'room', placed: true },
  { key: 'c5', name: 'Camera 5', kind: 'camera', state: 'ok', href: '#c5', inside: 'room' },
  { key: 'd2', name: 'Door 2', kind: 'door', state: 'due', href: '#d2', ...on('first', 2000, 2000) },
  { key: 'd3', name: 'Door 3', kind: 'door', state: 'ok', href: '#d3', above: { name: 'the site', href: '#site' } },
  { key: 'd4', name: 'Door 4', kind: 'door', state: 'ok', href: '#d4' },
  { key: 'd5', name: 'Door 5', kind: 'door', state: 'ok', href: '#d5', ...on('attic', 1, 1) },
];
const building: Given = {
  label: 'Building 2',
  sheets,
  items,
  kinds: [
    { key: 'camera', name: 'Cameras', one: 'Camera' },
    { key: 'door', name: 'Doors', one: 'Door', symbol: 'Dr' },
    { key: 'room', name: 'Rooms', one: 'Room' },
  ],
  states: [
    { key: 'due', name: 'Overdue', tone: 'danger' },
    { key: 'ok', name: 'In order', tone: 'success' },
  ],
};

let app: ReturnType<typeof mount> | undefined;
beforeEach(async () => {
  await page.viewport(1100, 900);
  await userEvent.hover(document.documentElement, { position: { x: 1099, y: 899 } });
});
afterEach(async () => {
  vi.restoreAllMocks();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});
interface Page {
  locale?: string;
  theme?: 'light' | 'dark';
  dir?: 'ltr' | 'rtl';
  words?: Record<string, string>;
}
/** Draws a plan; what it gives back is the application's state. */
function render(change: Partial<Given> = {}, page: Page = {}): Given {
  const given = $state<Given>({ ...building, ...change });
  app = mount(Plan, { target: document.body, props: { ...page, given } });
  flushSync();
  return given;
}
const one = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const view = () => one('.t-plan-view');
const pin = (key: string) => one(`[data-pin="${key}"]`);
const pins = () => [...document.querySelectorAll<HTMLElement>('[data-pin]')].map((p) => p.dataset['pin']);
const card = () => one('.t-plan-card') as HTMLElement | null;
const line = () => one('.t-plan-line strong').textContent;
const middle = (e: Element) => {
  const b = e.getBoundingClientRect();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** The spot of the sheet that is under a point of the window. */
const spotAt = (p: { x: number; y: number }) => {
  const b = one('.t-plan-sheet').getBoundingClientRect();
  return [(10_000 * (p.x - b.x)) / b.width, (10_000 * (p.y - b.y)) / b.width];
};
const zoom = () => {
  const sheet = one('.t-plan-sheet').getBoundingClientRect();
  return Math.max(sheet.width / (view().clientWidth - 32), sheet.height / (view().clientHeight - 32));
};
function pointer(type: string, x: number, y: number, more: PointerEventInit = {}, target: Element = view()) {
  const b = view().getBoundingClientRect();
  const init = {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    detail: 1,
  };
  const at = { clientX: b.x + x, clientY: b.y + y };
  target.dispatchEvent(new PointerEvent(type, { ...init, pointerType: 'mouse', ...at, ...more }));
  flushSync();
}
function drag(from: readonly [number, number], to: readonly [number, number]) {
  // a pointer made by a script can't be captured
  view().setPointerCapture = () => undefined;
  pointer('pointerdown', ...from);
  pointer('pointermove', ...to);
  pointer('pointerup', ...to);
  pointer('click', ...to);
}
const settled = async () => {
  await tick();
  await tick();
  flushSync();
};

describe('what a plan shows', () => {
  it('opens on the first sheet with something on it, with each pin at its spot', async () => {
    render();
    await expect.element(button('Ground floor: 5 entries')).toHaveAttribute('aria-pressed', 'true');
    // the two cameras beside each other are one bubble
    expect(pins()).toEqual(['c1', 'c2', 'd1', 'room']);
    for (const [key, x, y] of [
      ['c1', 1000, 1000],
      ['d1', 9000, 4000],
    ] as const) {
      const [sx, sy] = spotAt(middle(pin(key)));
      expect(sx).toBeCloseTo(x, -1);
      expect(sy).toBeCloseTo(y, -1);
    }
    expect(pin('c1').getAttribute('aria-label')).toBe('Camera 1, Camera, In order, Gate');
    expect(pin('c2').getAttribute('aria-label')).toBe('2 entries close together, 1 Overdue, 1 In order');
    expect(pin('c2').dataset['tone']).toBe('danger');
    // the room's pin counts what stands in it, and has the colour of what needs somebody
    expect(pin('room').getAttribute('aria-label')).toBe('Server room, Room, 2 in here, 1 Overdue, 1 In order');
    expect(pin('room').dataset['tone']).toBe('danger');
    const drawn = [...pin('room').querySelectorAll('[data-drawn]')].map((e) => getComputedStyle(e, '::before').content);
    expect(drawn).toEqual(['"R"', '"2"']);
    expect(pin('d1').querySelector('[data-drawn]')!.getAttribute('data-drawn')).toBe('Dr');
    await expectAccessible();
  });

  it('puts a pin at the same spot in a page from right to left', () => {
    render({}, { dir: 'rtl' });
    const [x, y] = spotAt(middle(pin('d1')));
    expect(x).toBeCloseTo(9000, -1);
    expect(y).toBeCloseTo(4000, -1);
    const sheet = one('.t-plan-sheet').getBoundingClientRect();
    const box = view().getBoundingClientRect();
    expect(sheet.left - box.left).toBeCloseTo(box.right - sheet.right, 0);
  });

  it('has every entry in the list, in groups that add up', async () => {
    render();
    const groups = () => [...document.querySelectorAll('summary')].map((s) => s.textContent);
    expect(groups()).toEqual([
      'Ground floor 5',
      'First floor 1',
      'In something that stands on this plan 2',
      'On another plan 1',
      'Not placed yet 1',
      'No longer on the plan 1',
    ]);
    expect(line()).toBe('11 entries');
    for (const s of document.querySelectorAll('summary')) if (!s.parentElement!.hasAttribute('open')) s.click();
    await expect.poll(() => document.querySelectorAll('.t-plan-list li').length).toBe(11);
    const said = [...document.querySelectorAll('.t-plan-list li')].map((li) =>
      li.textContent.replace(/\s+/g, ' ').trim(),
    );
    expect(said).toContain('Camera 5Camera · In order · In Server room · Not placed yet Open');
    expect(said).toContain('Camera 4Camera · Overdue · In Server room Open');
    expect(said).toContain('Door 3Door · In order · On the plan of the site Open');
    await expect.element(page.getByRole('link', { name: 'Open Door 4' })).toHaveAttribute('href', '#d4');
    await expectAccessible();
  });

  it('shows less with the switches, each with the number it keeps, and always says so', async () => {
    const given = render();
    await userEvent.click(button('Overdue 3'));
    expect(line()).toBe('3 of 11 shown: Overdue');
    expect(given.filter).toEqual({ states: ['due'], kinds: undefined });
    // the numbers of the other row are those with this switch
    await expect.element(button('Cameras 2')).toBeVisible();
    await expect.element(button('Doors 1')).toBeVisible();
    // the room doesn't fit itself, but what stands in it does
    expect(pins()).toEqual(['c2', 'room']);
    expect(getComputedStyle(pin('room')).borderStyle).toBe('dashed');
    expect(pin('room').getAttribute('aria-label')).toBe('Server room, Room, 1 in here, 1 Overdue');
    await userEvent.click(button('Doors 1'));
    expect(line()).toBe('1 of 11 shown: Doors, Overdue');
    // the sheet stays; the other one says that the entry is there
    await expect.element(button('Ground floor: 0 entries')).toHaveAttribute('aria-pressed', 'true');
    await expect.element(page.getByText('Nothing to show on this sheet.')).toBeVisible();
    await expect.element(button('First floor: 1 entry')).toBeVisible();
    await expectAccessible();
    await userEvent.click(button('Show all'));
    expect(line()).toBe('11 entries');
    await userEvent.click(button('Without a place 3'));
    expect(line()).toBe('3 of 11 shown: Without a place');
  });

  it('says what the application has left out, and that there are more', async () => {
    const onclear = vi.fn();
    const given = render({ narrowed: { total: 200, text: 'something to do', onclear } });
    expect(line()).toBe('11 of 200 shown: something to do');
    await userEvent.click(button('Show all'));
    expect(onclear).toHaveBeenCalledOnce();
    given.narrowed = undefined;
    given.more = true;
    flushSync();
    expect(line()).toBe('11 of more than 11 shown');
    await expect.element(page.getByText(/^More than 11 entries belong here/)).toBeVisible();
  });

  it('speaks German, and the words of the application first', async () => {
    render({ onspot: () => undefined }, { locale: 'de', words: { 'plan.newHere': 'Mangel melden' } });
    await expect.element(button('Erdgeschoss: 5 Einträge').or(button('Ground floor: 5 Einträge'))).toBeVisible();
    await expect.element(button('Mangel melden')).toBeVisible();
    await expect.element(button('Ganzes Blatt')).toBeVisible();
    await userEvent.click(button('Overdue 3'));
    expect(line()).toBe('3 von 11 gezeigt: Overdue');
  });

  it('counts a switch that nothing here has, and has the way back', async () => {
    const given = render({ filter: { kinds: ['removed'] } });
    expect(line()).toBe('0 of 11 shown: removed');
    await userEvent.click(button('Show all'));
    expect(line()).toBe('11 entries');
    expect(pins().length).toBe(4);
    // the button is gone, the focus isn't
    expect(document.activeElement).toBe(one('.t-plan-line strong'));
    // as from an address: "open only", and nothing is open any more, and no state was described
    given.states = [];
    given.filter = { kinds: ['door', 'removed'], states: ['open'] };
    flushSync();
    expect(line()).toBe('0 of 11 shown: Doors, removed, open');
  });

  it('writes a number as “at least” where not all entries were read', async () => {
    render({ more: true, sheets: [...sheets, { ...sheets[0]!, id: 'roof', name: 'Roof' }] });
    await expect.element(button('Cameras 5+')).toBeVisible();
    await expect.element(button('Overdue 3+')).toBeVisible();
    await expect.element(button('Without a place 3+')).toBeVisible();
    await expect.element(button('Ground floor: 5+ entries')).toBeVisible();
    await expect.element(button('First floor: 1+ entries')).toBeVisible();
    await expect.element(button('Roof: 0+ entries')).toBeVisible();
    expect(one('summary').textContent).toBe('Ground floor 5+');
    expect(view().getAttribute('aria-label')).toBe('Ground floor: 5+ entries');
    expect(pin('room').getAttribute('aria-label')).toBe('Server room, Room, 2+ in here, 1+ Overdue, 1+ In order');
    expect(pin('room').querySelector('.t-plan-count')!.getAttribute('data-drawn')).toBe('2+');
  });

  it('says of a bubble what stands in its entries too', () => {
    const near = { ...items[5]!, inside: 'near' };
    render({ items: [items[0]!, { key: 'near', name: 'Store', kind: 'room', ...on('ground', 1030, 1000) }, near] });
    expect(pin('c1').dataset['tone']).toBe('danger');
    expect(pin('c1').getAttribute('aria-label')).toBe(
      '2 entries close together, 1 more in them, 1 Overdue, 1 In order',
    );
  });

  it('draws the application’s own symbol, and more in the card', async () => {
    const html = (of: (v: never) => string) =>
      createRawSnippet((v: () => never) => ({ render: () => `<i>${of(v())}</i>` }));
    render({
      at: 'c1',
      symbol: html((kind) => `<svg data-kind="${String(kind)}"></svg>`) as Snippet<[string]>,
      card: html((i) => `Photo of ${(i as PlanItem).name}`) as Snippet<[PlanItem]>,
    });
    await settled();
    expect(pin('c1').querySelector('svg[data-kind=camera]')).not.toBeNull();
    expect(pin('c1').querySelector('[data-drawn]')).toBeNull();
    expect(one('.t-plan-legend svg[data-kind=door]')).not.toBeNull();
    expect(card()!.textContent).toContain('Photo of Camera 1');
  });

  it('says that the picture is loading, and has it again when somebody comes back to the sheet', async () => {
    // nobody hears that the cellar's has come
    const silent = (e: Event) => {
      if ((e.target as HTMLImageElement).src === sheets[0]!.src) e.stopPropagation();
    };
    document.addEventListener('load', silent, true);
    const broken = { ...sheets[1]!, src: 'data:image/png;base64,no', small: undefined };
    const given = render({ sheets: [sheets[0]!, broken], sheet: 'cellar' });
    await expect.element(page.getByText('The picture is loading.')).toBeVisible();
    given.sheet = 'ground';
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    expect(one('.t-plan-sheet img').checkVisibility()).toBe(false);
    given.sheet = 'cellar';
    flushSync();
    given.sheet = 'ground';
    flushSync();
    expect(one('.t-plan-sheet img').getAttribute('src')).toBe(broken.src);
    given.sheet = 'cellar';
    flushSync();
    document.removeEventListener('load', silent, true);
    given.sheets = [{ ...sheets[0]!, id: 'again' }];
    given.sheet = 'again';
    await expect.poll(() => page.getByText('The picture is loading.').query()).toBeNull();
  });

  it('keeps long words in the page of a phone', async () => {
    await page.viewport(360, 640);
    const long = 'Inspektionsprotokollzusammenfassungsdokumentationsablage';
    render({
      kinds: [{ key: 'camera', name: long }],
      states: [{ key: 'due', name: long }],
      filter: { states: ['due'] },
      narrowed: { total: 20, text: long, onclear: () => undefined },
      note: long,
      spotLabel: long,
      onspot: () => undefined,
    });
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  });

  it('forgets the list that a phone never shows, also when the browser tells it late that a group is open', async () => {
    const warn = vi.spyOn(console, 'warn');
    await page.viewport(360, 640);
    const given = render();
    // more is read before the event of an open group comes, and the list has gone by then
    given.items = given.items.slice(1);
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('.t-plan-list')).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('says that there is no plan yet, and that a picture is missing', async () => {
    const given = render({ sheets: [] });
    await expect.element(page.getByText('There is no plan yet.')).toBeVisible();
    await expectAccessible();
    given.sheets = [{ id: 'ground', name: 'Ground floor', src: 'data:image/png;base64,no', width: 100, height: 50 }];
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
  });
});

describe('moving around', () => {
  it('zooms by the buttons and moves with the mouse; a dragged sheet was not clicked', async () => {
    const onspot = vi.fn();
    render({ onspot });
    expect(zoom()).toBeCloseTo(1, 1);
    await userEvent.click(button('Zoom in'));
    expect(zoom()).toBeCloseTo(1.5, 1);
    const before = one('.t-plan-sheet').getBoundingClientRect();
    drag([300, 200], [250, 180]);
    const after = one('.t-plan-sheet').getBoundingClientRect();
    expect([after.x - before.x, after.y - before.y]).toEqual([-50, -20]);
    expect(one('.t-plan-spot')).toBeNull();
    await userEvent.click(button('Whole sheet'));
    expect(zoom()).toBeCloseTo(1, 1);
  });

  it('stops moving when the button was let go outside', async () => {
    render();
    await userEvent.click(button('Zoom in'));
    pointer('pointerdown', 300, 200);
    const before = one('.t-plan-sheet').getBoundingClientRect().x;
    pointer('pointermove', 100, 200, { buttons: 0 });
    expect(one('.t-plan-sheet').getBoundingClientRect().x).toBe(before);
  });

  it('lets a button in the card be clicked after the sheet was dragged', async () => {
    const given = render({ at: 'c1' });
    await settled();
    drag([300, 200], [250, 180]);
    expect(given.at).toBe('c1');
    await userEvent.click(button('Close'));
    expect(given.at).toBeUndefined();
  });

  it('leaves the wheel to the page, and zooms at the pointer with Ctrl', () => {
    render();
    const b = view().getBoundingClientRect();
    const p = { x: b.x + 120, y: b.y + 90 };
    const wheel = (ctrlKey: boolean) => {
      const e = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        clientX: p.x,
        clientY: p.y,
        deltaY: -20,
        ctrlKey,
      });
      view().dispatchEvent(e);
      flushSync();
      return e.defaultPrevented;
    };
    const under = spotAt(p);
    expect(wheel(false)).toBe(false);
    expect(zoom()).toBeCloseTo(1, 1);
    for (let i = 0; i < 5; i++) expect(wheel(true)).toBe(true);
    expect(zoom()).toBeGreaterThan(2);
    const now = spotAt(p);
    expect(Math.hypot(now[0]! - under[0]!, now[1]! - under[1]!)).toBeLessThan(10);
  });

  it('zooms and moves with two fingers; one finger on the whole sheet is the page’s', () => {
    render();
    view().setPointerCapture = () => undefined;
    const finger = (type: string, id: number, x: number, y: number) => {
      pointer(type, x, y, { pointerId: id, pointerType: 'touch' });
    };
    const touch = (n: number) => {
      const touches = Array.from({ length: n }, (_, i) => new Touch({ identifier: i, target: view() }));
      const e = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches });
      view().dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect([touch(1), touch(2)]).toEqual([false, true]);
    finger('pointerdown', 1, 200, 200);
    finger('pointerdown', 2, 300, 200);
    const b = view().getBoundingClientRect();
    const under = spotAt({ x: b.x + 250, y: b.y + 200 });
    finger('pointermove', 1, 150, 220);
    finger('pointermove', 2, 350, 220);
    expect(zoom()).toBeCloseTo(2, 1);
    // what was between the fingers is between them still
    const now = spotAt({ x: b.x + 250, y: b.y + 220 });
    expect(Math.abs(now[0]! - under[0]!)).toBeLessThan(15);
    expect(Math.abs(now[1]! - under[1]!)).toBeLessThan(15);
    finger('pointerup', 1, 150, 220);
    finger('pointerup', 2, 350, 220);
    expect(touch(1)).toBe(true);
  });

  it('forgets a finger that was lifted where nobody heard of it', () => {
    render();
    const held: number[] = [];
    view().setPointerCapture = (id) => void held.push(id);
    const finger = (type: string, id: number, x: number, first: boolean, target?: Element) => {
      pointer(type, x, 200, { pointerId: id, pointerType: 'touch', isPrimary: first }, target);
    };
    const left = () => one('.t-plan-sheet').getBoundingClientRect().x;
    button('Zoom in')
      .element()
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    flushSync();
    finger('pointerdown', 1, 300, true);
    finger('pointermove', 1, 280, true);
    // the second one joins a move: it is the view's too, whatever it was put on
    finger('pointerdown', 2, 400, false, pin('c1'));
    expect(held).toEqual([1, 2]);
    finger('pointerup', 1, 280, true);
    // … and it is never heard of again: the next finger is alone
    const before = [zoom(), left()];
    finger('pointerdown', 3, 200, true);
    finger('pointermove', 3, 230, true);
    expect(zoom()).toBeCloseTo(before[0]!, 5);
    expect(left() - before[1]!).toBeCloseTo(30, 0);
    // the browser took it for something else
    pointer('pointercancel', 230, 200, { pointerId: 3, pointerType: 'touch', isPrimary: true });
    finger('pointermove', 3, 260, true);
    expect(left() - before[1]!).toBeCloseTo(30, 0);
  });

  it('joins pins for a finger that it leaves apart for a mouse', () => {
    const two = [items[0]!, { ...items[3]!, ...on('ground', 1540, 1000) }];
    render({ items: two });
    const apart = middle(pin('d1')).x - middle(pin('c1')).x;
    expect(apart).toBeGreaterThan(36);
    expect(apart).toBeLessThan(44);
    void unmount(app!);
    document.body.innerHTML = '';
    const media = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((q) => media(q === '(pointer: coarse)' ? 'all' : q));
    render({ items: two });
    expect(pins()).toEqual(['c1']);
  });

  it('keeps the focus when the pin that has it goes into a bubble, whatever took it there', async () => {
    render();
    await userEvent.click(button('Large'));
    pin('c2').focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => pins()).toContain('c3');
    pin('c3').focus();
    const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 200 });
    for (let i = 0; i < 12; i++) view().dispatchEvent(new WheelEvent('wheel', e));
    flushSync();
    expect(pins()).not.toContain('c3');
    await expect.poll(() => document.activeElement).toBe(pin('c2'));
  });

  it('leaves the whole window when the focus goes elsewhere', async () => {
    render();
    await userEvent.click(button('Large'));
    button('after').element().focus();
    flushSync();
    expect(one('section.t-plan').hasAttribute('popover')).toBe(false);
    expect(document.activeElement?.textContent).toBe('after');
  });

  it('shows a sheet that gets a lower picture', async () => {
    const given = render();
    await userEvent.click(button('Zoom in'));
    drag([300, 300], [300, 20]);
    given.sheets = [sheets[0]!, { ...sheets[1]!, height: 300 }];
    flushSync();
    const [s, v] = [one('.t-plan-sheet').getBoundingClientRect(), view().getBoundingClientRect()];
    expect(s.bottom).toBeGreaterThan(v.top + v.height / 2 - 2);
  });

  it('leaves nothing behind', async () => {
    const kinds = new Map<string, number>();
    for (const target of [window, document]) {
      vi.spyOn(target, 'addEventListener').mockImplementation((type: string) => {
        kinds.set(type, (kinds.get(type) ?? 0) + 1);
      });
      vi.spyOn(target, 'removeEventListener').mockImplementation((type: string) => {
        kinds.set(type, (kinds.get(type) ?? 0) - 1);
      });
    }
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const observed = vi.spyOn(ResizeObserver.prototype, 'observe');
    const dropped = vi.spyOn(ResizeObserver.prototype, 'disconnect');
    render();
    const sheet = view();
    button('Print')
      .element()
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    flushSync();
    expect(one('.t-paper')).not.toBeNull();
    expect([kinds.get('afterprint'), kinds.get('beforeprint')]).toEqual([2, 1]);
    const made = observed.mock.calls.length;
    await unmount(app!);
    app = undefined;
    expect([kinds.get('afterprint'), kinds.get('beforeprint')]).toEqual([0, 0]);
    expect(dropped.mock.calls.length).toBe(made);
    const wheel = new WheelEvent('wheel', { cancelable: true, ctrlKey: true, deltaY: 9 });
    sheet.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
  });

  it('loads the large picture only when somebody zooms in', async () => {
    render();
    const pictures = () => [...document.querySelectorAll<HTMLImageElement>('.t-plan-sheet img')].map((i) => i.src);
    expect(pictures()).toEqual([sheets[1]!.small]);
    // also where the whole sheet is larger than the small picture
    await page.viewport(2600, 1500);
    await userEvent.click(button('Large'));
    await expect.poll(() => one('.t-plan-sheet').getBoundingClientRect().width).toBeGreaterThan(1600);
    expect(pictures()).toEqual([sheets[1]!.small]);
    await userEvent.click(button('Back to the page'));
    await page.viewport(1100, 900);
    for (let i = 0; i < 4; i++) await userEvent.click(button('Zoom in'));
    expect(pictures()).toEqual([sheets[1]!.small, sheets[1]!.src]);
  });

  it('fills the window, and Escape brings it back', async () => {
    render();
    await userEvent.click(button('Large'));
    const section = one('section.t-plan');
    expect(section.matches(':popover-open')).toBe(true);
    expect(section.getBoundingClientRect().width).toBe(1100);
    expect(section.getBoundingClientRect().height).toBe(900);
    // nothing of the page can be scrolled now: the wheel alone zooms
    const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -20 });
    view().dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    expect(section.hasAttribute('popover')).toBe(false);
    await expect.element(button('Large')).toHaveFocus();
  });
});

describe('one entry', () => {
  it('opens its card with a click, and the list shows it too', async () => {
    const given = render();
    pin('c1').click();
    flushSync();
    // a click by a script or a screen reader follows the link; one with the mouse shows the card
    expect(location.hash).toBe('#c1');
    expect(card()).toBeNull();
    await userEvent.click(pin('c1'));
    expect(given.at).toBe('c1');
    expect(card()!.textContent).toMatch(/Camera 1.*Camera.*In order.*Gate.*Open/s);
    expect(one('[aria-current]').textContent).toContain('Camera 1');
    await expectAccessible();
    await userEvent.click(pin('c1'));
    expect(given.at).toBeUndefined();
  });

  it('goes to an entry of another sheet from the list', async () => {
    const given = render();
    await userEvent.click(page.getByText('First floor', { exact: true }).first());
    await userEvent.click(page.getByRole('button', { name: /^Door 2/ }));
    expect([given.sheet, given.at]).toEqual(['first', 'd2']);
    expect(zoom()).toBeCloseTo(3, 1);
    const [p, v] = [middle(pin('d2')), middle(view())];
    expect(Math.hypot(p.x - v.x, p.y - v.y)).toBeLessThan(2);
  });

  it('marks the pin of what has the focus in the list, and takes it out of its bubble', async () => {
    render();
    page
      .getByRole('button', { name: /^Camera 3/ })
      .element()
      .focus();
    flushSync();
    expect(pins()).toEqual(['c1', 'c2', 'c3', 'd1', 'room']);
    expect(pin('c3').classList.contains('t-plan-marked')).toBe(true);
    await userEvent.tab();
    expect(pins()).toEqual(['c1', 'c2', 'd1', 'room']);
  });

  it('opens at the entry the application asks for, also behind a filter, and only once', async () => {
    const given = render({ at: 'd2', filter: { kinds: ['camera'] } });
    await settled();
    expect(given.sheet).toBe('first');
    expect(card()!.textContent).toContain('The switches above would hide this one.');
    await userEvent.click(button('Whole sheet'));
    // the same entries, read again
    given.items = items.map((i) => ({ ...i }));
    flushSync();
    expect(zoom()).toBeCloseTo(1, 1);
    // one that is in something on the plan goes to that
    given.at = 'c4';
    flushSync();
    expect(given.sheet).toBe('ground');
    expect(pin('room').classList.contains('t-plan-marked')).toBe(true);
    expect(card()!.textContent).toContain('In Server room');
    // its group in the list is open, though it isn't one of a sheet
    expect(one('[aria-current]').textContent).toContain('Camera 4');
  });

  it('draws the pin it goes to, also when the filter hides it', async () => {
    render({ at: 'd1', filter: { kinds: ['camera'] } });
    await settled();
    expect(pins()).toContain('d1');
    expect(pin('d1').classList.contains('t-plan-marked')).toBe(true);
  });

  it('says so when the entry isn’t there, and goes to the one before again', async () => {
    const given = render({ at: 'c1' });
    await settled();
    given.at = 'deleted';
    flushSync();
    await expect.element(page.getByText('The entry you were looking for is not among these.')).toBeVisible();
    expect(card()).toBeNull();
    await userEvent.click(button('Whole sheet'));
    given.at = 'c1';
    await settled();
    expect(zoom()).toBeCloseTo(3, 1);
    expect(page.getByText('The entry you were looking for is not among these.').query()).toBeNull();
  });

  it('leaves a click that asks for a new tab to the link', () => {
    const given = render();
    for (const key of ['ctrlKey', 'metaKey', 'shiftKey'] as const) {
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, [key]: true });
      let taken: boolean | undefined;
      const see = (e: Event) => {
        taken = e.defaultPrevented;
        e.preventDefault();
      };
      window.addEventListener('click', see, { once: true });
      pin('c1').dispatchEvent(click);
      expect([key, taken, given.at]).toEqual([key, false, undefined]);
    }
  });

  it('gives the focus back to the pin when the card is closed', async () => {
    render();
    await userEvent.click(pin('d1'));
    button('Close').element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(pin('d1'));
  });

  it('has its card beside its pin, never over it, and says the sheet', async () => {
    await page.viewport(1400, 900);
    const given = render();
    const clear = () => {
      flushSync();
      const [c, p] = [card()!.getBoundingClientRect(), pin(given.at!).getBoundingClientRect()];
      return c.right < p.left || c.left > p.right || c.top > p.bottom || c.bottom < p.top;
    };
    for (const key of ['c1', 'd1', 'room', 'c1']) {
      given.at = undefined;
      await settled();
      await userEvent.click(button('Whole sheet'));
      await userEvent.click(pin(key));
      expect([key, clear()]).toEqual([key, true]);
      expect(card()!.textContent).toContain('Ground floor');
      // over the view it stands in a corner of it
      expect(card()!.getBoundingClientRect().bottom).toBeLessThan(view().getBoundingClientRect().bottom);
    }
    // where there is no room beside the pin, it is below the view
    await page.viewport(760, 900);
    await expect.poll(() => card()!.getBoundingClientRect().top >= view().getBoundingClientRect().bottom).toBe(true);
    expect(clear()).toBe(true);
  });

  it('opens a phone at the entry: the plan, its card and the button of its sheet are in the window', async () => {
    await page.viewport(360, 740);
    const many = ['Cellar 2', 'Cellar 1', 'Ground floor', 'First floor', 'Second floor'].map((name, i) => ({
      ...sheets[1]!,
      id: `s${String(i)}`,
      name,
    }));
    render({ sheets: many, items: [{ ...items[0]!, ...on('s3', 2000, 2000) }], at: 'c1' });
    await settled();
    await settled();
    for (const e of [pin('c1'), card()!]) {
      const b = e.getBoundingClientRect();
      expect([b.top >= 0, b.bottom <= 740]).toEqual([true, true]);
    }
    const b = one('.t-plan-sheets [aria-pressed=true]').getBoundingClientRect();
    expect([b.left >= 0, b.right <= 360]).toEqual([true, true]);
    expect(window.scrollX).toBe(0);
  });

  it('waits for an entry that is read later', async () => {
    const given = render({ at: 'd2', items: [] });
    expect(card()).toBeNull();
    given.items = items;
    await settled();
    expect(given.sheet).toBe('first');
    expect(card()!.textContent).toContain('Door 2');
  });

  it('has the ways on in its card', async () => {
    const onopen = vi.fn();
    const given = render({ onopen, at: 'room' });
    await expect.element(page.getByRole('link', { name: 'Open its plan' })).toHaveAttribute('href', '#plan');
    given.at = 'd3';
    await expect.element(page.getByRole('link', { name: 'On the plan of the site' })).toHaveAttribute('href', '#site');
    given.items = items.map((i) => ({ ...i, href: undefined }));
    flushSync();
    await userEvent.click(button('Open'));
    expect(onopen).toHaveBeenCalledWith(expect.objectContaining({ key: 'd3' }));
    await expectAccessible();
  });
});

describe('the keyboard', () => {
  it('reaches all pins with one Tab stop and the arrows', async () => {
    const given = render();
    button('Print').element().focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(pin('c1'));
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => document.activeElement).toBe(pin('c2'));
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => document.activeElement).toBe(pin('room'));
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => document.activeElement).toBe(pin('d1'));
    await userEvent.keyboard(' ');
    expect(given.at).toBe('d1');
    await userEvent.keyboard('{Escape}');
    expect(given.at).toBeUndefined();
    expect(document.activeElement).toBe(pin('d1'));
    await userEvent.keyboard('{Enter}');
    expect(location.hash).toBe('#d1');
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('after');
  });

  it('goes through all pins with the page keys, in the order of the list', async () => {
    render();
    pin('c1').focus();
    for (const key of ['c2', 'd1', 'room']) {
      await userEvent.keyboard('{PageDown}');
      await expect.poll(() => document.activeElement).toBe(pin(key));
    }
    await userEvent.keyboard('{PageUp}');
    await expect.poll(() => document.activeElement).toBe(pin('d1'));
  });

  it('leaves a key with Ctrl or Alt to the browser', () => {
    render();
    pin('c1').focus();
    const before = zoom();
    for (const more of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }])
      for (const key of ['+', 'ArrowRight', ' ']) {
        const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
        pin('c1').dispatchEvent(e);
        flushSync();
        expect(e.defaultPrevented).toBe(false);
      }
    expect(zoom()).toBe(before);
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(pin('c1'));
  });

  it('opens a bubble with Enter until its entries part, and keeps the focus when they join again', async () => {
    render();
    pin('c2').focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => pins()).toContain('c3');
    await expect.poll(() => document.activeElement).toBe(pin('c2'));
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => document.activeElement).toBe(pin('c3'));
    await userEvent.keyboard('0');
    await expect.poll(() => pins()).not.toContain('c3');
    await expect.poll(() => document.activeElement).toBe(pin('c2'));
  });

  it('opens the page of an entry without an address with Enter', async () => {
    const onopen = vi.fn();
    const given = render({ onopen, items: items.map((i) => ({ ...i, href: undefined })) });
    pin('d1').focus();
    await userEvent.keyboard('{Enter}');
    expect(onopen).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ key: 'd1' }));
    expect(given.at).toBeUndefined();
    await userEvent.click(pin('d1'));
    expect(given.at).toBe('d1');
    expect(onopen).toHaveBeenCalledOnce();
  });

  it('lists what stands on the very same spot', async () => {
    const given = render({ items: [items[0]!, { ...items[3]!, ...on('ground', 1000, 1000) }] });
    await userEvent.click(pin('c1'));
    expect(card()!.textContent).toContain('2 entries close together');
    await expectAccessible();
    // what it lists follows the filter
    given.filter = { kinds: ['door'] };
    flushSync();
    expect(card()).toBeNull();
    given.filter = {};
    flushSync();
    await userEvent.click(card()!.querySelector('li:last-child button')!);
    expect(given.at).toBe('d1');
    expect(card()!.textContent).toContain('Door 1');
  });

  it('skips the list and the plan', async () => {
    render();
    button('Skip the list').element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(button('Cellar: 0 entries')).toHaveFocus();
    button('Skip the plan').element().focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('after');
  });
});

describe('a spot for something new', () => {
  it('is offered only to who may', () => {
    render();
    expect(button('New here').query()).toBeNull();
    pointer('pointerdown', 200, 100);
    pointer('pointerup', 200, 100);
    pointer('click', 200, 100);
    expect(one('.t-plan-spot')).toBeNull();
  });

  it('is where somebody taps, in the unit that is stored, and nothing is done before the button', async () => {
    const onspot = vi.fn();
    render({ onspot, spotLabel: 'Report damage' });
    const b = one('.t-plan-sheet').getBoundingClientRect();
    const v = view().getBoundingClientRect();
    await userEvent.click(view(), { position: { x: b.x - v.x + 0.3 * b.width, y: b.y - v.y + 0.2 * b.width } });
    expect(onspot).not.toHaveBeenCalled();
    await expectAccessible();
    await userEvent.click(one('.t-plan-card button'));
    const [place] = onspot.mock.lastCall as [{ sheet: string; x: number; y: number }];
    expect(place.sheet).toBe('ground');
    expect(Number.isInteger(place.x) && Number.isInteger(place.y)).toBe(true);
    expect(Math.abs(place.x - 3000)).toBeLessThan(40);
    expect(Math.abs(place.y - 2000)).toBeLessThan(40);
    expect(one('.t-plan-spot')).toBeNull();
    // the focus is where a dialog of the application gives it back
    await expect.element(button('Report damage')).toHaveFocus();
  });

  it('calls only near what is near', async () => {
    render({ onspot: () => undefined });
    const at = async (x: number, y: number) => {
      const [b, v] = [one('.t-plan-sheet').getBoundingClientRect(), view().getBoundingClientRect()];
      const unit = b.width / 10_000;
      await userEvent.click(view(), { position: { x: b.x - v.x + x * unit, y: b.y - v.y + y * unit } });
      return card()!.querySelector('strong')!.textContent;
    };
    expect(await at(1600, 1500)).toMatch(/^Near Camera 1, 1/);
    expect(await at(2600, 1000)).toMatch(/^2/);
  });

  it('can be corrected: its card never covers it, and a phone has no word of keys', async () => {
    const clear = () => {
      const [c, p] = [card()!.getBoundingClientRect(), one('.t-plan-spot').getBoundingClientRect()];
      return c.right < p.left || c.left > p.right || c.top > p.bottom || c.bottom < p.top;
    };
    await page.viewport(1400, 900);
    render({ onspot: () => undefined });
    button('New here').element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(one('[role=application]'));
    expect(clear()).toBe(true);
    // into each corner in turn
    for (const [key, n] of [
      ['ArrowLeft', 45],
      ['ArrowDown', 30],
      ['ArrowRight', 95],
      ['ArrowUp', 50],
    ] as const)
      for (let i = 0; i < n; i++) {
        one('.t-plan-spot').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        flushSync();
        expect([key, i, clear()]).toEqual([key, i, true]);
      }
    await page.viewport(360, 740);
    await expect.poll(() => card()!.getBoundingClientRect().top >= view().getBoundingClientRect().bottom).toBe(true);
    expect(clear()).toBe(true);
  });

  it('is found with the keys alone, and said once it rests', async () => {
    const onspot = vi.fn();
    render({ onspot });
    button('New here').element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(one('[role=application]'));
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}{Shift>}{ArrowLeft}{/Shift}');
    await expect.poll(() => one('.t-plan-view > [role=status]').textContent).toMatch(/^5[0-9.]+ % from the left/);
    await userEvent.keyboard('{Enter}');
    const scale = one('.t-plan-sheet').getBoundingClientRect().width / 10_000;
    const { x, y } = onspot.mock.lastCall![0] as { x: number; y: number };
    expect(Math.abs(x - (5000 + 19 / scale))).toBeLessThan(3);
    expect(Math.abs(y - (2500 + 10 / scale))).toBeLessThan(3);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(one('[role=application]'));
    await userEvent.keyboard('{Escape}');
    expect(onspot).toHaveBeenCalledOnce();
    await expect.element(button('New here')).toHaveFocus();
  });
});

describe('print', () => {
  it('prints a page per sheet with numbers, and the rest as lists, only what is shown', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render({ note: 'Shows what you may see.', filter: { kinds: ['camera', 'room'] } });
    await userEvent.click(button('Print'));
    await vi.waitFor(() => {
      expect(print).toHaveBeenCalledOnce();
    });
    const paper = one('.t-paper');
    expect(paper.parentElement).toBe(document.body);
    expect(paper.querySelector('h1')!.textContent).toBe('Building 2');
    expect(paper.querySelector('p')!.textContent).toMatch(
      /^As of .* · 6 of 11 shown: Cameras, Rooms · Shows what you may see\.$/,
    );
    // the head of a table: the browser prints it again on every page
    expect(getComputedStyle(paper.querySelector('.head')!).display).toBe('table-header-group');
    expect([...paper.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Ground floor',
      'In something that stands on this plan',
    ]);
    // the two cameras beside each other have one label with both numbers
    expect([...paper.querySelectorAll('.sheet span')].map((s) => s.textContent)).toEqual(['1', '2–3', '4']);
    expect([...paper.querySelectorAll('ol strong')].map((s) => s.textContent)).toEqual([
      'Camera 1',
      'Camera 2',
      'Camera 3',
      'Server room',
    ]);
    expect([...paper.querySelectorAll('img')].map((i) => i.src)).toEqual([sheets[1]!.small, sheets[1]!.src]);
    expect(one('.t-root:not(.t-paper)').hasAttribute('data-t-unprinted')).toBe(true);
    // it takes as long as the browser prints, and says so
    await expect.element(button('Print')).toHaveAttribute('aria-busy', 'true');
    window.dispatchEvent(new Event('afterprint'));
    flushSync();
    await expect.element(button('Print')).not.toHaveAttribute('aria-busy');
    expect(one('.t-paper')).toBeNull();
    expect(document.querySelector('[data-t-unprinted]')).toBeNull();
  });

  it('has a number for what only holds something that is shown', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render({ filter: { states: ['due'] } });
    await userEvent.click(button('Print'));
    const numbers = [...one('.t-paper').querySelectorAll('.sheet span')];
    expect(numbers.map((s) => [s.textContent.trim(), s.classList.contains('holder')])).toEqual([
      ['1', false],
      ['2', true],
      ['3', false],
    ]);
    expect([...one('.t-paper').querySelectorAll('ol li')].map((l) => l.textContent)).toEqual([
      'Camera 2, Camera, Overdue',
      'Server room, Room, 1 in here, 1 Overdue',
      'Door 2, Door, Overdue',
    ]);
  });

  it('prints without a picture that doesn’t come, and two lists with the same heading', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockReturnValue(new Promise(() => undefined));
    vi.spyOn(window, 'setTimeout').mockImplementation(((run: () => void, ms: number) => {
      if (ms === 5000) queueMicrotask(run);
      return 0;
    }) as typeof setTimeout);
    render({}, { words: { 'plan.unplaced': 'Nowhere', 'plan.gone': 'Nowhere' } });
    button('Print')
      .element()
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    flushSync();
    expect(print).not.toHaveBeenCalled();
    await settled();
    await settled();
    expect(print).toHaveBeenCalledOnce();
    expect([...one('.t-paper').querySelectorAll('h2')].filter((h) => h.textContent === 'Nowhere').length).toBe(2);
  });

  it('gives the browser’s own print the whole sheet with every pin', async () => {
    render();
    for (let i = 0; i < 5; i++) await userEvent.click(button('Zoom in'));
    const before = pins();
    expect(before.length).toBeLessThan(4);
    window.dispatchEvent(new Event('beforeprint'));
    expect(pins()).toEqual(['c1', 'c2', 'd1', 'room']);
    window.dispatchEvent(new Event('afterprint'));
    expect(pins()).toEqual(before);
  });
});

describe('sizes', () => {
  const many = (n: number): PlanItem[] =>
    Array.from({ length: n }, (_, i) => ({
      key: `k${String(i)}`,
      name: `Entry ${String(i)}`,
      kind: 'camera',
      state: i % 7 === 0 ? 'due' : 'ok',
      ...on('ground', (i * 7919) % 10_000, (i * 4513) % 5000),
    }));

  it('draws a thousand pins that don’t touch, and only what is in view', async () => {
    render({ items: many(1000) });
    const entries = () =>
      [...document.querySelectorAll('.t-plan-pin')].reduce(
        (n, p) => n + Number(p.querySelector('.t-plan-count')?.textContent ?? 1),
        0,
      );
    expect(entries()).toBe(1000);
    const spots = [...document.querySelectorAll('.t-plan-pin')].map(middle);
    for (const [i, a] of spots.entries())
      for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(33);
    expect(document.querySelectorAll('.t-plan-list li').length).toBe(100);
    const before = pins().length;
    for (let i = 0; i < 5; i++) await userEvent.click(button('Zoom in'));
    expect(pins().length).toBeLessThan(before);
    await userEvent.click(button('Show 100 more'));
    expect(document.querySelectorAll('.t-plan-list li').length).toBe(200);
    expect(document.querySelector('.t-plan-warn')).toBeNull();
  });

  it('scrolls the list, and only the list, to what was chosen on the plan', async () => {
    const given = render({ items: many(150) });
    const visible = async () => {
      await settled();
      const [row, box] = [one('.t-plan-at').getBoundingClientRect(), one('.t-plan-list').getBoundingClientRect()];
      return row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
    };
    // the last one is behind the hundred that are in the page
    given.at = 'k149';
    expect(await visible()).toBe(true);
    given.at = 'k3';
    expect(await visible()).toBe(true);
    expect(one('.t-plan-list').scrollTop).toBeLessThan(200);
    expect(window.scrollY).toBe(0);
  });

  it('says so when there are more than it draws', () => {
    render({ items: many(1200) });
    expect(line()).toBe('1,200 entries');
    expect(one('.t-plan-warn').textContent).toMatch(/^More than 1,000 entries/);
    const drawn = [...document.querySelectorAll('.t-plan-pin')].map((p) =>
      Number(p.querySelector('.t-plan-count')?.textContent ?? 1),
    );
    expect(drawn.reduce((a, b) => a + b)).toBe(1000);
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    button('Print')
      .element()
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    flushSync();
    const paper = one('.t-paper');
    expect(paper.querySelectorAll('ol li').length).toBe(1000);
    expect(paper.querySelector('.body p')!.textContent).toMatch(/^More than 1,000 entries/);
  });

  it('goes to an entry in the list, also when the group above it closes', async () => {
    const given = render({
      items: [
        ...many(90),
        ...many(90).map((i) => ({ ...i, key: `f${i.key}`, place: { ...i.place!, sheet: 'first' } })),
      ],
    });
    given.at = 'k80';
    await settled();
    given.at = 'fk7';
    await settled();
    await settled();
    const [row, box] = [one('.t-plan-at').getBoundingClientRect(), one('.t-plan-list').getBoundingClientRect()];
    expect([row.top >= box.top - 1, row.bottom <= box.bottom + 1]).toEqual([true, true]);
  });

  it('gives the sheet the window on a phone, and the list no more than half of it', async () => {
    await page.viewport(360, 740);
    render({ items: many(200), note: 'Shows what you may see.', onspot: () => undefined }, { locale: 'de' });
    const area = () => view().clientWidth * view().clientHeight;
    const before = area();
    await userEvent.click(button('Liste'));
    expect(one('.t-plan-list').clientHeight).toBeLessThanOrEqual(370);
    await userEvent.click(button('Vollbild'));
    await expect.poll(area).toBeGreaterThan(1.5 * before);
    expect(line()).toBe('200 Einträge');
    await expectAccessible();
    await userEvent.click(button('Zurück zur Seite'));
    // held sideways, and with large letters
    for (const [w, h] of [
      [740, 360],
      [720, 450],
    ] as const) {
      await page.viewport(w, h);
      await settled();
      await userEvent.click(button('Vollbild'));
      expect([w, view().clientHeight > 0.8 * h]).toEqual([w, true]);
      const [b, name] = [one('.t-plan-sheets [aria-pressed=true]'), one('.t-plan-sheets [aria-pressed=true] span')];
      expect(b.clientHeight).toBeGreaterThan(30);
      expect(name.getBoundingClientRect().bottom).toBeLessThanOrEqual(b.parentElement!.getBoundingClientRect().bottom);
      await userEvent.click(button('Zurück zur Seite'));
    }
  });

  it('fits a phone: the list is behind a button, and choosing there shows the plan', async () => {
    await page.viewport(360, 640);
    render({ note: 'Shows what you may see.', onspot: () => undefined }, { locale: 'de' });
    const wide = () => document.documentElement.scrollWidth;
    expect(wide()).toBeLessThanOrEqual(360);
    expect(one('.t-plan-list')).toBeNull();
    await expectAccessible();
    await userEvent.click(button('Liste'));
    expect(wide()).toBeLessThanOrEqual(360);
    await expectAccessible();
    await userEvent.click(page.getByRole('button', { name: /^Door 1/ }));
    const b = view().getBoundingClientRect();
    expect(b.top).toBeGreaterThanOrEqual(0);
    expect(b.bottom).toBeLessThanOrEqual(641);
    expect(card()!.getBoundingClientRect().right).toBeLessThanOrEqual(b.right);
    await userEvent.click(button('Vollbild'));
    expect(wide()).toBeLessThanOrEqual(360);
    await expectAccessible();
  });

  it('is readable in the dark', async () => {
    render({ at: 'room', onspot: () => undefined }, { theme: 'dark' });
    await settled();
    await expectAccessible();
  });
});

describe('PlanCutout', () => {
  const place = { sheet: 'first', x: 2000, y: 4000 };
  function cutout(props: { place?: PlanPlace; tone?: 'danger'; href?: string; onopen?: () => void }) {
    app = mount(Plan, {
      target: document.body,
      props: { cutout: { name: 'Camera 12', sheet: sheets[2], place, plan: 'Building 2', ...props }, width: '300px' },
    });
    flushSync();
  }

  it('has the spot in its middle, and links to the plan', async () => {
    cutout({ href: '#/plan?at=c12', tone: 'danger' });
    const link = page.getByRole('link', { name: 'Camera 12 on the plan: Building 2, First floor' });
    await expect.element(link).toHaveAttribute('href', '#/plan?at=c12');
    const [img, box] = [one('.t-cutout img').getBoundingClientRect(), middle(one('.t-cutout-view'))];
    expect((10_000 * (box.x - img.x)) / img.width).toBeCloseTo(2000, -1);
    expect((10_000 * (box.y - img.y)) / img.width).toBeCloseTo(4000, -1);
    expect(one('.t-cutout img').getAttribute('src')).toBe(sheets[2]!.small);
    await expectAccessible();
  });

  it('says that the place doesn’t count any more, without a picture', async () => {
    const onopen = vi.fn();
    cutout({ place: { ...place, y: 5002 }, onopen });
    expect(one('.t-cutout img')).toBeNull();
    await userEvent.click(button('Camera 12 on the plan: Building 2, No longer on the plan'));
    expect(onopen).toHaveBeenCalledOnce();
  });
});
