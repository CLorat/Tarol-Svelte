import type { ChangeRequest, Result, TarolClient } from '@clorat/tarol-client';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { de, en } from '@clorat/tarol-design';
import {
  placingDe,
  placingEn,
  plansDe,
  plansEn,
  type PlanItem,
  type PlanPlace,
  type PlanSheet,
  type SavePlace,
} from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';
import PlanSaves from './fixtures/PlanSaves.svelte';

const picture = (w: number, h: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}"><rect width="100%" height="100%" fill="white"/></svg>`)}`;
const sheets: PlanSheet[] = [
  {
    id: 'ground',
    name: 'Ground floor',
    src: picture(4000, 2000),
    small: picture(1600, 800),
    width: 4000,
    height: 2000,
  },
  { id: 'first', name: 'First floor', src: picture(4000, 3000), width: 4000, height: 3000 },
];
const on = (sheet: string, x: number, y: number) => ({ place: { sheet, x, y } });
const first: PlanItem[] = [
  { key: 'c1', name: 'Camera 1', kind: 'camera', ...on('ground', 1000, 1000) },
  { key: 'c2', name: 'Camera 2', kind: 'camera', ...on('first', 7777, 3333) },
  { key: 'd1', name: 'Door 1', kind: 'door' },
  { key: 'd2', name: 'Door 2', kind: 'door', above: { name: 'the site' } },
  { key: 'd3', name: 'Door 3', kind: 'door', placed: true },
  { key: 'd4', name: 'Door 4', kind: 'door' },
  { key: 'd5', name: 'Door 5', kind: 'door' },
  { key: 'd6', name: 'Door 6', kind: 'door', ...on('attic', 1, 1) },
];
const ok: Result<unknown> = {
  ok: true,
  value: undefined,
  status: 204,
  replayed: false,
  stale: false,
  notModified: false,
};
const no = (code: string): Result<unknown> => ({ ok: false, status: 409, violation: { kind: 'error', code } });

/** The application: it saves, and gives the entries anew. */
class Server {
  items = $state.raw<readonly PlanItem[]>(first);
  answer: () => Promise<Result<unknown> | undefined> = () => Promise.resolve(ok);
  readonly calls: [string, PlanPlace | undefined][] = [];
  save: SavePlace = async (item, place) => {
    this.calls.push([item.key, place]);
    const r = await this.answer();
    if (r?.ok) this.items = this.items.map((i) => (i.key === item.key ? { key: i.key, name: i.name, place } : i));
    return r;
  };
}

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  vi.restoreAllMocks();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  document.documentElement.style.fontSize = '';
});
interface More {
  locale?: string;
  theme?: 'light' | 'dark';
  mayPlace?: (i: PlanItem) => boolean;
  takeOff?: boolean;
  zoom?: number;
  sheet?: string;
  onclose?: (unsaved?: Promise<string | undefined>) => void;
  target?: HTMLElement;
}
let placing: { sheets: readonly PlanSheet[]; item: string };
/** PlanPlacing alone, as on the page of one thing. */
function render(item: string, more: More = {}) {
  const server = new Server();
  const { locale, theme, target, ...props } = more;
  const given = $state({
    sheets,
    item,
    kinds: [{ key: 'door', name: 'Doors', symbol: 'D' }],
    onplace: server.save,
    onclose: () => undefined,
    ...props,
    get items() {
      return server.items;
    },
  });
  placing = given;
  app = mount(Plan, {
    target: target ?? document.body,
    // the application's own messages count first
    props: { locale: locale ?? 'en', theme: theme ?? 'light', words: locale === 'de' ? de : en, placing: given },
  });
  flushSync();
  return server;
}
/** A PlanView in which somebody may place. */
function renderView(more: { mayPlace?: (i: PlanItem) => boolean; onplace?: SavePlace; at?: string } = {}) {
  const server = new Server();
  const given = $state({
    label: 'Building 2',
    sheets,
    onplace: server.save,
    ...more,
    get items() {
      return server.items;
    },
  });
  app = mount(Plan, { target: document.body, props: { given } });
  flushSync();
  return { server, given };
}
const one = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const left = () => page.getByRole('spinbutton', { name: 'From the left, %' });
const top = () => page.getByRole('spinbutton', { name: 'From the top, %' });
const surface = () => one('[role=application]');
const alerted = () => page.getByRole('alert').query()?.textContent.trim();
const settled = async () => {
  for (let i = 0; i < 4; i++) await tick();
  flushSync();
};
/** The spot of the sheet under the cross. */
const under = () => {
  const [s, v] = [one('.t-placing-sheet').getBoundingClientRect(), one('.t-placing-cross').getBoundingClientRect()];
  return [(10_000 * (v.x + v.width / 2 - s.x)) / s.width, (10_000 * (v.y + v.height / 2 - s.y)) / s.width] as const;
};
/** Where a spot of the sheet is in the surface. */
const at = (x: number, y: number) => {
  const [s, v] = [one('.t-placing-sheet').getBoundingClientRect(), surface().getBoundingClientRect()];
  return { position: { x: s.x - v.x + (x * s.width) / 10_000, y: s.y - v.y + (y * s.width) / 10_000 } };
};
function drag(dx: number, dy: number) {
  surface().setPointerCapture = () => undefined;
  const b = surface().getBoundingClientRect();
  const send = (type: string, x: number, y: number, Event: typeof PointerEvent = PointerEvent) => {
    const init = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, detail: 1 };
    const buttons = type === 'pointerup' || type === 'click' ? 0 : 1;
    surface().dispatchEvent(new Event(type, { ...init, buttons, clientX: b.x + x, clientY: b.y + y }));
    flushSync();
  };
  send('pointerdown', 200, 150);
  send('pointermove', 200 + dx, 150 + dy);
  send('pointerup', 200 + dx, 150 + dy);
  send('click', 200 + dx, 150 + dy);
}

