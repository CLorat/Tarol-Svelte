import type { Result } from '@clorat/tarol-client';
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
  answer: () => Promise<Result<unknown>> = () => Promise.resolve(ok);
  readonly calls: [string, PlanPlace | undefined][] = [];
  save: SavePlace = async (item, place) => {
    this.calls.push([item.key, place]);
    const r = await this.answer();
    if (r.ok) this.items = this.items.map((i) => (i.key === item.key ? { key: i.key, name: i.name, place } : i));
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
  onclose?: () => void;
  target?: HTMLElement;
}
/** PlanPlacing alone, as on the page of one thing. */
function render(item: string, more: More = {}) {
  const server = new Server();
  const { locale, theme, target, ...props } = more;
  const placing = $state({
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
  app = mount(Plan, {
    target: target ?? document.body,
    // the application's own messages count first
    props: { locale: locale ?? 'en', theme: theme ?? 'light', words: locale === 'de' ? de : en, placing },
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
    await expect.element(page.getByText('Door 1 is taken off. 3 are not placed yet.')).toBeVisible();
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
    for (const [answer, says] of [
      [() => Promise.resolve(no('Place.SheetGone')), 'This sheet is no longer in the plan.'],
      [() => Promise.resolve({ ...no('Network'), status: 0 } as Result<unknown>), en['Network']],
      [() => Promise.resolve(no('Camera.Sold')), 'That did not work.'],
      [() => Promise.reject(new Error('x')), 'That did not work.'],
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
      await expect
        .element(alert)
        .toHaveTextContent(`Not saved. ${String(says)} The spot is kept, so you can try again.`);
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

  it('brings the cross to the spot that was tapped, also when the sheet was moved meanwhile; nobody leaves before', async () => {
    const onclose = vi.fn();
    const server = render('d1', { onclose });
    let answer: (r: Result<unknown>) => void = () => undefined;
    server.answer = () => new Promise((done) => (answer = done));
    await userEvent.click(surface(), at(2000, 1000));
    await expect.element(button('Put it here')).toHaveAttribute('aria-busy', 'true');
    drag(-150, 30);
    await userEvent.keyboard('{Escape}');
    expect(onclose).not.toHaveBeenCalled();
    // a second tap while the first is on its way
    await userEvent.click(surface(), at(4000, 1000));
    expect(server.calls.length).toBe(1);
    answer(no('Stream.VersionConflict'));
    await expect.poll(alerted).toContain(en['Stream.VersionConflict']);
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

  it('says that an entry is gone, or that there is no sheet', async () => {
    const onclose = vi.fn();
    const server = render('d1', { onclose });
    server.items = first.filter((i) => i.key !== 'd1');
    await expect.element(page.getByText('The entry you were looking for is not among these.')).toBeVisible();
    await userEvent.click(button('Close'));
    expect(onclose).toHaveBeenCalledOnce();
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
