// One thing with several pins: it is counted once, each of its pins is there, and the numbers add up (docs/migration/plans-4.md).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type { PlanFilter, PlanItem, PlanKind, PlanNumbers, PlanSheet, PlanState } from '../src/lib/plans/index.js';
import { arrange, fits, holding, things } from '../src/lib/plans/plan.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';

const src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"/>')}`;
const sheets: PlanSheet[] = ['ground', 'first'].map((id) => ({
  id,
  name: `The ${id} floor`,
  src,
  width: 4000,
  height: 2000,
}));
const on = (x: number, sheet = 'ground') => ({ place: { sheet, x, y: 2000 } });
/** A camera at three spots, a room with a pin on each floor, and what is in the room. */
const items: PlanItem[] = [
  { key: 'c1:a', thing: 'c1', name: 'Camera 1', kind: 'camera', state: 'due', ...on(1000) },
  { key: 'c1:b', thing: 'c1', name: 'Camera 1', kind: 'camera', state: 'due', ...on(3000) },
  { key: 'c1:c', thing: 'c1', name: 'Camera 1', kind: 'camera', state: 'due', ...on(2000, 'first') },
  { key: 'c2', name: 'Camera 2', kind: 'camera', state: 'ok', ...on(5000) },
  { key: 'r:a', thing: 'r', name: 'Server room', kind: 'room', ...on(8000) },
  { key: 'r:b', thing: 'r', name: 'Server room', kind: 'room', ...on(8000, 'first') },
  { key: 'c3', name: 'Camera 3', kind: 'camera', state: 'ok', inside: 'r' },
  { key: 'c4', name: 'Camera 4', kind: 'camera', state: 'due', inside: 'r' },
  { key: 'c5', name: 'Camera 5', kind: 'camera', state: 'ok' },
];
interface Given {
  label: string;
  sheets: PlanSheet[];
  items: PlanItem[];
  kinds: PlanKind[];
  states: PlanState[];
  filter?: PlanFilter;
  sheet?: string;
  at?: string | undefined;
  numbers?: PlanNumbers;
}
const building: Given = {
  label: 'Building 2',
  sheets,
  items,
  kinds: [
    { key: 'camera', name: 'Cameras', one: 'Camera' },
    { key: 'room', name: 'Rooms', one: 'Room' },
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
function render(change: Partial<Given> = {}, more: { locale?: string; theme?: 'light' | 'dark' } = {}) {
  const given = $state<Given>({ ...building, ...change });
  app = mount(Plan, { target: document.body, props: { ...more, given } });
  flushSync();
  return given;
}
const text = (e: Element) => e.textContent.replace(/\s+/g, ' ').trim();
const all = (selector: string) => [...document.querySelectorAll(selector)].map(text);
const pin = (key: string) => document.querySelector<HTMLElement>(`[data-pin="${key}"]`);
const pinName = (key: string) => pin(key)?.getAttribute('aria-label');
const drawn = (key: string) =>
  pin(key)?.querySelector<HTMLElement>('.t-plan-count')?.dataset['drawn'] ??
  pin(key)?.querySelector('.t-plan-count')?.textContent;
const line = () => all('.t-plan-line strong')[0];
const chips = () => all('.t-plan-legend button').map((c) => c.replace(/^\S (?=Cameras|Rooms)/, ''));
const headings = () => all('.t-plan-list summary');
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** What the headings of the list say together. */
const sum = () => headings().reduce((n, h) => n + Number(/\d+$/.exec(h)?.[0]), 0);

describe('one thing with several pins', () => {
  it('is one in the line, the switches and a room, and a pin on each sheet; the two add up', async () => {
    render();
    expect(line()).toBe('6 entries, 3 further pins');
    expect(chips()).toEqual(['Cameras 5', 'Rooms 1', 'Overdue 2', 'In order 3', 'Without a place 3']);
    expect(headings()).toEqual([
      'The ground floor 4',
      'The first floor 2',
      'In something that stands on this plan 2',
      'Not placed yet 1',
    ]);
    expect(sum()).toBe(6 + 3);
    // a pin is no entry here, and isn't called one
    await expect.element(button('The ground floor: 4 pins')).toBeVisible();
    await expect.element(button('The first floor: 2 pins')).toBeVisible();
    await expectAccessible();
  });

  it('says which of its pins each is, in the pin, the list and the card', async () => {
    const given = render({ at: 'c1:b' });
    expect(pinName('c1:a')).toBe('Camera 1, pin 1 of 3, Camera, Overdue');
    expect(pinName('c1:b')).toBe('Camera 1, pin 2 of 3, Camera, Overdue');
    expect(pinName('c2')).toBe('Camera 2, Camera, In order');
    expect(all('.t-plan-row small').slice(0, 2)).toEqual([
      'pin 1 of 3 · Camera · Overdue',
      'pin 2 of 3 · Camera · Overdue',
    ]);
    const card = page.getByRole('group', { name: 'Camera 1' });
    await expect.element(card.getByText('Camera · The ground floor · pin 2 of 3')).toBeVisible();
    given.at = 'c1:c';
    await expect.element(card.getByText('Camera · The first floor · pin 3 of 3')).toBeVisible();
  });

  it('has each of its pins say what is in it, and is marked at all of them', async () => {
    const given = render();
    const says = 'Server room, pin 1 of 2, Room, 2 in here, 1 Overdue, 1 In order';
    expect(pinName('r:a')).toBe(says);
    expect(drawn('r:a')).toBe('2');
    given.at = 'c3';
    flushSync();
    // one that it stands in is on the sheet that is shown: nobody is taken to another one
    await expect.element(button('The ground floor: 4 pins')).toHaveAttribute('aria-pressed', 'true');
    expect(pin('r:a')?.classList).toContain('t-plan-marked');
    given.at = undefined;
    given.sheet = 'first';
    flushSync();
    expect(pinName('r:b')).toBe(says.replace('1 of 2', '2 of 2'));
    given.at = 'c4';
    flushSync();
    await expect.element(button('The first floor: 2 pins')).toHaveAttribute('aria-pressed', 'true');
    expect(pin('r:b')?.classList).toContain('t-plan-marked');
    await expect.element(page.getByRole('group', { name: 'Camera 4' }).getByText('In Server room')).toBeVisible();
  });

  it('is counted so with every switch, and the further pins are those that are shown', () => {
    const given = render({ filter: { states: ['due'] } });
    expect(line()).toBe('2 of 6 shown, 2 further pins: Overdue');
    expect(chips()).toEqual(['Cameras 2', 'Rooms 0', 'Overdue 2', 'In order 3', 'Without a place 1']);
    expect(sum()).toBe(2 + 2);
    given.filter = { kinds: ['room'] };
    flushSync();
    expect(line()).toBe('1 of 6 shown, 1 further pin: Rooms');
    given.filter = { unplaced: true };
    flushSync();
    expect(line()).toBe('3 of 6 shown: Without a place');
    given.filter = { kinds: ['camera'], states: ['ok'] };
    flushSync();
    expect(line()).toBe('3 of 6 shown: Cameras, In order');
  });

  it('in a bubble, the pins are counted, and what is in a room is once', async () => {
    render({
      items: [
        ...items.filter((i) => !i.key.startsWith('c1') && !i.key.startsWith('r')),
        { key: 'c1:a', thing: 'c1', name: 'Camera 1', state: 'due', ...on(1000) },
        { key: 'c1:b', thing: 'c1', name: 'Camera 1', state: 'due', ...on(1010) },
        { key: 'r:a', thing: 'r', name: 'Server room', ...on(1020) },
        { key: 'r:b', thing: 'r', name: 'Server room', ...on(1030) },
      ],
    });
    expect(pinName('c1:a')).toBe('4 pins close together, 2 entries, 2 more in them, 2 Overdue, 1 In order');
    expect(drawn('c1:a')).toBe('4');
    await expectAccessible();
  });

  it('in a bubble with one that only holds others, its name has the number that is seen', () => {
    render({
      items: [
        { key: 'c1:a', thing: 'c1', name: 'Camera 1', ...on(1000) },
        { key: 'c1:b', thing: 'c1', name: 'Camera 1', ...on(1010) },
        { key: 'r', name: 'Server room', holder: true, ...on(1020) },
        { key: 'c3', name: 'Camera 3', inside: 'r' },
      ],
    });
    expect(pinName('c1:a')).toBe('2 pins close together, 1 entry, 1 more in them');
    expect(drawn('c1:a')).toBe('2');
  });

  it('with one pin for each thing nothing is said of pins', () => {
    render({ items: items.filter((i) => !['c1:b', 'c1:c', 'r:b'].includes(i.key)) });
    expect(line()).toBe('6 entries');
    expect(pinName('c1:a')).toBe('Camera 1, Camera, Overdue');
    expect(document.querySelector('.t-plan-view')?.getAttribute('aria-label')).toBe('The ground floor: 3 entries');
  });

  it('that only holds others has no number at any of its pins, and both go with what is in it', () => {
    const given = render({ items: items.map((i) => (i.thing === 'r' ? { ...i, holder: true } : i)) });
    expect(line()).toBe('5 entries, 2 further pins');
    expect(pinName('r:a')).toBe(
      'Server room, pin 1 of 2, Room, Only here for what is in it, 2 in here, 1 Overdue, 1 In order',
    );
    given.filter = { kinds: ['room'] };
    flushSync();
    expect(pin('r:a')).toBeNull();
  });

  it('that has lost one of its places isn’t without a place, and the list still adds up', () => {
    const lost: PlanItem = { key: 'c2:b', thing: 'c2', name: 'Camera 2', kind: 'camera', state: 'due', gone: true };
    const given = render({ items: [...items, lost] });
    expect(line()).toBe('6 entries, 4 more in the list');
    expect(sum()).toBe(6 + 4);
    expect(chips()).toContain('Without a place 3');
    // counted in the state of each of its entries, as the switch keeps it
    expect(chips().slice(2, 4)).toEqual(['Overdue 3', 'In order 3']);
    given.items = [
      { ...lost, state: undefined },
      { ...lost, key: 'c2', state: undefined, gone: false },
    ];
    flushSync();
    expect(line()).toBe('1 entry, 1 more in the list');
    expect(chips()).toContain('Without a place 1');
  });

  it('is one in the numbers from outside, whose room is named by the thing or by each pin', () => {
    const numbers = { total: 40, kinds: { camera: 38, room: 2 }, sheets: { ground: 30 }, holds: { r: 12 } };
    const given = render({ numbers });
    expect(line()).toBe('6 of 40 shown, 3 further pins');
    expect(chips().slice(0, 2)).toEqual(['Cameras 38', 'Rooms 2']);
    expect(document.querySelector('.t-plan-view')?.getAttribute('aria-label')).toBe('The ground floor: 4 of 30 pins');
    expect(headings()[0]).toBe('The ground floor 4 of 30');
    expect(drawn('r:a')).toBe('12');
    expect(all('.t-plan-warn')).toEqual(['Only 6 of 40 entries are here. Choose fewer with the switches above.']);
    given.numbers = { ...numbers, holds: { 'r:a': 12, 'r:b': 12 } };
    flushSync();
    expect(drawn('r:a')).toBe('12');
    // all there is: the things that are given, not their pins
    given.numbers = { total: 6 };
    flushSync();
    expect(line()).toBe('6 entries, 3 further pins');
    expect(all('.t-plan-warn')).toEqual([]);
  });

  it('two pins of one room in a bubble have its number once; where they hold different things, at least what is there', () => {
    const two = items.map((i) => (i.key === 'r:b' ? { ...i, ...on(8010) } : i));
    const given = render({ items: two, numbers: { total: 40, holds: { r: 12 } } });
    expect(pinName('r:a')).toBe('2 pins close together, 1 entry, 12 more in them, 1+ Overdue, 1+ In order');
    given.items = two.map((i) =>
      i.key === 'c3' ? { ...i, inside: 'r:a' } : i.key === 'c4' ? { ...i, inside: 'r:b' } : i,
    );
    given.numbers = { total: 40, holds: { 'r:a': 7, 'r:b': 5 } };
    flushSync();
    expect(pinName('r:a')).toContain('2+ more in them');
  });

  it('is in each state that its entries have, and nothing is missing if all that the switches keep are here', () => {
    const two: PlanItem[] = [
      { key: 'a', thing: 'x', name: 'X', state: 'due', ...on(1000) },
      { key: 'b', thing: 'x', name: 'X', state: 'ok', ...on(3000) },
    ];
    const filter = { states: ['due', 'ok'] };
    const given = render({ items: two, filter, numbers: { total: 40, filter, states: { due: 1, ok: 1 } } });
    expect(all('.t-plan-warn')).toEqual([]);
    expect(headings()).toEqual(['The ground floor 2']);
    given.numbers = { total: 40, filter, states: { due: 2, ok: 1 } };
    flushSync();
    expect(all('.t-plan-warn').length).toBe(1);
  });

  it('whose shown pin goes has another one in the card, one on the sheet in view if it can, and the sheet stays', async () => {
    const pins: PlanItem[] = [
      { key: 'b', thing: 'x', name: 'X', ...on(2000, 'first') },
      { key: 'a', thing: 'x', name: 'X', ...on(1000) },
      { key: 'c', thing: 'x', name: 'X', ...on(9000) },
      { key: 'd', name: 'D', ...on(5000) },
    ];
    const given = render({ items: pins, sheet: 'ground', at: 'a' });
    const sheet = () => document.querySelector<HTMLElement>('.t-plan-sheet')!.style.transform;
    await expect
      .element(page.getByRole('group', { name: 'X' }).getByText('The ground floor · pin 2 of 3'))
      .toBeVisible();
    const before = sheet();
    given.items = pins.filter((i) => i.key !== 'a');
    flushSync();
    await expect
      .element(page.getByRole('group', { name: 'X' }).getByText('The ground floor · pin 2 of 2'))
      .toBeVisible();
    expect([given.at, given.sheet, sheet()]).toEqual(['c', 'ground', before]);
    // the last one here: the card says where the other is, and nobody is taken there
    given.items = [pins[0]!, pins[3]!];
    flushSync();
    await expect.element(page.getByRole('group', { name: 'X' }).getByText('The first floor')).toBeVisible();
    expect([given.at, given.sheet, sheet()]).toEqual(['b', 'ground', before]);
    // and without another one it is said that it isn’t here
    given.items = [pins[3]!];
    flushSync();
    expect(given.at).toBe('b');
    expect(all('.t-plan-warn')).toEqual(['The entry you were looking for is not among these.']);
  });

  it('on a phone the page isn’t scrolled to a card that only changed', async () => {
    await page.viewport(360, 500);
    const given = render({ at: 'c1:a' });
    await expect.poll(() => scrollY).toBeGreaterThan(0);
    window.scrollTo(0, 0);
    given.items = items.filter((i) => i.key !== 'c1:a');
    flushSync();
    await expect.poll(() => given.at).toBe('c1:b');
    await new Promise((r) => setTimeout(r, 100));
    expect(scrollY).toBe(0);
    given.at = 'c2';
    await expect.poll(() => scrollY).toBeGreaterThan(0);
  });

  it('is printed with a number for each pin, which says which one it is', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render();
    await userEvent.click(button('Print'));
    await expect.poll(() => print.mock.calls.length).toBe(1);
    expect(all('.t-paper .head p')[0]).toContain('6 entries, 3 further pins');
    expect(all('.t-paper ol li').slice(0, 2)).toEqual([
      'Camera 1, pin 1 of 3, Camera, Overdue',
      'Camera 1, pin 2 of 3, Camera, Overdue',
    ]);
    window.dispatchEvent(new Event('afterprint'));
  });

  it('says of a sheet with too many pins that not all are drawn, and not that there are as many entries', async () => {
    render({
      items: Array.from({ length: 1200 }, (_, i) => ({
        key: String(i),
        thing: `t${String(i % 300)}`,
        name: `T ${String(i)}`,
        ...on((i % 100) * 100),
      })),
    });
    expect(line()).toBe('300 entries, 900 further pins');
    expect(all('.t-plan-warn')).toEqual([
      'This sheet has more than 1,000 pins, and not all of them are drawn. Choose fewer with the switches above.',
    ]);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await userEvent.click(button('Print'));
    await expect.poll(() => print.mock.calls.length).toBe(1);
    expect(text(document.querySelector('.t-paper .whole + p')!)).toContain('more than 1,000 pins');
    window.dispatchEvent(new Event('afterprint'));
  });

  for (const theme of ['light', 'dark'] as const)
    it(`fits a phone and has no axe violation, in German, ${theme}`, async () => {
      await page.viewport(360, 740);
      render({ at: 'c1:b' }, { locale: 'de', theme });
      await expect.element(page.getByText('6 Einträge, 3 weitere Markierungen')).toBeVisible();
      await expect.element(page.getByText('Camera · The ground floor · Markierung 2 von 3')).toBeVisible();
      await userEvent.click(button('Liste'));
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      await expectAccessible();
    });
});

describe('what stands in a thing', () => {
  const groups = (list: PlanItem[]) => arrange(sheets, list);
  it('is in each of its pins, or in the one that is named', () => {
    const rows = groups([
      ...items.filter((i) => i.thing === 'r'),
      { key: 'one', name: '', inside: 'r:b' },
      { key: 'both', name: '', inside: 'r' },
    ]);
    const held = holding(rows);
    expect(held.get('r:a')?.map((r) => r.item.key)).toEqual(['both']);
    expect(held.get('r:b')?.map((r) => r.item.key)).toEqual(['one', 'both']);
  });

  it('goes up through things without a pin, and ends in a circle', () => {
    const rows = groups([
      ...items.filter((i) => i.thing === 'r'),
      { key: 'box:1', thing: 'box', name: '', gone: true },
      { key: 'box:2', thing: 'box', name: '', inside: 'r' },
      { key: 'deep', name: '', inside: 'box' },
      { key: 'x:1', thing: 'x', name: '', inside: 'y' },
      { key: 'y', name: '', inside: 'x' },
    ]);
    const of = (key: string) => rows.find((r) => r.item.key === key);
    expect(of('deep')).toMatchObject({ group: 'inside', spot: { sheet: 'ground' } });
    expect(of('deep')?.holders?.length).toBe(2);
    expect(of('y')?.group).toBe('unplaced');
  });

  it('counts a thing whose entries have no place once, with the switch too', () => {
    const rows = groups([
      { key: 'a', thing: 't', name: '', gone: true },
      { key: 'b', thing: 't', name: '', gone: true },
      { key: 'c', thing: 'u', name: '' },
      { key: 'd', thing: 'u', name: '', placed: true },
    ]);
    expect(things(rows)).toBe(2);
    expect(rows.filter((r) => fits(r, { unplaced: true })).map((r) => r.item.key)).toEqual(['a', 'b']);
  });
});