describe('placing from the plan', () => {
  it('is offered only to who may, and for what they may', async () => {
    const { given } = renderView({ mayPlace: (i) => i.key !== 'd1', at: 'd1' });
    await expect.element(button('Close')).toBeVisible();
    expect(button('Place').query()).toBeNull();
    given.at = 'c1';
    await expect.element(button('Move')).toBeVisible();
    given.at = 'd4';
    await expect.element(button('Place')).toBeVisible();
    await unmount(app!);
    app = mount(Plan, { target: document.body, props: { given: { label: 'A', sheets, items: first, at: 'c1' } } });
    flushSync();
    await expect.element(button('Close')).toBeVisible();
    expect(button('Move').query()).toBeNull();
  });

  it('moves nothing before somebody has pressed Place or Move', async () => {
    const { server } = renderView();
    await userEvent.click(one('.t-plan-view'), { position: { x: 200, y: 100 } });
    await settled();
    expect(server.calls).toEqual([]);
  });

  it('puts an entry from the list on the sheet with one click, and is back at it afterwards', async () => {
    const { server } = renderView();
    one('details:last-of-type summary').click();
    for (const s of document.querySelectorAll('summary')) if (!s.parentElement!.hasAttribute('open')) s.click();
    await userEvent.click(button('Place Door 4'));
    await expect.element(page.getByRole('application', { name: 'Spot for Door 4' })).toHaveFocus();
    // the plan is not in the way, and not gone either
    expect(one('.t-plan-side').offsetParent).toBeNull();
    await userEvent.click(surface(), at(3000, 2000));
    await expect.element(page.getByText(/^Door 4 is placed/)).toBeVisible();
    const [[key, place]] = server.calls as [[string, PlanPlace]];
    expect([key, place.sheet, server.calls.length]).toEqual(['d4', 'ground', 1]);
    expect(Math.abs(place.x - 3000)).toBeLessThan(40);
    expect(Math.abs(place.y - 2000)).toBeLessThan(40);
    expect([place.x, place.y].every(Number.isInteger)).toBe(true);
    await userEvent.click(button('Done'));
    await expect.element(page.getByRole('group', { name: 'Door 4' })).toBeVisible();
    await expect.element(button('Move')).toHaveFocus();
    expect(one('[data-pin=d4]').offsetParent).not.toBeNull();
  });
});

describe('the focus', () => {
  it.each([
    ['select', ''],
    ['input', ''],
    ['input', 'radio'],
    ['button', 'tab'],
  ])('stays at the choice of a plan above it (%s %s), each time it shows another one', async (tag, type) => {
    const choice = document.createElement(tag);
    if (type) choice.setAttribute(type === 'radio' ? 'type' : 'role', type);
    document.body.append(choice);
    choice.focus();
    for (const item of ['c1', 'd1']) {
      // an application makes it anew for each plan
      if (app) await unmount(app);
      render(item);
      await settled();
      expect(document.activeElement).toBe(choice);
    }
    // and for another entry of the same plan
    placing.item = 'd4';
    await settled();
    expect(document.activeElement).toBe(choice);
    // its own inputs are no such choice
    left().element().focus();
    placing.item = 'd5';
    await settled();
    expect(document.activeElement).toBe(surface());
  });

  it('goes to the sheet when it opens, whatever opened it, and on to the next one', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    render('d1');
    await settled();
    expect(document.activeElement).toBe(surface());
    await userEvent.keyboard('{Enter}');
    await userEvent.click(button('Next: Door 4'));
    await settled();
    expect(document.activeElement).toBe(surface());
  });
});

