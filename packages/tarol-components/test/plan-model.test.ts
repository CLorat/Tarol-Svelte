// The default screens over a model that says itself on whose plan a place may be and what stands on one (docs/migration/plans-2.md §6).
import '@clorat/tarol-design/tokens.css';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { ScreenAppModel, ScreenPlans } from '../src/lib/index.js';
import { expectAccessible } from './axe.js';
import PlanModel from './fixtures/PlanModel.svelte';
import { app as model, ids, plans as sheets, siteClient, world } from './fixtures/plan-model.js';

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
const given = () => ({
  picture: vi.fn<ScreenPlans['picture']>((id) => Promise.resolve(`${svg}#${id}`)),
  upload: vi.fn<NonNullable<ScreenPlans['upload']>>(() => Promise.resolve(ids.upper)),
});
interface More {
  data?: ReturnType<typeof world>;
  /** Changes the server before the page asks it. */
  before?: (server: ReturnType<typeof siteClient>) => void;
  plans?: ScreenPlans | undefined;
  app?: ScreenAppModel;
  roles?: readonly string[];
  own?: string;
  locale?: string;
  theme?: 'light' | 'dark';
}
function render(route: string, { data, before, ...more }: More = {}) {
  const server = siteClient(data);
  before?.(server);
  const plans = given();
  location.hash = `#/${route}`;
  app = mount(PlanModel, { target: document.body, props: { client: server.client, plans, ...more } });
  flushSync();
  return { ...server, plans };
}
const button = (name: string) => page.getByRole('button', { name, exact: true });
const start = async (name: string) => {
  await button('Actions').click();
  await page.getByRole('menuitem', { name }).click();
  await expect.element(page.getByRole('dialog')).toBeVisible();
};
const send = (name: string) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
const plan = (name: string) => page.getByRole('region', { name, exact: true });
const roomPlan = () => plan('Room 12: Plan');
/** What the plan's list says: each group with its entries, every group opened. */
async function groups(): Promise<Record<string, string[]>> {
  for (const d of document.querySelectorAll<HTMLDetailsElement>('.t-plan-list details:not([open])')) d.open = true;
  await new Promise((r) => setTimeout(r, 50));
  flushSync();
  return Object.fromEntries(
    [...document.querySelectorAll('.t-plan-list details')].map((d) => [
      d.querySelector('summary')!.firstChild!.textContent!.trim(),
      [...d.querySelectorAll('li')].map((li) =>
        [...li.querySelectorAll('strong, small')].map((e) => e.textContent.trim()).join(' '),
      ),
    ]),
  );
}
const heading = (name: string) => page.getByRole('heading', { name, exact: true });
const noPlan = async () => {
  await new Promise((r) => setTimeout(r, 100));
  expect(document.querySelector('.t-plan-list')).toBeNull();
};
const pick = async (name: string) => {
  await groups();
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button').first().click();
};

