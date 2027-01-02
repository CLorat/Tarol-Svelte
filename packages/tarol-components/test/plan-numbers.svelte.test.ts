// Entries that only hold others, and numbers from who knows more than is sent (docs/migration/plans-3.md).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type { PlanFilter, PlanItem, PlanNumbers, PlanSheet, SavePlace } from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';

interface Given {
  label: string;
  sheets: readonly PlanSheet[];
  items: readonly PlanItem[];
  kinds?: readonly { key: string; name: string; one?: string }[];
  states?: readonly { key: string; name: string; tone?: 'danger' | 'success' }[];
  filter?: PlanFilter | undefined;
  at?: string | undefined;
  more?: boolean;
  numbers?: PlanNumbers | undefined;
  narrowed?: { total: number; text: string; onclear: () => void };
  onplace?: SavePlace;
}
const src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"/>')}`;
const sheets = ['ground', 'first'].map((id) => ({ id, name: `The ${id} floor`, src, width: 4000, height: 2000 }));
const on = (x: number, sheet = 'ground') => ({ place: { sheet, x, y: 2000 } });
/** An application whose own filter leaves the room out: what is in it still is where the room is. */
const items: PlanItem[] = [
  { key: 'room', name: 'Server room', kind: 'room', holder: true, ...on(5000) },
  { key: 'c1', name: 'Camera 1', kind: 'camera', state: 'due', inside: 'room' },
  { key: 'c2', name: 'Camera 2', kind: 'camera', state: 'ok', inside: 'room' },
  { key: 'c3', name: 'Camera 3', kind: 'camera', state: 'ok', ...on(2000) },
  { key: 'd1', name: 'Door 1', kind: 'door', state: 'ok' },
];
const building: Given = {
  label: 'Building 2',
  sheets,
  items,
  kinds: [
    { key: 'camera', name: 'Cameras', one: 'Camera' },
    { key: 'door', name: 'Doors', one: 'Door' },
  ],
  states: [
    { key: 'due', name: 'Overdue', tone: 'danger' },
    { key: 'ok', name: 'In order', tone: 'success' },
  ],
};
let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  vi.restoreAllMocks();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render(change: Partial<Given> = {}, more: { locale?: string; theme?: 'light' | 'dark' } = {}): Given {
  const given = $state<Given>({ ...building, ...change });
  app = mount(Plan, { target: document.body, props: { ...more, given } });
  flushSync();
  return given;
}
/** Saves a place, as an application does. */
const saves =
  (given: Given): SavePlace =>
  ({ key }, place) => {
    given.items = given.items.map((i) => (i.key === key ? { ...i, place } : i));
    return Promise.resolve({
      ok: true,
      value: undefined,
      status: 200,
      version: 1,
      replayed: false,
      stale: false,
      notModified: false,
    });
  };
const text = (e: Element) => e.textContent.replace(/\s+/g, ' ').trim();
const all = (selector: string) => [...document.querySelectorAll(selector)].map(text);
const pin = (key: string) => document.querySelector<HTMLElement>(`[data-pin="${key}"]`);
const pinName = (key: string) => pin(key)?.getAttribute('aria-label');
const drawn = (key: string) =>
  pin(key)?.querySelector<HTMLElement>('.t-plan-count')?.dataset['drawn'] ??
  pin(key)?.querySelector('.t-plan-count')?.textContent;
const line = () => all('.t-plan-line strong')[0];
const chips = () => all('.t-plan-legend button');
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const warning = () => all('.t-plan-warn').join();