describe('the cross', () => {
  it('stays in the middle while the sheet moves under it, into every corner of the whole sheet', async () => {
    const server = render('d1');
    const middle = () => {
      const [c, v] = [one('.t-placing-cross').getBoundingClientRect(), surface().getBoundingClientRect()];
      return [c.x + c.width / 2 - v.x - v.width / 2, c.y + c.height / 2 - v.y - v.height / 2].map(Math.round);
    };
    expect(under().map(Math.round)).toEqual([5000, 2500]);
    drag(100, 50);
    const unit = one('.t-placing-sheet').getBoundingClientRect().width / 10_000;
    expect(under()[0]).toBeCloseTo(5000 - 100 / unit, -1);
    expect(under()[1]).toBeCloseTo(2500 - 50 / unit, -1);
    drag(3000, 3000);
    expect(under().map(Math.round)).toEqual([0, 0]);
    drag(-3000, -3000);
    expect(under().map(Math.round)).toEqual([10_000, 5000]);
    expect(middle()).toEqual([0, 0]);
    // a sheet that was dragged was not clicked
    expect(server.calls).toEqual([]);
    await userEvent.click(button('Zoom in'));
    expect(under().map(Math.round)).toEqual([10_000, 5000]);
    await userEvent.click(button('Put it here'));
    await expect.poll(() => server.calls).toEqual([['d1', { sheet: 'ground', x: 10_000, y: 5000 }]]);
  });

  it('goes with the keys alone, and who still holds Enter puts nothing', async () => {
    const server = render('d1');
    await expect.element(page.getByRole('application')).toHaveFocus();
    const press = (key: string, more: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
      (document.activeElement ?? document.body).dispatchEvent(e);
      flushSync();
      return e.defaultPrevented;
    };
    const unit = one('.t-placing-sheet').getBoundingClientRect().width / 10_000;
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}{Shift>}{ArrowLeft}{/Shift}');
    expect(under()[0]).toBeCloseTo(5000 + 19 / unit, -1);
    expect(under()[1]).toBeCloseTo(2500 + 10 / unit, -1);
    await userEvent.keyboard('+');
    expect(one('.t-placing-sheet').getBoundingClientRect().width / 10_000).toBeCloseTo(unit * 1.5, 3);
    await userEvent.keyboard('0');
    expect(one('.t-placing-sheet').getBoundingClientRect().width / 10_000).toBeCloseTo(unit, 3);
    expect(press('Enter', { repeat: true })).toBe(true);
    await settled();
    expect(server.calls).toEqual([]);
    await userEvent.keyboard('{Enter}');
    await expect.element(button('Next: Door 4')).toHaveFocus();
    expect(press('Enter', { repeat: true })).toBe(true);
    expect(server.calls.length).toBe(1);
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('application', { name: 'Spot for Door 4' })).toHaveFocus();
  });

  it('says the nearest first, then the measure, once it rests', async () => {
    render('d1');
    const said = () => one('.t-placing-hidden').textContent;
    await expect.poll(said).toBe('50 % from the left, 50 % from the top');
    await userEvent.fill(left(), '10.5');
    await userEvent.fill(top(), '20');
    expect(said()).toBe('50 % from the left, 50 % from the top');
    await expect.poll(said).toBe('Near Camera 1, 10.5 % from the left, 20 % from the top');
  });

  it('begins where the entry stands', async () => {
    render('c2');
    await expect.element(button('First floor')).toHaveAttribute('aria-pressed', 'true');
    expect(under().map(Math.round)).toEqual([7777, 3333]);
    await expect.element(page.getByText('Move Camera 2', { exact: true })).toBeVisible();
    // one sheet is higher than the other: 3333 of 7500
    await expect.element(left()).toHaveValue(77.8);
    await expect.element(top()).toHaveValue(44.4);
  });
});

describe('the bar', () => {
  it('takes a measure as it is typed, and Enter there puts the entry and sends no form around it', async () => {
    const form = document.createElement('form');
    const sent = vi.fn((e: Event) => {
      e.preventDefault();
    });
    form.addEventListener('submit', sent);
    // with a button that sends it, Enter in a field does so
    form.append(Object.assign(document.createElement('button'), { textContent: 'Save' }));
    document.body.append(form);
    const server = render('d1', { target: form });
    await userEvent.fill(left(), '');
    await userEvent.type(left(), '23.45');
    await expect.element(left()).toHaveValue(23.45);
    expect(Math.round(under()[0])).toBe(2345);
    // beside the sheet isn't a spot
    await userEvent.fill(top(), '120');
    expect(Math.round(under()[1])).toBe(2500);
    await userEvent.fill(top(), '100');
    // the field is still there while it is being saved
    server.answer = () => new Promise((done) => setTimeout(done, 50, ok));
    await userEvent.keyboard('{Enter}');
    await expect.element(button('Undo')).toBeVisible();
    expect(server.calls).toEqual([['d1', { sheet: 'ground', x: 2345, y: 5000 }]]);
    expect(sent).not.toHaveBeenCalled();
  });

  it('takes the very same spot as another entry, on its sheet', async () => {
    const server = render('d1');
    await userEvent.click(page.getByRole('combobox', { name: 'Same spot as' }));
    await userEvent.click(page.getByRole('option', { name: 'Camera 2, First floor' }));
    await expect.element(button('First floor')).toHaveAttribute('aria-pressed', 'true');
    await expect.element(page.getByRole('combobox')).toHaveValue('Camera 2, First floor');
    await userEvent.click(button('Put it here'));
    await expect.poll(() => server.calls).toEqual([['d1', { sheet: 'first', x: 7777, y: 3333 }]]);
  });

  it('forgets whose spot it was when the cross goes on', async () => {
    render('d1');
    await userEvent.click(page.getByRole('combobox', { name: 'Same spot as' }));
    await userEvent.click(page.getByRole('option', { name: 'Camera 1, Ground floor' }));
    surface().focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(page.getByRole('combobox')).toHaveValue('');
  });
});

