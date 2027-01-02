// Plans and places in the default screens: seen on a detail, changed in a command's form (docs/migration/plans-2.md).
import '@clorat/tarol-design/tokens.css';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fieldKind, initialInput, type ScreenPlanOf, type ScreenPlans } from '../src/lib/index.js';
import type { PlaceOnPlan } from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import CameraPlans from './fixtures/CameraPlans.svelte';
import { annex, ids, plan, planClient } from './fixtures/camera-plans.js';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  location.hash = '';
});
const svg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="100%" height="100%" fill="white"/></svg>')}`;
const things: readonly ScreenPlanOf[] = [
  {
    of: ids.building,
    name: 'Building 2',
    plan,
    href: '#/plan',
    items: [
      { key: 'd1', name: 'Door 1', place: { sheet: ids.upper, x: 1234, y: 567 } },
      // the record itself is among them: it is placed once
      { key: ids.camera, name: 'Camera 1', place: { sheet: ids.ground, x: 1, y: 1 } },
    ],
  },
  { of: ids.annex, name: 'Annex', plan: annex },
  { of: ids.camera, name: 'Shed without a plan', plan: { sheets: [] } },
];
const there: PlaceOnPlan = { of: ids.building, sheet: ids.ground, x: 2500, y: 1000 };
const on = () => vi.fn<NonNullable<ScreenPlans['on']>>(() => Promise.resolve(things));
const all = (more: Partial<ScreenPlans> = {}): ScreenPlans => ({
  picture: (id) => Promise.resolve(`${svg}#${id}`),
  on: on(),
  upload: vi.fn(() => Promise.resolve(ids.annex)),
  items: vi.fn(() => Promise.resolve([{ key: 'd1', name: 'Door 1', place: { sheet: ids.ground, x: 1, y: 1 } }])),
  ...more,
});
interface More {
  place?: PlaceOnPlan | null;
  plans?: ScreenPlans | undefined;
  locale?: string;
  theme?: 'light' | 'dark';
}
function render(route: 'cameras' | 'buildings', { place = null, ...more }: More = {}) {
  const server = planClient(place);
  location.hash = `#/${route}/${route === 'cameras' ? ids.camera : ids.building}`;
  app = mount(CameraPlans, { target: document.body, props: { client: server.client, plans: all(), ...more } });
  flushSync();
  return server;
}
const button = (name: string) => page.getByRole('button', { name, exact: true });
const start = async (name: string, menu = 'Actions') => {
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name }).click();
  await expect.element(page.getByRole('dialog')).toBeVisible();
};
const send = (name: string) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click();

describe('a detail', () => {
  it('shows where something is, from what the app says it may be on', async () => {
    const asked = on();
    render('cameras', { place: there, plans: all({ on: asked }) });
    const link = page.getByRole('link', { name: 'Camera 1 on the plan: Building 2, Ground floor' });
    await expect.element(link).toHaveAttribute('href', '#/plan');
    expect(asked).toHaveBeenCalledExactlyOnceWith({ request: 'cameraDetails', field: 'place', id: ids.camera });
    await expectAccessible();
  });

  it.each([
    ['Not placed yet', null, all()],
    ['Placed on a plan', there, all({ on: undefined })],
    ['Placed on a plan', there, undefined],
    ['No longer on the plan. This sheet is no longer in the plan.', { ...there, sheet: ids.barn }, all()],
    ['That did not work.', there, all({ on: () => Promise.reject(new Error()) })],
  ] as const)('says “%s” otherwise', async (words, place, plans) => {
    render('cameras', { place, plans });
    await expect.element(page.getByText(words, { exact: true })).toBeVisible();
  });

  it('keeps the picture, as it is, while the record is read again', async () => {
    const asked = on();
    const picture = vi.fn((id: string) => Promise.resolve(`${svg}#${id}`));
    const { camera, client } = render('cameras', { place: there, plans: all({ on: asked, picture }) });
    const link = page.getByRole('link', { name: /^Camera 1 on the plan/ });
    await expect.element(link).toBeVisible();
    const before = link.element().querySelector('img');
    // the next answer would take longer than anybody looks away
    asked.mockImplementation(() => new Promise(() => undefined));
    camera.name = 'Camera 9';
    camera.place = { ...there };
    await client.change({ method: 'POST', path: '/cameras/name' });
    await expect.element(page.getByRole('link', { name: /^Camera 9 on the plan/ })).toBeVisible();
    expect(document.querySelector('.t-cutout img')).toBe(before);
    // and only the small one: nobody has asked for more
    expect([asked.mock.calls.length, picture.mock.calls.map(([id]) => id)]).toEqual([
      1,
      [plan.sheets[0]?.picture.small],
    ]);
    // another place on the same sheet is asked about, and shown at once
    camera.place = { ...there, x: 5000 };
    await client.change({ method: 'POST', path: '/cameras/place' });
    await expect.poll(() => asked.mock.calls.length).toBe(2);
    expect(document.querySelector('.t-cutout img')).toBe(before);
  });

  it('ends what is on its way when somebody goes to another page', async () => {
    const [asked, ended] = [[] as string[], [] as string[]];
    const picture = (id: string) => (signal: AbortSignal) => {
      asked.push(id);
      signal.addEventListener('abort', () => ended.push(id));
      return new Promise<Blob>(() => undefined);
    };
    render('buildings', { plans: all({ picture }) });
    const [ground, upper] = plan.sheets.map((s) => s.picture);
    await expect.poll(() => [...new Set(asked)].sort()).toEqual([ground!.small, upper!.id].sort());
    expect(ended).toEqual([]);
    location.hash = '#/cameras';
    await expect.poll(() => [...ended].sort()).toEqual([...asked].sort());
  });

  it('says it for a picture that can’t be had', async () => {
    const errors = vi.fn((e: Event) => {
      e.preventDefault();
    });
    addEventListener('unhandledrejection', errors);
    render('buildings', { plans: all({ picture: () => Promise.reject(new Error('offline')) }) });
    await expect.poll(() => document.querySelectorAll('.t-fields small').length).toBe(2);
    await new Promise((r) => setTimeout(r, 50));
    removeEventListener('unhandledrejection', errors);
    expect(errors).not.toHaveBeenCalled();
  });

  it('shows the sheets of a plan with their names, small', async () => {
    const asked: string[] = [];
    const picture = (id: string) => (asked.push(id), svg);
    render('buildings', { plans: all({ picture }) });
    await expect.element(page.getByRole('listitem').filter({ hasText: 'First floor' })).toBeVisible();
    await expect.poll(() => document.querySelectorAll('.t-fields img').length).toBe(2);
    // each once it is in view
    await expect.poll(() => [...asked].sort()).toEqual([plan.sheets[0]?.picture.small, plan.sheets[1]?.picture.id]);
    await expectAccessible();
  });
});