describe('an entry that only holds others', () => {
  it('has a pin that says so, and is no entry, no kind and no row', async () => {
    render();
    expect(pinName('room')).toBe('Server room, Only here for what is in it, 2 in here, 1 Overdue, 1 In order');
    expect(pin('room')?.classList).toContain('t-plan-holder');
    expect(drawn('room')).toBe('2');
    expect(line()).toBe('4 entries');
    // no switch for a kind that only it has
    expect(chips().map((c) => c.replace(/^\S /, ''))).toEqual([
      'Cameras 3',
      'Doors 1',
      'Overdue 1',
      'In order 3',
      'Without a place 3',
    ]);
    expect(all('.t-plan-list summary')).toEqual([
      'The ground floor 1',
      'In something that stands on this plan 2',
      'Not placed yet 1',
    ]);
    expect(all('.t-plan-list strong')).toEqual(['Camera 3']);
    await expect.element(button('The ground floor: 1 entry')).toBeVisible();
    await expectAccessible();
  });

  it('goes with the last thing in it that is shown', () => {
    const given = render();
    given.filter = { kinds: ['door'] };
    flushSync();
    expect(pin('room')).toBeNull();
    given.filter = { states: ['due'] };
    flushSync();
    expect(pinName('room')).toContain('1 in here, 1 Overdue');
    given.filter = undefined;
    given.items = items.filter((i) => i.inside === undefined);
    flushSync();
    expect(pin('room')).toBeNull();
    expect(line()).toBe('2 entries');
  });

  it('says it in its card, and what is in it leads there', async () => {
    render({ at: 'c1' });
    await expect.element(page.getByRole('group', { name: 'Camera 1' }).getByText('In Server room')).toBeVisible();
    await userEvent.click(pin('room')!);
    const card = page.getByRole('group', { name: 'Server room' });
    await expect.element(card.getByText('Only here for what is in it')).toBeVisible();
    await expect.element(card.getByText('2 in here, 1 Overdue, 1 In order')).toBeVisible();
    // the switches have nothing to do with it
    expect(card.getByText('switches').query()).toBeNull();
  });

  it('isn’t counted in a bubble, which says what is in it', () => {
    const given = render({ items: [...items, { key: 'c4', name: 'Camera 4', kind: 'camera', ...on(5010) }] });
    expect(pinName('room')).toBe('2 pins close together, 1 entry, 2 more in them, 1 Overdue, 1 In order');
    expect(drawn('room')).toBe('1');
    given.items = [
      ...items,
      { key: 'hall', name: 'Hall', holder: true, ...on(5010) },
      { ...items[1]!, key: 'c5', inside: 'hall' },
    ];
    flushSync();
    expect(pinName('room')).toBe('2 pins close together, 3 in here, 2 Overdue, 1 In order');
    expect(drawn('room')).toBe('3');
    expect(pin('room')?.classList).toContain('t-plan-holder');
  });

  it('isn’t among those to be placed', async () => {
    const lost: PlanItem = { key: 'lost', name: 'Old room', holder: true };
    const given = render({ items: [...items, lost] });
    given.onplace = saves(given);
    flushSync();
    expect(line()).toBe('4 entries');
    expect(document.body.textContent).not.toContain('Old room');
    // nor is it the next one
    await userEvent.click(pin('c3')!);
    await userEvent.click(button('Move'));
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText('Camera 3 is placed. 1 is not placed yet.')).toBeVisible();
    await expect.element(button('Next: Door 1')).toBeVisible();
  });
});