describe('a detail with something on its plan', () => {
  it('shows one plan in the place of the sheets and of the table', async () => {
    const { asked, plans } = render(`rooms/${ids.room}`);
    await expect.element(roomPlan()).toBeVisible();
    await expect.element(page.getByRole('heading', { name: 'Plan', level: 2 })).toBeVisible();
    expect(await groups()).toEqual({
      Walls: ['Camera door Cameras · In use'],
      'On another plan': ['Camera hall Cameras · Out of order · On the plan of Building 2'],
      'Not placed yet': ['Camera lobby Cameras · In use'],
      'No longer on the plan': ['Camera lost Cameras · In use'],
    });
    expect(page.getByRole('grid').query()).toBeNull();
    expect(document.querySelectorAll('.t-fields img').length).toBe(0);
    await expect
      .element(page.getByRole('link', { name: 'Open Camera door' }))
      .toHaveAttribute('href', `#/cameras/${ids.door}`);
    // what belongs here, and what has a place here
    expect(asked.filter((a) => a.startsWith('/cameras'))).toEqual([
      `/cameras?room=${ids.room}`,
      `/cameras?placeOf=${ids.room}`,
    ]);
    // the sheets are in the record already
    expect(asked.filter((a) => a.startsWith('/rooms/')).length).toBe(1);
    await expect
      .poll(() => plans.picture.mock.calls)
      .toEqual([[sheets.room.sheets[0]!.picture.id, { aggregate: 'Room', id: ids.room, field: 'plan' }]]);
    await expectAccessible();
  });

  it('says on a building what stands on the plan of a room, and asks a set as a set', async () => {
    const { asked } = render(`buildings/${ids.building}`);
    await expect.element(plan('Building 2: Floor plans')).toBeVisible();
    expect(await groups()).toEqual({
      'Ground floor': ['Camera hall Cameras of the building · Out of order'],
      'On another plan': ['Camera door Cameras of the building · In use'],
      'Not placed yet': ['Camera lobby Cameras of the building · In use'],
      'No longer on the plan': ['Camera lost Cameras of the building · In use'],
    });
    expect(asked).toContain(`/cameras?roomBuilding=${ids.building}`);
    await pick('Camera door');
    await expect.element(page.getByRole('group', { name: 'Camera door' }).getByText('On another plan')).toBeVisible();
    expect(document.body.textContent).not.toContain('{name}');
  });

  it.each<[string, More]>([
    ['the plan has no sheet', { data: { ...world(), rooms: [{ ...world().rooms[0]!, plan: null }] } }],
    ['the app says nothing about pictures', { plans: undefined }],
  ])('shows the tables where %s', async (_, more) => {
    render(`rooms/${ids.room}`, more);
    await expect.element(heading('Cameras')).toBeVisible();
    await expect.element(page.getByRole('grid')).toBeVisible();
    await noPlan();
    // the field of the sheets is there again too
    expect([...document.querySelectorAll('.t-fields dt')].map((d) => d.textContent)).toContain('Plan');
  });

  it('stands without its pictures: what is where can still be read', async () => {
    let offline = true;
    render(`rooms/${ids.room}`, {
      plans: {
        picture: () => () => (offline ? Promise.reject(new Error('offline')) : fetch(svg).then((r) => r.blob())),
      },
    });
    await expect.element(page.getByText('The picture of this sheet can’t be shown.')).toBeVisible();
    expect((await groups())['Walls']).toEqual(['Camera door Cameras · In use']);
    expect(page.getByRole('grid').query()).toBeNull();
    offline = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect
      .poll(() => document.querySelector<HTMLImageElement>('.t-plan-sheet img')?.naturalWidth)
      .toBeGreaterThan(0);
  });

  it('shows the table, which says what is wrong, where the list can’t be read', async () => {
    render(`rooms/${ids.room}`, { before: (s) => (s.state.fail['/cameras'] = 500) });
    await expect.element(heading('Cameras')).toBeVisible();
    await expect.element(page.getByRole('alert')).toBeVisible();
    await noPlan();
  });

  it('stays when a question that is asked again fails', async () => {
    const { client, state, asked } = render(`trailers/${ids.trailer}`);
    await expect.element(plan('B-TR 5: Drawings')).toBeVisible();
    state.fail[`/models/${ids.model}`] = 500;
    const before = asked.length;
    await client.change({ method: 'POST', path: '/models/name' });
    await expect.poll(() => asked.slice(before)).toContain(`/models/${ids.model}`);
    await new Promise((r) => setTimeout(r, 100));
    await expect.element(plan('B-TR 5: Drawings')).toBeVisible();
  });

  it('leaves out a list that the roles may not read, and a field that the app shows itself', async () => {
    render(`rooms/${ids.room}`, { roles: ['cameras'] });
    await expect.element(heading('Room 12')).toBeVisible();
    await noPlan();
    expect(heading('Cameras').query()).toBeNull();
    await unmount(app!);
    app = undefined;
    render(`rooms/${ids.room}`, { own: 'roomDetails.plan' });
    await expect.element(page.getByText('The app’s own')).toBeVisible();
    await expect.element(heading('Cameras')).toBeVisible();
    await noPlan();
  });

  it('asks page after page, and says it when there are more than it reads', async () => {
    const data = world();
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ ...data.cameras[2]!, id: `c${String(i)}`, name: `C ${String(i)}` }));
    render(`rooms/${ids.room}`, { data: { ...data, cameras: many(12) }, before: (s) => (s.state.page = 5) });
    await expect.element(roomPlan()).toBeVisible();
    await expect.element(page.getByText('12 entries', { exact: true })).toBeVisible();
    await unmount(app!);
    app = undefined;
    render(`rooms/${ids.room}`, { data: { ...data, cameras: many(1001) } });
    await expect.element(roomPlan()).toBeVisible();
    await expect.element(page.getByText('More than 1,000 entries belong here', { exact: false })).toBeVisible();
  });
});

