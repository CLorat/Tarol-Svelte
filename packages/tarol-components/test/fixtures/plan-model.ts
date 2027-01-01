// What a model with plans says about itself: rooms in buildings, both with a plan, cameras on either, and trailers with damages on
// the drawings of their model. The manifest is written as Tarol-Language writes it, the client keeps everything in memory.
import type { ChangeOptions, ChangeRequest, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import type {
  FieldShape,
  ReadModel,
  ReadShape,
  ScreenActionModel,
  ScreenApi,
  ScreenAppModel,
  ScreenModel,
} from '../../src/lib/index.js';
import type { PlaceOnPlan, PlanSheets } from '../../src/lib/plans/index.js';

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const ids = {
  building: uuid(1),
  room: uuid(2),
  other: uuid(3),
  door: uuid(4),
  hall: uuid(5),
  lobby: uuid(6),
  lost: uuid(7),
  model: uuid(8),
  trailer: uuid(9),
  dent: uuid(10),
  lamp: uuid(11),
  ground: uuid(21),
  upper: uuid(22),
  walls: uuid(23),
  sides: uuid(24),
};
const sheet = (id: string, name: string, n: number) => ({
  id,
  name,
  picture: { id: uuid(n), width: 400, height: 200 },
});
export const plans: Record<'building' | 'room' | 'sides', PlanSheets> = {
  building: { sheets: [sheet(ids.ground, 'Ground floor', 31), sheet(ids.upper, 'First floor', 32)] },
  room: { sheets: [sheet(ids.walls, 'Walls', 33)] },
  sides: { sheets: [sheet(ids.sides, 'Left side', 34)] },
};

// ---- the manifest ----
const pascal = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const action = (request: string, aggregate: string, states?: readonly string[]): ScreenActionModel => ({
  request,
  label: `command.${pascal(request)}`,
  aggregate,
  kind: 'change',
  ...(states ? { states } : {}),
});
const screen = (path: string, aggregate: string, actions: ScreenActionModel[], list?: string): ScreenModel => ({
  name: `${pascal(path)}Screen`,
  route: `/${path}`,
  title: `screen.${path}`,
  reads: [
    ...(list ? [{ kind: 'list' as const, request: list, aggregate, route: `/${path}` }] : []),
    {
      kind: 'view',
      request: `${aggregate.charAt(0).toLowerCase()}${aggregate.slice(1)}Details`,
      aggregate,
      route: `/${path}/:id`,
    },
  ],
  actions,
  navigation: { hidden: false },
});
const screens = [
  screen(
    'cameras',
    'Camera',
    [action('placeCamera', 'Camera', ['Hung']), action('takeCameraOff', 'Camera')],
    'cameras',
  ),
  screen('rooms', 'Room', [action('drawRoom', 'Room')]),
  screen('buildings', 'Building', [action('drawBuilding', 'Building')]),
  screen('trailers', 'Trailer', [
    action('placeDamage', 'Trailer'),
    action('takeDamageOff', 'Trailer'),
    action('reportDamage', 'Trailer'),
    action('repairDamage', 'Trailer'),
  ]),
  screen('models', 'TrailerModel', []),
];
const reads: Record<string, ReadModel> = {
  cameras: {
    kind: 'list',
    aggregate: 'Camera',
    columns: [
      'name',
      'state',
      'room',
      'roomBuilding',
      'place',
      { name: 'placeOf', hidden: true },
      { name: 'placeSheet', hidden: true },
    ],
    references: { room: 'Room', roomBuilding: 'Building' },
    places: { place: 'Camera.place' },
  },
  rooms: { kind: 'list', aggregate: 'Room', columns: ['name'] },
  buildings: { kind: 'list', aggregate: 'Building', columns: ['name'] },
  cameraDetails: { kind: 'view', aggregate: 'Camera', title: 'name', places: { place: 'Camera.place' } },
  roomDetails: {
    kind: 'view',
    aggregate: 'Room',
    title: 'name',
    related: [
      {
        request: 'cameras',
        column: 'room',
        label: 'related.RoomDetails.Cameras',
        plan: { place: 'place', on: 0, things: ['room', 'roomBuilding'], put: 'placeCamera', takeOff: 'takeCameraOff' },
      },
    ],
  },
  buildingDetails: {
    kind: 'view',
    aggregate: 'Building',
    title: 'name',
    related: [
      {
        request: 'cameras',
        column: 'roomBuilding',
        label: 'related.BuildingDetails.Cameras',
        plan: { place: 'place', on: 1, things: ['room', 'roomBuilding'], put: 'placeCamera', takeOff: 'takeCameraOff' },
      },
    ],
  },
  trailerDetails: {
    kind: 'view',
    aggregate: 'Trailer',
    title: 'plate',
    places: { 'damages.place': 'Trailer.damages.place' },
    rowActions: [{ request: 'repairDamage', field: 'damages', fill: { damage: 'id' } }],
    entries: [
      {
        field: 'damages',
        label: 'entries.TrailerDetails.damages',
        plan: {
          place: 'place',
          on: 0,
          things: ['id'],
          name: 'what',
          put: 'placeDamage',
          takeOff: 'takeDamageOff',
          entry: 'damage',
        },
      },
    ],
  },
  trailerModelDetails: { kind: 'view', aggregate: 'TrailerModel', title: 'name' },
};
export const app: ScreenAppModel = {
  screens,
  reads,
  pickers: {
    Camera: { list: 'cameras', label: 'name' },
    Room: { list: 'rooms', label: 'name' },
    Building: { list: 'buildings', label: 'name' },
  },
  hints: {},
  errorFields: {},
  plans: {
    places: {
      'Camera.place': [
        {
          aggregate: 'Room',
          kind: 'Room',
          at: [{ field: 'room', views: ['cameraDetails'] }],
          sheets: { aggregate: 'Room', field: 'plan', at: [], views: ['roomDetails'] },
        },
        {
          aggregate: 'Building',
          kind: 'Building',
          at: [
            { field: 'room', views: ['cameraDetails'] },
            { field: 'building', views: ['roomDetails'] },
          ],
          sheets: { aggregate: 'Building', field: 'plan', at: [], views: ['buildingDetails'] },
        },
      ],
      'Trailer.damages.place': [
        {
          aggregate: 'Trailer',
          at: [],
          sheets: {
            aggregate: 'TrailerModel',
            field: 'drawings',
            at: [{ field: 'model', views: ['trailerDetails'] }],
            views: ['trailerModelDetails'],
          },
        },
      ],
    },
    inputs: {
      placeCamera: { place: { place: 'Camera.place' } },
      placeDamage: { place: { place: 'Trailer.damages.place', entry: 'damage' } },
      reportDamage: { place: { place: 'Trailer.damages.place' } },
      drawRoom: { plan: { aggregate: 'Room', field: 'plan', max: 2 } },
      drawBuilding: { plan: { aggregate: 'Building', field: 'plan', max: 50 } },
    },
  },
  navigation: () => screens,
  actions: (s) => s.actions,
  // a role is what somebody may not do here, so that a test says only what it is about
  may: (request, roles) => !roles.includes(request),
};

// ---- the client as it is generated ----
const text: FieldShape = { type: 'text' };
const place: FieldShape = { type: 'place', nullable: true };
const id = (aggregate: string): FieldShape => ({ type: 'id', id: aggregate });
const uuidOf: FieldShape = { type: 'uuid' };
const param = (name: string, aggregate: string) => ({ [name]: id(aggregate) });
const view = (aggregate: string, fields: Record<string, FieldShape>): ReadShape => ({
  kind: 'view',
  params: param('id', aggregate),
  fields: { id: id(aggregate), ...fields },
});
const list = (fields: Record<string, FieldShape>, filters: Record<string, FieldShape> = {}): ReadShape => ({
  kind: 'list',
  params: {},
  fields: { id: uuidOf, ...fields },
  filters,
});
const change = (name: string, aggregate: string, fields: Record<string, FieldShape>) => ({
  kind: 'change',
  params: param(name, aggregate),
  fields,
});
const ask =
  (path: string) =>
  ({ id: of }: { id: string }) => ({ path: `/${path}/${of}`, subject: of });
const rows = (path: string) => (query: Record<string, never>) => ({ path: `/${path}`, query });
export const api: ScreenApi = {
  requests: {
    cameras: rows('cameras'),
    rooms: rows('rooms'),
    buildings: rows('buildings'),
    cameraDetails: ask('cameras'),
    roomDetails: ask('rooms'),
    buildingDetails: ask('buildings'),
    trailerDetails: ask('trailers'),
    trailerModelDetails: ask('models'),
    placeCamera: ({ camera, ...body }: { camera: string }) => ({
      method: 'PUT',
      path: `/cameras/${camera}/place`,
      body,
    }),
    takeCameraOff: ({ camera }: { camera: string }) => ({ method: 'DELETE', path: `/cameras/${camera}/place` }),
    drawRoom: ({ room, ...body }: { room: string }) => ({ method: 'PUT', path: `/rooms/${room}/plan`, body }),
    drawBuilding: ({ building, ...body }: { building: string }) => ({
      method: 'PUT',
      path: `/buildings/${building}/plan`,
      body,
    }),
    placeDamage: ({ trailer, ...body }: { trailer: string }) => ({
      method: 'PUT',
      path: `/trailers/${trailer}/damage-place`,
      body,
    }),
    takeDamageOff: ({ trailer, ...body }: { trailer: string }) => ({
      method: 'DELETE',
      path: `/trailers/${trailer}/damage-place`,
      body,
    }),
    repairDamage: ({ trailer, ...body }: { trailer: string }) => ({
      method: 'POST',
      path: `/trailers/${trailer}/repairs`,
      body,
    }),
    reportDamage: ({ trailer, ...body }: { trailer: string }) => ({
      method: 'POST',
      path: `/trailers/${trailer}/damages`,
      body,
    }),
  },
  rules: {},
  shapes: {
    enums: {},
    changes: {
      placeCamera: change('camera', 'Camera', { place: { type: 'place' } }),
      takeCameraOff: change('camera', 'Camera', {}),
      drawRoom: change('room', 'Room', { plan: { type: 'plan' } }),
      drawBuilding: change('building', 'Building', { plan: { type: 'plan' } }),
      placeDamage: change('trailer', 'Trailer', { damage: uuidOf, place: { type: 'place' } }),
      takeDamageOff: change('trailer', 'Trailer', { damage: uuidOf }),
      repairDamage: change('trailer', 'Trailer', { damage: uuidOf }),
      reportDamage: change('trailer', 'Trailer', { what: text, place }),
    },
    reads: {
      cameras: list(
        { name: text, state: text, room: uuidOf, roomBuilding: uuidOf, place, placeOf: uuidOf, placeSheet: uuidOf },
        { room: uuidOf, roomBuilding: { type: 'list', of: uuidOf }, placeOf: uuidOf, placeSheet: uuidOf },
      ),
      rooms: list({ name: text }),
      buildings: list({ name: text }),
      cameraDetails: view('Camera', { name: text, state: text, room: id('Room'), place }),
      roomDetails: view('Room', { name: text, building: id('Building'), plan: { type: 'plan', nullable: true } }),
      buildingDetails: view('Building', { name: text, plan: { type: 'plan', nullable: true } }),
      trailerDetails: view('Trailer', {
        plate: text,
        model: id('TrailerModel'),
        damages: { type: 'list', of: { type: 'record', record: 'Damage', fields: { id: uuidOf, what: text, place } } },
      }),
      trailerModelDetails: view('TrailerModel', { name: text, drawings: { type: 'plan', nullable: true } }),
    },
  },
};
export const texts = {
  'related.RoomDetails.Cameras': 'Cameras',
  'related.BuildingDetails.Cameras': 'Cameras of the building',
  'entries.TrailerDetails.damages': 'Damages',
  'field.Room.plan': 'Plan',
  'field.Building.plan': 'Floor plans',
  'field.Camera.place': 'Place',
  'field.PlaceCamera.place': 'Place',
  'field.TrailerModel.drawings': 'Drawings',
  'field.DrawRoom.plan': 'Plan',
  'field.DrawBuilding.plan': 'Plan',
  'command.PlaceCamera': 'Place camera',
  'command.TakeCameraOff': 'Take camera off',
  'command.DrawRoom': 'Change plan',
  'command.DrawBuilding': 'Change plan',
  'command.ReportDamage': 'Report damage',
  'command.RepairDamage': 'Repair damage',
  'command.PlaceDamage': 'Place damage',
  'command.TakeDamageOff': 'Take damage off',
  'state.Camera.Hung': 'In use',
  'state.Camera.Broken': 'Out of order',
};

// ---- the server ----
export interface Camera {
  id: string;
  name: string;
  state: string;
  room: string;
  place: PlaceOnPlan | null;
}
const on = (kind: string, of: string, sheetId: string, x = 2500, y = 1000): PlaceOnPlan => ({
  of,
  kind,
  sheet: sheetId,
  x,
  y,
});
/** A camera in the room for each way to stand on a plan, and one that has left the room. */
export function world() {
  const camera = (
    key: 'door' | 'hall' | 'lobby' | 'lost',
    name: string,
    where: PlaceOnPlan | null,
    room = ids.room,
  ) => ({
    id: ids[key],
    name,
    state: key === 'hall' ? 'Broken' : 'Hung',
    room,
    place: where,
  });
  return {
    buildings: [{ id: ids.building, name: 'Building 2', plan: plans.building as PlanSheets | null }],
    rooms: [
      { id: ids.room, name: 'Room 12', building: ids.building, plan: plans.room as PlanSheets | null },
      { id: ids.other, name: 'Room 13', building: ids.building, plan: null as PlanSheets | null },
    ],
    cameras: [
      camera('door', 'Camera door', on('Room', ids.room, ids.walls)),
      camera('hall', 'Camera hall', on('Building', ids.building, ids.ground)),
      camera('lobby', 'Camera lobby', null),
      camera('lost', 'Camera lost', on('Room', ids.room, ids.walls, 7000), ids.other),
    ] as Camera[],
    models: [{ id: ids.model, name: 'Flatbed', drawings: plans.sides as PlanSheets | null }],
    trailers: [
      {
        id: ids.trailer,
        plate: 'B-TR 5',
        model: ids.model,
        damages: [
          {
            id: ids.dent,
            what: 'Dent',
            place: { of: ids.trailer, sheet: ids.sides, x: 3000, y: 1500 } as PlaceOnPlan | null,
          },
          { id: ids.lamp, what: 'Broken lamp', place: null as PlaceOnPlan | null },
        ],
      },
    ],
  };
}
type World = ReturnType<typeof world>;

/** The client over such a world. `versions`: of each record by its id, 1 if it isn't there. */
export function siteClient(data: World = world()) {
  const versions: Record<string, number> = {};
  const changes: (ChangeRequest & { readonly version?: number | undefined })[] = [];
  const asked: string[] = [];
  const listeners = new Set<() => void>();
  const state = {
    /** Answers a change in the place of the server. */
    refuse: undefined as Result<unknown> | undefined,
    /** What a read answers in the place of a record or a list, by its path. */
    fail: {} as Record<string, number | undefined>,
    /** The most rows of a page. */
    page: 200,
  };
  const ok = (value: unknown, version?: number): Result<unknown> =>
    ({
      ok: true,
      value: structuredClone(value),
      status: 200,
      replayed: false,
      stale: false,
      notModified: false,
      version,
    }) as Result<unknown>;
  const no = (status: number, code: string): Result<unknown> =>
    ({ ok: false, status, violation: { kind: 'error', code, details: {} } }) as unknown as Result<unknown>;
  const read = (path: string, query: Record<string, unknown> = {}): Result<unknown> => {
    const [, kind, of] = path.split('/') as [string, keyof World, string | undefined];
    const failed = state.fail[path];
    if (failed !== undefined) return no(failed, failed === 403 ? 'Forbidden' : 'File.NotFound');
    if (of !== undefined) {
      const one = (data[kind] as { id: string }[]).find((r) => r.id === of);
      return one ? ok(one, versions[of] ?? 1) : no(404, 'NotFound');
    }
    const { limit: _, after, count: _c, sort: _s, ...filters } = query;
    const all = (data[kind] as Record<string, unknown>[])
      .map((r) =>
        kind === 'cameras'
          ? {
              ...r,
              roomBuilding: data.rooms.find((o) => o.id === r['room'])?.building,
              placeOf: (r['place'] as PlaceOnPlan | null)?.of ?? null,
            }
          : r,
      )
      .filter((r) => Object.entries(filters).every(([k, v]) => [v].flat().includes((r as Record<string, unknown>)[k])));
    const from = Number(after ?? 0);
    const next = from + state.page;
    return ok({ items: all.slice(from, next), next: next < all.length ? String(next) : null });
  };
  const client: TarolClient = {
    read: <T>(path: string, o?: ReadOptions) => {
      const filters = Object.entries(o?.query ?? {}).filter(
        ([k, v]) => !['limit', 'count', 'after'].includes(k) && v != null,
      );
      asked.push(path + (filters.length > 0 ? `?${filters.map(([k, v]) => `${k}=${String(v)}`).join('&')}` : ''));
      return Promise.resolve(read(path, o?.query) as Result<T>);
    },
    change<T>(r: ChangeRequest, o?: ChangeOptions) {
      changes.push({ ...r, version: o?.expectedVersion });
      if (state.refuse) return Promise.resolve(state.refuse as Result<T>);
      const [, kind, of = '', what] = r.path.split('/') as [string, keyof World, string, string];
      if (o?.expectedVersion !== undefined && o.expectedVersion !== (versions[of] ?? 1))
        return Promise.resolve(no(409, 'Stream.VersionConflict') as Result<T>);
      versions[of] = (versions[of] ?? 1) + 1;
      const one = (data[kind] as { id: string }[]).find((x) => x.id === of);
      const body = (r.body ?? {}) as { damage?: string; place?: PlaceOnPlan };
      if (what === 'damage-place') {
        const damage = data.trailers[0]?.damages.find((d) => d.id === body.damage);
        if (damage) damage.place = body.place ?? null;
      } else if (what === 'damages')
        data.trailers[0]?.damages.push({ id: uuid(99), what: 'New', place: null, ...body });
      else if (one) Object.assign(one, r.method === 'DELETE' ? { place: null } : body);
      for (const l of listeners) l();
      return Promise.resolve(ok(undefined) as Result<T>);
    },
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: (l) => {
      const f = () => {
        l({ method: 'POST', path: '/' });
      };
      listeners.add(f);
      return () => listeners.delete(f);
    },
    position: null,
  };
  return { client, data, versions, changes, asked, state };
}