describe('after saving', () => {
  it('can be undone: what had no place has none again, what was moved is back', async () => {
    const server = render('d1');
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText('Door 1 is placed. 3 are not placed yet.')).toBeVisible();
    await userEvent.click(button('Undo'));
    await expect.element(page.getByText('Door 1 is taken off. 4 are not placed yet.')).toBeVisible();
    expect(server.calls.at(-1)).toEqual(['d1', undefined]);
    expect(button('Undo').query()).toBeNull();
    await unmount(app!);

    const again = render('c1');
    await userEvent.fill(left(), '50');
    await userEvent.click(button('Put it here'));
    await userEvent.click(button('Undo'));
    await expect.element(page.getByText(/^Camera 1 is back where it was/)).toBeVisible();
    expect(again.calls.at(-1)).toEqual(['c1', { sheet: 'ground', x: 1000, y: 1000 }]);
  });

  it('shows it where it is although the application has not read it yet', async () => {
    const server = render('d1');
    server.save = () => Promise.resolve(ok);
    const own = () => document.querySelector<HTMLElement>('.t-placing-own')?.style.left;
    expect(own()).toBeUndefined();
    await unmount(app!);
    // an application that only saves: its entries stay as they were
    const calls: unknown[] = [];
    const onplace: SavePlace = (_, place) => {
      calls.push(place);
      return Promise.resolve(ok);
    };
    app = mount(Plan, {
      target: document.body,
      props: { placing: { sheets, items: first, item: 'd1', onplace, onclose: () => undefined } },
    });
    flushSync();
    await userEvent.fill(left(), '30');
    await userEvent.click(button('Put it here'));
    await expect.poll(own).toBe('30%');
    await userEvent.click(button('Next: Door 4'));
    await userEvent.click(button('Put it here'));
    // the first of the two isn't next again
    await expect.element(button('Next: Door 5')).toBeVisible();
    expect(calls.length).toBe(2);
  });

  it('goes on with what has no place yet and may be placed, in the order of the list, and then from its beginning', async () => {
    render('d4', { mayPlace: (i) => i.key !== 'd5' });
    for (const next of ['Door 6', 'Door 1']) {
      await userEvent.click(button('Put it here'));
      await userEvent.click(button(`Next: ${next}`));
      await expect.element(page.getByRole('application', { name: `Spot for ${next}` })).toHaveFocus();
    }
    await userEvent.click(button('Put it here'));
    await expect.element(button('Done')).toHaveFocus();
    expect(button(/^Next/).query()).toBeNull();
  });

  it('takes off, which can be undone too', async () => {
    const server = render('c1');
    await userEvent.click(button('Take off'));
    await expect.element(page.getByText(/^Camera 1 is taken off/)).toBeVisible();
    expect(server.calls).toEqual([['c1', undefined]]);
    await userEvent.click(button('Undo'));
    await expect.poll(() => server.calls.at(-1)).toEqual(['c1', { sheet: 'ground', x: 1000, y: 1000 }]);
  });

  it('offers neither where nothing can be taken off', async () => {
    render('c1', { takeOff: false });
    expect(button('Take off').query()).toBeNull();
    await unmount(app!);
    render('d1', { takeOff: false });
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/^Door 1 is placed/)).toBeVisible();
    expect(button('Undo').query()).toBeNull();
  });

  it('says before that an entry leaves another plan, and offers no way back there', async () => {
    render('d2');
    await expect.element(page.getByText('It then no longer stands on the plan of the site.')).toBeVisible();
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/^Door 2 is placed/)).toBeVisible();
    expect(button('Undo').query()).toBeNull();
    await unmount(app!);
    render('d3');
    await expect.element(page.getByText('It then no longer stands on the plan it is on now.')).toBeVisible();
  });
});