describe('placing from the plan', () => {
  it('puts a row on it: with its command, whose plan it is, and the version that was seen', async () => {
    const { changes, versions } = render(`rooms/${ids.room}`, { before: (s) => (s.versions[ids.lobby] = 7) });
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera lobby');
    await button('Place').click();
    await expect.element(page.getByRole('application', { name: 'Spot for Camera lobby' })).toBeVisible();
    await button('Put it here').click();
    await expect.poll(() => changes.length).toBe(1);
    const [change] = changes;
    expect([change?.path, change?.body, change?.version]).toEqual([
      `/cameras/${ids.lobby}/place`,
      {
        place: {
          of: ids.room,
          kind: 'Room',
          sheet: ids.walls,
          x: expect.any(Number) as number,
          y: expect.any(Number) as number,
        },
      },
      7,
    ]);
    expect(versions[ids.lobby]).toBe(8);
    await expect.poll(async () => (await groups())['Walls']?.length).toBe(2);
  });

  it('takes one off', async () => {
    const { changes } = render(`rooms/${ids.room}`);
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera door');
    await button('Move').click();
    await button('Take off').click();
    await expect
      .poll(() => changes.map((c) => [c.method, c.path, c.version]))
      .toEqual([['DELETE', `/cameras/${ids.door}/place`, 1]]);
    await expect.poll(async () => (await groups())['Not placed yet']?.length).toBe(2);
  });

  it('doesn’t move what somebody else has moved since, and shows where it is now', async () => {
    const { data, changes } = render(`rooms/${ids.room}`);
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera lobby');
    await button('Place').click();
    data.cameras[2]!.place = { of: ids.room, kind: 'Room', sheet: ids.walls, x: 9000, y: 4000 };
    await button('Put it here').click();
    await expect.element(page.getByRole('alert')).toBeVisible();
    expect(changes).toEqual([]);
    await expect.poll(async () => (await groups())['Walls']?.length).toBe(2);
  });

  it('never undoes what somebody else has done since', async () => {
    const { data, changes } = render(`rooms/${ids.room}`);
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera lobby');
    await button('Place').click();
    await button('Put it here').click();
    await expect.element(button('Undo')).toBeVisible();
    data.cameras[2]!.place = { of: ids.room, kind: 'Room', sheet: ids.walls, x: 9000, y: 4000 };
    await button('Undo').click();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('Not saved. Somebody else has changed Camera lobby in the meantime.');
    await expect.poll(() => button('Undo').query()).toBeNull();
    expect(changes.length).toBe(1);
  });

  it('asks for the sheets again when the server refuses the place', async () => {
    const { asked, state } = render(`rooms/${ids.room}`);
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera lobby');
    await button('Place').click();
    state.refuse = {
      ok: false,
      status: 400,
      violation: { kind: 'invalid', errors: { place: ['Place.SheetGone'] }, details: {} },
    };
    const before = asked.length;
    await button('Put it here').click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('Not saved. This sheet is no longer in the plan.');
    await expect.poll(() => asked.slice(before)).toContain(`/rooms/${ids.room}`);
  });

  it('is offered only to who may, where the state allows it, and for what belongs here', async () => {
    const data = world();
    data.cameras[1]!.place = null; // broken, and the command wants a hung one
    render(`rooms/${ids.room}`, { data });
    await expect.element(roomPlan()).toBeVisible();
    for (const [name, offered] of [
      ['Camera lobby', true],
      ['Camera hall', false],
      ['Camera lost', false],
    ] as const) {
      await pick(name);
      await expect.element(button('Close')).toBeVisible();
      expect([name, button('Place').query() !== null]).toEqual([name, offered]);
      await button('Close').click();
    }
    await unmount(app!);
    render(`rooms/${ids.room}`, { roles: ['placeCamera'] });
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera lobby');
    await expect.element(button('Close')).toBeVisible();
    expect(button('Place').query()).toBeNull();
  });

  it('only offers to take off where nothing can be put: what has left, and who may only do that', async () => {
    const { changes, state } = render(`rooms/${ids.room}`, { roles: ['placeCamera'] });
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera lobby');
    await expect.element(button('Close')).toBeVisible();
    expect(button('Take camera off').query()).toBeNull();
    await pick('Camera lost');
    state.refuse = { ok: false, status: 409, violation: { kind: 'error', code: 'Camera.Locked' } };
    await button('Take camera off').click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('That did not work.');
    state.refuse = undefined;
    await button('Take camera off').click();
    await expect.poll(async () => 'No longer on the plan' in (await groups())).toBe(false);
    expect(changes.map((c) => [c.method, c.path, c.version])).toEqual(
      [1, 1].map((v) => ['DELETE', `/cameras/${ids.lost}/place`, v]),
    );
  });

  it('doesn’t offer to take off to who may only put', async () => {
    render(`rooms/${ids.room}`, { roles: ['takeCameraOff'] });
    await expect.element(roomPlan()).toBeVisible();
    await pick('Camera door');
    await button('Move').click();
    await expect.element(button('Put it here')).toBeVisible();
    expect(button('Take off').query()).toBeNull();
  });
});