describe('a form', () => {
  it('places a record: with what else stands there, and saves with the form', async () => {
    const asked = on();
    const { changes } = render('cameras', { plans: all({ on: asked }) });
    await start('Place camera');
    await expect.poll(() => asked.mock.lastCall).toEqual([{ request: 'placeCamera', field: 'place', id: ids.camera }]);
    await button('Place').click();
    await expect.element(page.getByRole('application', { name: 'Spot for Camera 1' })).toHaveFocus();
    expect([...document.querySelectorAll('.t-placing [data-drawn]')].length).toBeLessThan(2);
    await userEvent.click(page.getByRole('combobox', { name: 'Same spot as' }));
    await userEvent.click(page.getByRole('option', { name: 'Door 1, First floor' }));
    await button('Put it here').click();
    await expect.element(button('Move')).toHaveFocus();
    expect(changes).toEqual([]);
    await send('Place camera');
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(changes.map((c) => [c.path, c.body])).toEqual([
      [`/cameras/${ids.camera}/place`, { place: { of: ids.building, sheet: ids.upper, x: 1234, y: 567 } }],
    ]);
    await expect.element(page.getByRole('link', { name: /Building 2, First floor$/ })).toBeVisible();
  });

  it('puts it on the plan of something else, chosen first, and only on one that has sheets', async () => {
    const { changes } = render('cameras', { place: there });
    await start('Place camera');
    await button('Move').click();
    const whose = page.getByRole('combobox', { name: 'On the plan of' });
    await expect.element(whose).toHaveDisplayValue('Building 2');
    expect([...whose.element().querySelectorAll('option:not([disabled])')].map((o) => o.textContent)).toEqual([
      'Building 2',
      'Annex',
    ]);
    await whose.selectOptions('Annex');
    await expect.element(page.getByText('It then no longer stands on the plan of Building 2.')).toBeVisible();
    await button('Put it here').click();
    await send('Place camera');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({ place: { of: ids.annex, sheet: ids.barn, x: 5000, y: 5000 } });
  });

  it('goes through the plans with the arrow keys: the focus stays at the choice', async () => {
    render('cameras', { place: there });
    await start('Place camera');
    await button('Move').click();
    const spot = page.getByRole('application', { name: 'Spot for Camera 1' });
    await expect.element(spot).toHaveFocus();
    const whose = page.getByRole('combobox', { name: 'On the plan of' });
    whose.element().focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(whose).toHaveDisplayValue('Annex');
    await expect.element(page.getByText('It then no longer stands on the plan of Building 2.')).toBeVisible();
    await expect.element(whose).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(whose).toHaveDisplayValue('Building 2');
    await expect.element(whose).toHaveFocus();
  });

  it('shows the picture that the place has already, and doesn’t fetch it again', async () => {
    const asked: string[] = [];
    const picture = (id: string) => async () => {
      asked.push(id);
      return (await fetch(svg)).blob();
    };
    render('cameras', { place: there, plans: all({ picture }) });
    await expect.poll(() => asked.length).toBe(1);
    await start('Place camera');
    await expect.poll(() => asked.length).toBe(2);
    const dialog = page.getByRole('dialog').element();
    await expect.poll(() => dialog.querySelector('img')?.naturalWidth).toBe(400);
    await button('Move').click();
    await expect.poll(() => dialog.querySelector<HTMLImageElement>('.t-placing-sheet img')?.naturalWidth).toBe(400);
    expect(asked).toEqual([plan.sheets[0]!.picture.small, plan.sheets[0]!.picture.small]);
  });

  it('doesn’t go while the spot isn’t taken yet, and says what to press', async () => {
    const { changes } = render('cameras', { place: there });
    await start('Place camera');
    await button('Move').click();
    await userEvent.fill(page.getByRole('spinbutton', { name: 'From the left, %' }), '30');
    await send('Place camera');
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('The spot is not taken yet. Press “Put it here” or “Cancel” first.');
    await expect.element(button('Put it here')).toHaveFocus();
    expect(changes).toEqual([]);
    await button('Put it here').click();
    await send('Place camera');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({ place: { ...there, x: 3000 } });
  });

  it('says which kind of thing it is on, where that has one', async () => {
    const [building] = things;
    const { changes } = render('cameras', {
      plans: all({ on: () => Promise.resolve([{ ...building!, kind: 'Building' }]) }),
    });
    await start('Place camera');
    await button('Place').click();
    await button('Put it here').click();
    await send('Place camera');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({
      place: { of: ids.building, kind: 'Building', sheet: ids.ground, x: 5000, y: 2500 },
    });
  });

  it('takes it off where the field may be empty, and nowhere else', async () => {
    const { changes } = render('cameras', { place: there });
    await start('Place camera');
    await button('Take off').click();
    await expect.element(button('Place')).toHaveFocus();
    await send('Place camera');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({ place: null });
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    await start('Fix camera');
    await expect.element(button('Place')).toBeVisible();
    await send('Fix camera');
    await expect.element(page.getByRole('dialog').getByRole('alert')).toBeVisible();
    await button('Place').click();
    await button('Put it here').click();
    await expect.element(button('Move')).toBeVisible();
    await expect.element(button('Take off')).not.toBeInTheDocument();
    expect(page.getByRole('dialog').getByRole('alert').query()).toBeNull();
    await button('Move').click();
    await expect.element(button('Put it here')).toBeVisible();
    await expect.element(button('Take off')).not.toBeInTheDocument();
  });

  it('Escape leaves the placing, not the form, and what the server refuses stands at the field', async () => {
    const { state } = render('cameras', { place: there });
    await start('Place camera');
    await button('Move').click();
    await expect.element(page.getByRole('application')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect.element(button('Move')).toHaveFocus();
    await expect.element(page.getByRole('dialog')).toBeVisible();
    state.answer = {
      ok: false,
      status: 400,
      violation: { kind: 'invalid', errors: { place: ['Place.SheetGone'] }, details: {} },
    };
    await send('Place camera');
    await expect.element(page.getByRole('alert').getByText('This sheet is no longer in the plan.')).toBeVisible();
    // what the server refuses is said at the field, not above the button too
    expect(document.querySelector('.t-form-error')).toBeNull();
  });

  it('changes the sheets of a plan, with what stands on them', async () => {
    const plans = all();
    const { changes } = render('buildings', { plans });
    await start('Change plan');
    // the field asks once its code is there, which is after the dialog
    await expect
      .poll(() => plans.items)
      .toHaveBeenCalledExactlyOnceWith({ request: 'drawBuilding', field: 'plan', id: ids.building });
    await button('Remove Ground floor').click();
    await expect.element(page.getByText('1 entry stands on it.', { exact: false })).toBeVisible();
    await send('Change plan');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({ plan: { sheets: [plan.sheets[1]] } });
  });

  it('says at the field that the app has to give something first', async () => {
    render('cameras', { place: there, plans: all({ on: undefined }) });
    await start('Place camera');
    await expect.element(page.getByText('Place: this app has no input for it yet.')).toBeVisible();
    await expect.element(button('Move')).not.toBeInTheDocument();
  });

  it('a click beside it doesn’t lose what was done', async () => {
    render('buildings');
    await start('Change plan');
    await expect.element(button('Remove Ground floor')).toBeVisible();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.getBoundingClientRect().width).toBeGreaterThan(700);
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 2, clientY: 2 }));
    await expect.element(page.getByRole('dialog')).toBeVisible();
  });
});

it.each(['light', 'dark'] as const)('fits a phone and has no axe violation, in German, %s', async (theme) => {
  await page.viewport(360, 800);
  render('cameras', { place: there, locale: 'de', theme });
  await start('Place camera', 'Aktionen');
  await button('Verschieben').click();
  await expect.element(button('Hierhin setzen')).toBeInTheDocument();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  const dialog = document.querySelector('dialog')!;
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
  await expectAccessible();
});

it('a plan starts without sheets, a place without one', () => {
  const change = { kind: 'creation', params: {}, fields: { plan: { type: 'plan' }, place: { type: 'place' } } };
  expect(initialInput(change, undefined)).toEqual({ plan: { sheets: [] }, place: null });
  expect(Object.values(change.fields).map((f) => fieldKind(f))).toEqual(['plan', 'place']);
});