describe('what goes wrong', () => {
  it('keeps the spot and says why: a refusal, no connection, a promise that fails', async () => {
    const server = render('d1');
    await userEvent.fill(left(), '12.3');
    await userEvent.fill(top(), '40');
    const alert = page.getByRole('alert');
    const kept = ' The spot is kept, so you can try again.';
    for (const [answer, says] of [
      // the same again would be refused again
      [() => Promise.resolve(no('Place.SheetGone')), 'This sheet is no longer in the plan.'],
      [() => Promise.resolve({ ...no('Network'), status: 0 } as Result<unknown>), `${String(en['Network'])}${kept}`],
      [() => Promise.resolve({ ...no('Camera.Sold'), status: 503 } as Result<unknown>), `That did not work.${kept}`],
      [() => Promise.resolve(no('Camera.Sold')), 'That did not work.'],
      [() => Promise.reject(new Error('x')), `That did not work.${kept}`],
      [() => Promise.resolve(undefined), `That did not work.${kept}`],
      [
        () => Promise.resolve(no('Stream.VersionConflict')),
        'Somebody else has changed this entry in the meantime. The spot is kept: see where it stands now, and try again.',
      ],
      [
        () =>
          Promise.resolve({
            ok: false,
            status: 400,
            violation: { kind: 'invalid', errors: { place: ['Place.OffSheet'] }, details: {} },
          } as Result<unknown>),
        'This spot is beside the picture.',
      ],
    ] as const) {
      server.answer = answer;
      await userEvent.click(button('Put it here'));
      await expect.poll(alerted).toBe(`Not saved. ${says}`);
      expect(under().map(Math.round)).toEqual([1230, 2000]);
      await expect.element(button('Put it here')).toHaveFocus();
    }
    await expectAccessible();
    server.answer = () => Promise.resolve(ok);
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/^Door 1 is placed/)).toBeVisible();
    expect(alert.query()).toBeNull();
    expect(server.calls.at(-1)).toEqual(['d1', { sheet: 'ground', x: 1230, y: 2000 }]);
  });

  it('brings the cross to the spot that was tapped, also when the sheet was moved meanwhile', async () => {
    const onclose = vi.fn();
    const server = render('d1', { onclose });
    let answer: (r: Result<unknown>) => void = () => undefined;
    server.answer = () => new Promise((done) => (answer = done));
    await userEvent.click(surface(), at(2000, 1000));
    await expect.element(button('Put it here')).toHaveAttribute('aria-busy', 'true');
    drag(-150, 30);
    // a second tap while the first is on its way
    await userEvent.click(surface(), at(4000, 1000));
    expect(server.calls.length).toBe(1);
    answer(no('Camera.Sold'));
    await expect.poll(alerted).toBe('Not saved. That did not work.');
    const [x, y] = [server.calls[0]![1]!.x, server.calls[0]![1]!.y];
    expect(under().map(Math.round)).toEqual([x, y]);
    await userEvent.keyboard('{Escape}');
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('keeps what can be undone when the undo is refused', async () => {
    const server = render('c1');
    await userEvent.click(button('Take off'));
    await expect.element(button('Undo')).toBeVisible();
    server.answer = () => Promise.resolve(no('Place.SheetGone'));
    await userEvent.click(button('Undo'));
    await expect.poll(alerted).toBe('Not saved. This sheet is no longer in the plan.');
    await expect.element(button('Undo')).toBeVisible();
  });

  it('undoes only what still holds: not what somebody else has done since', async () => {
    const give = (server: Server, more: Partial<PlanItem>) =>
      (server.items = server.items.map((i) => (i.key === 'c1' ? { key: i.key, name: i.name, ...more } : i)));
    const server = render('c1');
    const moved = 'Somebody else has changed Camera 1 in the meantime.';
    await userEvent.click(button('Put it here'));
    await expect.element(button('Undo')).toBeVisible();
    // it comes with the undo: the application reads the entry again, and answers then
    server.answer = () => {
      give(server, on('ground', 9000, 500));
      return Promise.resolve(no('Stream.VersionConflict'));
    };
    await userEvent.click(button('Undo'));
    await expect.poll(alerted).toBe(`Not saved. ${moved}`);
    expect(button('Undo').query()).toBeNull();
    expect(page.getByText(/is placed/).query()).toBeNull();
    await expect.element(button('Next: Door 1')).toHaveFocus();
    expect(server.calls.length).toBe(2);
    await expectAccessible();
    // or it is seen before
    server.answer = () => Promise.resolve(ok);
    for (const [press, more] of [
      ['Put it here', on('first', 1, 1)],
      ['Take off', on('ground', 1, 1)],
      ['Put it here', { above: { name: 'the site' } }],
    ] as const) {
      await userEvent.click(button(/^(Move|Place)$/));
      await userEvent.click(button(press));
      await expect.element(button('Undo')).toBeVisible();
      give(server, more);
      await expect.element(page.getByText(/^Somebody else has changed Camera 1/)).toBeVisible();
      expect(button('Undo').query()).toBeNull();
      expect(alerted()).toBeUndefined();
    }
  });

  it('can undo when only something else of the entry was changed', async () => {
    const server = render('c1');
    await userEvent.click(button('Put it here'));
    server.answer = () => Promise.resolve(no('Stream.VersionConflict'));
    await userEvent.click(button('Undo'));
    await expect.poll(alerted).toBe('Not saved. Somebody else has changed Camera 1 in the meantime.');
    server.answer = () => Promise.resolve(ok);
    await userEvent.click(button('Undo'));
    await expect.element(page.getByText(/^Camera 1 is back/)).toBeVisible();
  });

  it('says that there is no such entry, and keeps one that goes', async () => {
    const onclose = vi.fn();
    const server = render('d1', { onclose });
    server.items = first.filter((i) => i.key !== 'd1');
    await expect.element(page.getByText('Place Door 1')).toBeVisible();
    placing.item = 'nobody';
    await expect.element(page.getByText('The entry you were looking for is not among these.')).toBeVisible();
    await userEvent.click(button('Close'));
    expect(onclose).toHaveBeenCalledOnce();
  });
});