describe('records of a view on the sheets of something else', () => {
  it('stand on them, are placed with the version of the page, and leave the menu', async () => {
    const { changes, plans } = render(`trailers/${ids.trailer}`, { before: (s) => (s.versions[ids.trailer] = 4) });
    await expect.element(plan('B-TR 5: Drawings')).toBeVisible();
    expect(await groups()).toEqual({ 'Left side': ['Dent Damages'], 'Not placed yet': ['Broken lamp Damages'] });
    expect(plans.picture).toHaveBeenCalledWith(sheets.sides.sheets[0]!.picture.id, {
      aggregate: 'TrailerModel',
      id: ids.model,
      field: 'drawings',
      at: { aggregate: 'Trailer', id: ids.trailer },
    });
    // a table of them would say the same
    expect(page.getByRole('grid').query()).toBeNull();
    await button('Actions').click();
    await expect.element(page.getByRole('menuitem')).toHaveTextContent('Report damage');
    await userEvent.keyboard('{Escape}');
    await pick('Broken lamp');
    await button('Place').click();
    await button('Put it here').click();
    await expect.poll(() => changes.length).toBe(1);
    expect([changes[0]?.path, changes[0]?.body, changes[0]?.version]).toEqual([
      `/trailers/${ids.trailer}/damage-place`,
      {
        damage: ids.lamp,
        place: { of: ids.trailer, sheet: ids.sides, x: expect.any(Number) as number, y: expect.any(Number) as number },
      },
      4,
    ]);
    await expect.poll(async () => (await groups())['Left side']?.length).toBe(2);
    await button('Done').click();
    await pick('Dent');
    await button('Move').click();
    await button('Take off').click();
    await expect.poll(() => changes[1]?.body).toEqual({ damage: ids.dent });
    expect(changes[1]?.version).toBe(5);
  });

  it('keep what the model offers on their rows: the card has it', async () => {
    const { changes } = render(`trailers/${ids.trailer}`);
    await expect.element(plan('B-TR 5: Drawings')).toBeVisible();
    await pick('Dent');
    await button('Repair damage').click();
    await send('Repair damage');
    await expect
      .poll(() => changes.map((c) => [c.path, c.body]))
      .toEqual([[`/trailers/${ids.trailer}/repairs`, { damage: ids.dent }]]);
  });

  it('are a table for who may not read those sheets', async () => {
    render(`trailers/${ids.trailer}`, { roles: ['trailerModelDetails'] });
    await expect.element(page.getByRole('table')).toBeVisible();
    await expect.element(page.getByRole('cell', { name: 'Not placed yet' })).toBeVisible();
    // the server sends each one's id, which the rows' commands need and nobody reads
    expect(
      page
        .getByRole('columnheader')
        .elements()
        .map((h) => h.textContent),
    ).toEqual(['What', 'Place', 'Actions']);
    await noPlan();
  });
});