/** 4,300 entries, of which the application sends four. */
const numbers: PlanNumbers = {
  total: 4300,
  kinds: { camera: 4000, door: 250, lamp: 50 },
  states: { due: 300, ok: 4000 },
  without: 1200,
  sheets: { ground: 2000, first: 1100 },
  groups: { inside: 800, above: 100, unplaced: 290, gone: 10 },
  holds: { room: 800 },
};
describe('numbers from outside', () => {
  it('are said as they are, and how many of them are here', async () => {
    render({ numbers });
    expect(line()).toBe('4 of 4,300 shown');
    expect(warning()).toBe('Only 4 of 4,300 entries are here. Choose fewer with the switches above.');
    expect(chips().map((c) => c.replace(/^\S /, ''))).toEqual([
      'Cameras 4,000',
      'Doors 250',
      'lamp 50',
      'Overdue 300',
      'In order 4,000',
      'Without a place 1,200',
    ]);
    expect(all('.t-plan-sheets button')).toEqual(['The ground floor 1 of 2,000', 'The first floor 0 of 1,100']);
    await expect.element(button('The ground floor: 1 of 2,000 entries')).toBeVisible();
    await expect.element(page.getByRole('group', { name: 'The ground floor: 1 of 2,000 entries' })).toBeVisible();
    expect(all('.t-plan-list summary')).toEqual([
      'The ground floor 1 of 2,000',
      'The first floor 0 of 1,100',
      'In something that stands on this plan 2 of 800',
      'On another plan 0 of 100',
      'Not placed yet 1 of 290',
      'No longer on the plan 0 of 10',
    ]);
    expect(all('.t-plan-list details[open] p')).toEqual(['1,999 more are not listed here.']);
    // what is in the room: all are counted, of their states only those that are here
    expect(pinName('room')).toBe('Server room, Only here for what is in it, 800 in here, 1+ Overdue, 1+ In order');
    expect(drawn('room')).toBe('800');
    await userEvent.click(button('The first floor: 0 of 1,100 entries'));
    await expect.element(page.getByText('The first floor: 0 of 1,100 entries')).toBeVisible();
    await expectAccessible();
  });

  it('don’t count for other switches than they were counted with', () => {
    const given = render({ numbers, filter: { kinds: ['camera'] } });
    expect(line()).toBe('3 of 4,300 shown: Cameras');
    expect(chips().join()).toContain('Cameras 3+');
    expect(all('.t-plan-sheets button')).toEqual(['The ground floor 1+', 'The first floor 0+']);
    expect(drawn('room')).toBe('2+');
    given.numbers = { ...numbers, filter: { kinds: ['camera'] }, states: { due: 280 } };
    flushSync();
    expect(chips().join()).toContain('Cameras 4,000');
    expect(chips().join()).toContain('Overdue 280');
    // nobody said this one
    expect(chips().join()).toContain('In order 2+');
  });

  it('are not “at least” where the switches keep only what is here', () => {
    const given = render({
      numbers: { total: 4300, filter: { kinds: ['camera'], states: ['due'] }, kinds: { camera: 1, door: 7 } },
      filter: { states: ['due'], kinds: ['camera'] },
    });
    expect(line()).toBe('1 of 4,300 shown: Cameras, Overdue');
    expect(warning()).toBe('');
    expect(drawn('room')).toBe('1');
    expect(all('.t-plan-sheets button')).toEqual(['The ground floor 0', 'The first floor 0']);
    // what the switches leave out can still be more
    expect(chips().join()).toMatch(/Cameras 1,. Doors 7,Overdue 1\+,In order 2\+/);
    // one is missing: said again
    given.numbers = { ...given.numbers!, kinds: { camera: 2, door: 7 } };
    flushSync();
    expect(warning()).toBe('Only 4 of 4,300 entries are here. Choose fewer with the switches above.');
    expect(drawn('room')).toBe('1+');
  });

  it('know whether all without a place are here, where only those are asked for', () => {
    const filter = { unplaced: true };
    const given = render({ filter, numbers: { total: 4300, filter, without: 3, groups: { inside: 2, unplaced: 1 } } });
    expect(line()).toBe('3 of 4,300 shown: Without a place');
    expect(warning()).toBe('');
    expect(chips().join()).toMatch(/Without a place 3$/);
    given.numbers = { ...given.numbers!, without: 1200 };
    flushSync();
    expect(warning()).toBe('Only 4 of 4,300 entries are here. Choose fewer with the switches above.');
    expect(chips().join()).toContain('Without a place 1,200');
  });

  it('are of what is left where the application itself has left some out, and the line says of how many', () => {
    const onclear = vi.fn();
    render({ numbers, narrowed: { total: 9000, text: 'Search: cam', onclear } });
    expect(line()).toBe('4 of 9,000 shown: Search: cam');
    expect(warning()).toBe('Only 4 of 4,300 entries are here. Choose fewer with the switches above.');
  });

  it('never say less than is drawn', () => {
    const given = render({
      numbers: { total: 4300, kinds: { camera: 1 }, sheets: { ground: 0 }, groups: { inside: 1 }, holds: { room: 1 } },
    });
    expect(chips().join()).toContain('Cameras 3+');
    expect(all('.t-plan-sheets button')[0]).toBe('The ground floor 1+');
    expect(all('.t-plan-list summary')[1]).toBe('In something that stands on this plan 2+');
    expect(drawn('room')).toBe('2+');
    // a total that is less than what is here says nothing about what is missing
    given.numbers = { total: 3 };
    flushSync();
    expect([line(), warning()]).toEqual(['4 entries', '']);
    given.more = true;
    flushSync();
    expect(line()).toBe('4 of more than 4 shown');
    // and one that is the same says that all are here, whatever `more` says
    given.numbers = { total: 4, kinds: { camera: 99 } };
    flushSync();
    expect([line(), warning()]).toEqual(['4 entries', '']);
    expect(chips().join()).toContain('Cameras 3,');
  });

  it('keep the pin of a room whose things are none of those that were sent', () => {
    render({ numbers: { total: 90, holds: { room: 12 } }, items: items.filter((i) => i.inside === undefined) });
    expect(pinName('room')).toBe('Server room, Only here for what is in it, 12 in here');
    expect(drawn('room')).toBe('12');
  });

  it('say a plus on paper and where somebody places, too', async () => {
    const given = render({ numbers });
    given.onplace = saves(given);
    flushSync();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await userEvent.click(button('Print'));
    await expect.poll(() => print.mock.calls.length).toBe(1);
    expect(document.querySelector('.t-paper')?.textContent).toContain('4 of 4,300 shown');
    dispatchEvent(new Event('afterprint'));
    await userEvent.click(pin('c3')!);
    await userEvent.click(button('Move'));
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText('Camera 3 is placed. 1+ are not placed yet.')).toBeVisible();
  });

  it.each(['light', 'dark'] as const)('fit a phone and have no axe violation, in German, %s', async (theme) => {
    await page.viewport(360, 740);
    render({ numbers, at: 'room' }, { locale: 'de', theme });
    expect(line()).toBe('4 von 4.300 gezeigt');
    expect(warning()).toBe('Hier sind nur 4 von 4.300 Einträgen. Wählen Sie oben weniger aus.');
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await userEvent.click(button('Liste'));
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await expectAccessible();
    await page.screenshot({ path: `../.vitest/attachments/numbers-${theme}.png` });
  });
});