describe('found by who tried it', () => {
  const own = () => document.querySelector<HTMLElement>('.t-placing-own');
  const where = () => own() && [own()!.style.left, own()!.style.top];
  const later = () => {
    let answer: (r?: Result<unknown>) => void = () => undefined;
    const r = new Promise<Result<unknown> | undefined>((done) => (answer = done));
    return { r: () => r, answer };
  };

  it('shows the spot that is being saved at once, says so when it takes long, and lets people leave', async () => {
    const onclose = vi.fn<(unsaved?: Promise<string | undefined>) => void>();
    const server = render('d1', { onclose });
    const { r, answer } = later();
    server.answer = r;
    await userEvent.click(surface(), at(2000, 1000));
    await expect.poll(() => server.calls.length).toBe(1);
    const { x, y } = server.calls[0]![1]!;
    expect(where()).toEqual([`${String(x / 100)}%`, `${String((100 * y) / 5000)}%`]);
    expect(document.querySelector('.t-placing-cross')).toBeNull();
    // the sheet didn't move, and the measures are those of the spot
    expect(one('.t-placing-sheet').getBoundingClientRect().x).toBeCloseTo(
      surface().getBoundingClientRect().x + (surface().offsetWidth - one('.t-placing-sheet').offsetWidth) / 2,
      0,
    );
    await expect.element(left()).toHaveValue(Math.round(x / 10) / 10);
    await expect.poll(() => one('.t-placing-name').textContent).toBe('Being saved …');
    expect(one('.t-placing-hidden').textContent).toBe('Being saved …');
    await userEvent.click(button('Don’t wait'));
    expect(onclose).toHaveBeenCalledOnce();
    answer(no('Place.SheetGone'));
    await expect(onclose.mock.lastCall?.[0]).resolves.toBe('Door 1: not saved. This sheet is no longer in the plan.');
  });

  it('Escape leaves too while it is being saved, and there is nothing to say if that works', async () => {
    const onclose = vi.fn<(unsaved?: Promise<string | undefined>) => void>();
    const server = render('d1', { onclose });
    const { r, answer } = later();
    server.answer = r;
    await userEvent.click(button('Put it here'));
    await userEvent.keyboard('{Escape}');
    answer(ok);
    await expect(onclose.mock.lastCall?.[0]).resolves.toBeUndefined();
  });

  it('the plan says it to who didn’t wait', async () => {
    const { r, answer } = later();
    renderView({ at: 'd4', onplace: r });
    await userEvent.click(button('Place'));
    await userEvent.click(button('Put it here'));
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByRole('group', { name: 'Door 4' })).toBeVisible();
    expect(alerted()).toBeUndefined();
    answer(no('Place.NotHere'));
    await expect.poll(alerted).toBe('Door 4: not saved. It no longer belongs on this plan.');
  });

  it('works at the second try after somebody else’s change, with an action that reads again', async () => {
    let camera = {
      id: 'c1',
      name: 'Camera 1',
      version: 1,
      place: { sheet: 'ground', x: 1000, y: 1000 } as PlanPlace | null,
    };
    const sent: [string, number | undefined][] = [];
    const listeners = new Set<() => void>();
    const client = {
      read: () => Promise.resolve({ ...ok, value: [camera] }),
      change: (r: ChangeRequest, o?: { expectedVersion?: number }) => {
        sent.push([r.method, o?.expectedVersion]);
        if (o?.expectedVersion !== camera.version) return Promise.resolve(no('Stream.VersionConflict'));
        const { place = null } = (r.body ?? {}) as { place?: PlanPlace };
        camera = { ...camera, version: camera.version + 1, place };
        for (const l of listeners) l();
        return Promise.resolve(ok);
      },
      url: (p: string) => p,
      invalidate: () => undefined,
      run: () => Promise.reject(new Error('no operation')),
      onChange: (l: () => void) => (listeners.add(l), () => listeners.delete(l)),
      position: null,
    } as unknown as TarolClient;
    app = mount(PlanSaves, { target: document.body, props: { client, sheets } });
    await userEvent.click(button('Move'));
    await userEvent.fill(left(), '30');
    camera = { ...camera, version: 2, place: { sheet: 'ground', x: 9000, y: 500 } };
    await userEvent.click(button('Put it here'));
    await expect.poll(alerted).toMatch(/^Not saved. Somebody else has changed this entry/);
    // one sees where the other one has put it
    await expect.poll(where).toEqual(['90%', '10%']);
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/^Camera 1 is placed/)).toBeVisible();
    await userEvent.click(button('Undo'));
    await expect.element(page.getByText(/^Camera 1 is back/)).toBeVisible();
    await userEvent.click(button('Move'));
    await userEvent.click(button('Take off'));
    await expect.element(page.getByText(/^Camera 1 is taken off/)).toBeVisible();
    expect(sent).toEqual([
      ['PUT', 1],
      ['PUT', 2],
      ['PUT', 3],
      ['DELETE', 4],
    ]);
  });

  it('puts nothing while a field has no measure, whichever way, and says so', async () => {
    const server = render('d1');
    const field = () => page.getByRole('spinbutton', { name: 'From the left, %' });
    await userEvent.fill(field(), '');
    await userEvent.type(field(), '150');
    await expect.element(field()).toHaveAccessibleDescription('A number from 0 to 100.');
    await userEvent.keyboard('{Enter}');
    await userEvent.click(button('Put it here'));
    await expect.element(field()).toHaveFocus();
    await expect.element(field()).toHaveValue(150);
    surface().focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.fill(field(), '-1');
    await userEvent.keyboard('{Enter}');
    // empty is no measure either, but nobody is told while they type
    await userEvent.fill(field(), '');
    await expect.element(field()).not.toHaveAccessibleDescription();
    await userEvent.keyboard('{Enter}');
    await expect.element(field()).toHaveAccessibleDescription('A number from 0 to 100.');
    await userEvent.fill(top(), '40');
    await userEvent.click(button('Put it here'));
    await settled();
    expect(server.calls).toEqual([]);
    await expectAccessible();
    // the cross goes on, and with it the field
    surface().focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(field()).not.toHaveAccessibleDescription();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => server.calls.length).toBe(1);
  });

  it('a tap counts although a field has no measure', async () => {
    const server = render('d1');
    await userEvent.fill(left(), '150');
    await userEvent.click(surface(), at(2000, 1000));
    await expect.poll(() => server.calls.length).toBe(1);
  });

  it('a tap below the sheet or beside it puts nothing', async () => {
    const server = render('d1');
    await userEvent.click(surface(), at(5000, 5150));
    await userEvent.click(surface(), at(10_100, 1000));
    drag(200, 100);
    await userEvent.click(surface(), at(5000, -150));
    await userEvent.click(surface(), at(-150, 1000));
    await settled();
    expect(server.calls).toEqual([]);
  });

  it('forgets what it saved once the application has given the entry anew', async () => {
    const server = render('c1');
    await userEvent.fill(left(), '50');
    await userEvent.click(button('Put it here'));
    await expect.poll(where).toEqual(['50%', '20%']);
    // somebody else moves it back
    server.items = first;
    await expect.poll(where).toEqual(['10%', '20%']);
    await unmount(app!);
    const other = render('d1');
    await userEvent.click(button('Put it here'));
    await userEvent.click(button('Next: Door 4'));
    other.items = first;
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText('Door 4 is placed. 3 are not placed yet.')).toBeVisible();
  });

  it('keeps to the entry that was saved when the application goes on to another one meanwhile', async () => {
    const server = render('c1');
    const { r, answer } = later();
    server.answer = r;
    await userEvent.fill(left(), '50');
    await userEvent.click(button('Put it here'));
    placing.item = 'd4';
    await expect.element(page.getByRole('application', { name: 'Spot for Door 4' })).toBeVisible();
    answer(ok);
    await settled();
    expect(button('Undo').query()).toBeNull();
    await expect.element(button('Put it here')).toBeVisible();
    // and what was refused is said of the right one
    const second = later();
    server.answer = second.r;
    await userEvent.click(button('Put it here'));
    placing.item = 'd5';
    await settled();
    second.answer(no('Place.NotHere'));
    await expect.poll(alerted).toBe('Door 4: not saved. It no longer belongs on this plan.');
    expect(server.calls.map(([key]) => key)).toEqual(['c1', 'd4']);
  });

  it('doesn’t take a spot over to another sheet when the one it is on is taken out', async () => {
    const server = render('d1');
    await userEvent.click(button('First floor'));
    await userEvent.fill(left(), '20');
    placing.sheets = sheets.slice(0, 1);
    await expect.poll(alerted).toBe('The sheet you were on is no longer in the plan. Choose the spot anew.');
    await expect.element(button('Put it here')).toHaveAttribute('aria-disabled', 'true');
    (button('Put it here').element() as HTMLElement).click();
    surface().focus();
    await userEvent.keyboard('{Enter}');
    await settled();
    expect(server.calls).toEqual([]);
    await userEvent.keyboard('{ArrowRight}');
    expect(alerted()).toBeUndefined();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => server.calls.length).toBe(1);
  });

  it('shows whose pin is near, and has the name of each on it', async () => {
    render('d1');
    expect(document.querySelector('.t-placing-name')).toBeNull();
    await userEvent.fill(left(), '10.5');
    await userEvent.fill(top(), '20');
    await expect.poll(() => document.querySelector('.t-placing-name')?.textContent).toBe('Near Camera 1');
    expect(one('.t-placing-pin').title).toBe('Camera 1');
  });

  it('begins as close as one was, and the whole sheet is one press away', async () => {
    const { given } = renderView({ at: 'c1' });
    await expect.element(button('Move')).toBeVisible();
    const wide = () => one('.t-placing-sheet').getBoundingClientRect().width;
    await userEvent.click(button('Zoom in'));
    await userEvent.click(button('Move'));
    await expect.element(page.getByRole('application')).toBeVisible();
    const close = wide();
    expect(under().map(Math.round)).toEqual([1000, 1000]);
    await userEvent.click(button('Whole sheet'));
    expect(close).toBeGreaterThan(1.4 * wide());
    expect(under().map(Math.round)).toEqual([1000, 1000]);
    expect(given.at).toBe('c1');
  });

  it('says that “Next” comes first when somebody clicks on, and the sheet doesn’t look as if it took a spot', async () => {
    const server = render('d1');
    expect(getComputedStyle(surface()).cursor).toBe('crosshair');
    await userEvent.click(button('Put it here'));
    await expect.element(button('Undo')).toBeVisible();
    expect(getComputedStyle(surface()).cursor).toBe('grab');
    await userEvent.click(surface(), at(2000, 1000));
    await expect.element(page.getByText('Press “Next: Door 4” first.', { exact: false })).toBeVisible();
    expect(server.calls.length).toBe(1);
    await userEvent.click(button('Next: Door 4'));
    expect(page.getByText('first.', { exact: false }).query()).toBeNull();
  });

  it.each(['en', 'de'])('the sheet stays where it is on a phone when an entry is placed (%s)', async (locale) => {
    await page.viewport(360, 740);
    const server = render('d1', { locale });
    await settled();
    const y = () => surface().getBoundingClientRect().top + scrollY;
    const before = y();
    await userEvent.click(surface(), at(5000, 2500));
    await expect.poll(() => server.calls.length).toBe(1);
    await expect.element(button(/^(Undo|Rückgängig)$/)).toBeVisible();
    expect(y()).toBe(before);
    await userEvent.click(button(/Door 4/));
    await expect.element(button(/^(Put it here|Hierhin setzen)$/)).toBeVisible();
    expect(y()).toBe(before);
  });

  it('takes the spot of one that stands on the last step of the sheet', async () => {
    const server = render('d1');
    placing.sheets = [{ id: 'low', name: 'Low', src: picture(3000, 1000), width: 3000, height: 1000 }];
    server.items = [
      { key: 'd1', name: 'Door 1' },
      { key: 'a', name: 'A', ...on('low', 10_000, 3334) },
    ];
    await settled();
    await userEvent.click(page.getByRole('combobox', { name: 'Same spot as' }));
    await userEvent.click(page.getByRole('option', { name: 'A' }));
    await expect.element(page.getByRole('combobox')).toHaveValue('A');
    await userEvent.click(button('Put it here'));
    await expect.poll(() => server.calls).toEqual([['d1', { sheet: 'low', x: 10_000, y: 3334 }]]);
  });

  it('draws the one it is about, however many there are, and says that some are not drawn', async () => {
    const server = render('d1');
    server.items = Array.from({ length: 1200 }, (_, i) => ({
      key: `k${String(i)}`,
      name: `K ${String(i)}`,
      ...on('ground', (i % 100) * 100, 4000),
    }));
    placing.item = 'k1199';
    await expect.poll(where).toEqual(['99%', '80%']);
    expect(document.querySelectorAll('.t-placing-pin').length).toBe(1000);
    expect(one('.t-placing-name').textContent).toContain('1,000 of 1,200 shown');
  });

  it('a step is never less than one of the unit, however close one is', async () => {
    const server = render('d1');
    // one with so many pixels that a step on the screen is less than one of the unit
    placing.sheets = [{ id: 'ground', name: 'Ground', src: picture(60_000, 30_000), width: 60_000, height: 30_000 }];
    await settled();
    for (let i = 0; i < 12; i++) await userEvent.click(button('Zoom in'));
    surface().focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}{Enter}');
    await expect.poll(() => server.calls).toEqual([['d1', { sheet: 'ground', x: 5001, y: 2500 }]]);
  });

  it('a finger that slips a little still taps, a mouse that does so moves the sheet', async () => {
    const server = render('d1');
    const slips = (pointerType: string, by: number) => {
      surface().setPointerCapture = () => undefined;
      const b = surface().getBoundingClientRect();
      for (const [type, x] of [
        ['pointerdown', 0],
        ['pointermove', by],
        ['pointerup', by],
        ['click', by],
      ] as const)
        surface().dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            isPrimary: true,
            button: 0,
            detail: 1,
            buttons: type === 'pointermove' || type === 'pointerdown' ? 1 : 0,
            pointerType,
            clientX: b.x + b.width / 2 + x,
            clientY: b.y + b.height / 2,
          }),
        );
      flushSync();
    };
    slips('mouse', 8);
    slips('touch', 12);
    await settled();
    expect(server.calls).toEqual([]);
    slips('touch', 8);
    await expect.poll(() => server.calls.length).toBe(1);
  });

  it('shows that “Place” was pressed until what places is there', async () => {
    renderView({ at: 'd4' });
    await expect.element(button('Place')).toBeVisible();
    const b = button('Place').element() as HTMLButtonElement;
    expect(b.getAttribute('aria-busy')).toBeNull();
    b.click();
    flushSync();
    expect(b.getAttribute('aria-busy')).toBe('true');
    expect(getComputedStyle(b, '::after').content).toContain('…');
    await expect.element(page.getByRole('application')).toBeVisible();
    await userEvent.click(button('Cancel'));
    await expect.element(button('Place')).not.toHaveAttribute('aria-busy');
  });
});