describe('a place in a detail', () => {
  const where = (name: RegExp) => page.getByRole('link', { name });
  it('is shown on the plan that the model says, without a question twice', async () => {
    const { asked, client, data, plans } = render(`cameras/${ids.door}`);
    await expect
      .element(where(/^Camera door on the plan: Room 12, Walls$/))
      .toHaveAttribute('href', `#/rooms/${ids.room}`);
    // the camera's own view is at hand, the room is asked once for both ways
    expect(asked.filter((a) => a.startsWith('/rooms/') || a.startsWith('/buildings/'))).toEqual([
      `/rooms/${ids.room}`,
      `/buildings/${ids.building}`,
    ]);
    await expect.poll(() => plans.picture.mock.calls.length).toBe(1);
    expect(plans.picture).toHaveBeenCalledExactlyOnceWith(sheets.room.sheets[0]!.picture.id, {
      aggregate: 'Room',
      id: ids.room,
      field: 'plan',
    });
    // it hangs in another room now: the place stays, and is on nothing any more
    data.cameras[0]!.room = ids.other;
    await client.change({ method: 'POST', path: '/rooms/name' });
    await expect.element(page.getByText('No longer on the plan', { exact: false })).toBeVisible();
  });

  it.each<[string, string, More]>([
    ['Placed on a plan', 'its plan can’t be read by these roles', { roles: ['roomDetails'] }],
    [
      'Placed on a plan',
      'the server keeps its plan from them',
      { before: (s) => (s.state.fail[`/rooms/${ids.room}`] = 403) },
    ],
    ['That did not work.', 'the server fails', { before: (s) => (s.state.fail[`/rooms/${ids.room}`] = 500) }],
    [
      'Placed on a plan',
      'the model leaves it to the app',
      { app: { ...model, plans: { ...model.plans!, places: { 'Camera.place': 'code' } } } },
    ],
  ])('says “%s” where %s', async (words, _, more) => {
    render(`cameras/${ids.door}`, more);
    await expect.element(page.getByText(words, { exact: true })).toBeVisible();
  });

  it('asks the app first, if it says what a place may be on', async () => {
    const on = vi.fn(() => Promise.resolve([{ of: ids.room, kind: 'Room', name: 'My room', plan: sheets.room }]));
    const { asked } = render(`cameras/${ids.door}`, { plans: { ...given(), on } });
    await expect.element(page.getByText('My room', { exact: false })).toBeVisible();
    expect(asked.filter((a) => a.startsWith('/rooms/'))).toEqual([]);
  });
});