describe('for everybody', () => {
  const wide = () => document.documentElement.scrollWidth;
  for (const theme of ['light', 'dark'] as const)
    it(`fits a phone and has no axe violation, in German, ${theme}`, async () => {
      await page.viewport(360, 640);
      const server = render('d2', { locale: 'de', theme });
      await settled();
      expect(wide()).toBeLessThanOrEqual(360);
      await expectAccessible();
      // the sheet and what puts the entry there are in one window
      const [v, b] = [surface().getBoundingClientRect(), button('Hierhin setzen').element().getBoundingClientRect()];
      expect(b.bottom - v.top).toBeLessThan(640);
      server.answer = () => Promise.resolve(no('Network'));
      await userEvent.click(button('Hierhin setzen'));
      await expect.poll(alerted).toContain(de['Network']);
      await expectAccessible();
      server.answer = () => Promise.resolve(ok);
      await userEvent.click(button('Hierhin setzen'));
      await expect.element(page.getByText(/^Door 2 ist eingezeichnet/)).toBeVisible();
      expect(wide()).toBeLessThanOrEqual(360);
      await expectAccessible();
    });

  // the least height of the sheet would make it wider than a phone, through its proportions
  it('stays in a container that does not stretch what is in it', async () => {
    await page.viewport(360, 740);
    render('c1');
    await settled();
    const section = document.querySelector<HTMLElement>('.t-placing');
    const around = section?.parentElement;
    if (!section || !around) throw new Error('nothing is shown');
    Object.assign(around.style, { display: 'flex', flexDirection: 'column', alignItems: 'flex-start' });
    expect(section.getBoundingClientRect().width).toBe(around.getBoundingClientRect().width);
    expect(wide()).toBeLessThanOrEqual(360);
  });

  it('is still there with letters twice as large', async () => {
    await page.viewport(640, 480);
    document.documentElement.style.fontSize = '200%';
    render('c1');
    await settled();
    expect(wide()).toBeLessThanOrEqual(640);
    for (const e of document.querySelectorAll<HTMLElement>('.t-placing button, .t-placing input'))
      expect([e.textContent, e.getBoundingClientRect().right <= 640]).toEqual([e.textContent, true]);
    expect(surface().getBoundingClientRect().height).toBeGreaterThan(150);
  });

  it('has the same words in both languages, and none of the view’s', () => {
    const ids = (c: object) => Object.keys(c).sort();
    expect(ids(placingDe)).toEqual(ids(placingEn));
    expect(ids(placingEn).filter((k) => k in plansEn)).toEqual([]);
    expect(ids(plansDe)).toEqual(ids(plansEn));
  });
});