describe('a form', () => {
  it('offers what the model says, the nearest first, and sends its kind', async () => {
    const { changes } = render(`cameras/${ids.lobby}`);
    await start('Place camera');
    await button('Place').click();
    const whose = page.getByRole('combobox', { name: 'On the plan of' });
    await expect.element(whose).toHaveDisplayValue('Room 12');
    expect([...whose.element().querySelectorAll('option:not([disabled])')].map((o) => o.textContent)).toEqual([
      'Room 12',
      'Building 2',
    ]);
    await whose.selectOptions('Building 2');
    await button('Put it here').click();
    await send('Place camera');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({
      place: { of: ids.building, kind: 'Building', sheet: ids.ground, x: 5000, y: 2500 },
    });
  });

  it('offers what the app says, if it says it', async () => {
    const on = vi.fn(() => Promise.resolve([{ of: ids.room, name: 'My room', plan: sheets.room }]));
    const { asked } = render(`cameras/${ids.lobby}`, { plans: { ...given(), on } });
    await start('Place camera');
    await button('Place').click();
    await button('Put it here').click();
    await expect.element(page.getByText('My room', { exact: false }).first()).toBeVisible();
    expect(asked.filter((a) => a.startsWith('/rooms/'))).toEqual([]);
  });

  it('places a new record of a list on the sheets of something else, under its own name', async () => {
    const { changes } = render(`trailers/${ids.trailer}`);
    await start('Report damage');
    await page.getByRole('textbox', { name: 'What' }).fill('Flat tyre');
    await button('Place').click();
    await expect.element(page.getByRole('application', { name: 'Spot for Flat tyre' })).toBeVisible();
    await button('Put it here').click();
    await send('Report damage');
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]?.body).toEqual({
      what: 'Flat tyre',
      place: { of: ids.trailer, sheet: ids.sides, x: 5000, y: 2500 },
    });
  });

  it('changes sheets: as many as the model allows, whose they are, and what stands on them', async () => {
    const { asked } = render(`buildings/${ids.building}`);
    await start('Change plan');
    await button('Remove Ground floor').click();
    await expect.element(page.getByText('1 entry stands on it.', { exact: false })).toBeVisible();
    expect(asked).toContain(`/cameras?placeOf=${ids.building}`);
    await unmount(app!);
    app = undefined;
    const room = render(`rooms/${ids.room}`);
    await start('Change plan');
    const canvas = new OffscreenCanvas(40, 20);
    canvas.getContext('2d')!.fillRect(0, 0, 20, 20);
    const drawn = await canvas.convertToBlob();
    const add = async () => {
      const input = document.querySelector<HTMLInputElement>('dialog input[type=file]')!;
      const files = new DataTransfer();
      files.items.add(new File([drawn], 'North.png', { type: 'image/png' }));
      input.files = files.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
    };
    await add();
    await expect.poll(() => room.plans.upload.mock.calls.length).toBeGreaterThan(0);
    expect(room.plans.upload.mock.lastCall?.[2]).toEqual({ aggregate: 'Room', id: ids.room, field: 'plan' });
    const sent = room.plans.upload.mock.calls.length;
    await add();
    await expect.element(page.getByText('A plan has at most 2 sheets.')).toBeVisible();
    expect(room.plans.upload.mock.calls.length).toBe(sent);
  });
});

describe('a place in a list', () => {
  const cells = (at: number) => () =>
    [...document.querySelectorAll('tbody tr')].map((tr) => {
      const td = tr.querySelectorAll('td')[at]!;
      return [td.textContent.trim(), td.querySelector('a')?.getAttribute('href') ?? null];
    });
  it('is called what it is on, and leads there', async () => {
    render('cameras');
    await expect.poll(cells(4)).toEqual([
      ['Room 12', `#/rooms/${ids.room}`],
      ['Building 2', `#/buildings/${ids.building}`],
      ['Not placed yet', null],
      ['Room 12', `#/rooms/${ids.room}`],
    ]);
  });

  it('is the name of the sheet on the page that has it', async () => {
    render(`buildings/${ids.building}`, { plans: undefined });
    await expect.poll(cells(3)).toEqual([
      ['Room 12', `#/rooms/${ids.room}`],
      ['Ground floor', null],
      ['Not placed yet', null],
      ['Room 12', `#/rooms/${ids.room}`],
    ]);
  });
});

it.each(['light', 'dark'] as const)('fits a phone and has no axe violation, in German, %s', async (theme) => {
  await page.viewport(360, 800);
  render(`rooms/${ids.room}`, { locale: 'de', theme });
  await expect.element(roomPlan()).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  await expectAccessible();
});

it('a model that says nothing of plans changes nothing', async () => {
  const { plans: said, ...silent } = model;
  expect(said).toBeDefined();
  const reads = JSON.parse(
    JSON.stringify(model.reads, (k, v: unknown) => (['places', 'entries', 'plan'].includes(k) ? undefined : v)),
  ) as ScreenAppModel['reads'];
  render(`rooms/${ids.room}`, { app: { ...silent, reads } });
  await expect.element(heading('Cameras')).toBeVisible();
  await expect.element(page.getByRole('grid')).toBeVisible();
  await expect.poll(() => document.querySelectorAll('.t-fields img').length).toBe(1);
  await noPlan();
});
