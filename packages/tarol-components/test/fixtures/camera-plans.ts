// Cameras on the plans of buildings, as tarol-codegen and Tarol-Language write them: a building has sheets, a camera a place.
import type { ChangeRequest, Result, TarolClient } from '@clorat/tarol-client';
import type { ScreenApi, ScreenAppModel, ScreenModel } from '../../src/lib/index.js';
import type { PlaceOnPlan, PlanSheets } from '../../src/lib/plans/index.js';

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const ids = {
  building: uuid(1),
  annex: uuid(2),
  camera: uuid(3),
  ground: uuid(11),
  upper: uuid(12),
  barn: uuid(13),
};
export const plan: PlanSheets = {
  sheets: [
    { id: ids.ground, name: 'Ground floor', picture: { id: uuid(21), width: 400, height: 200, small: uuid(22) } },
    { id: ids.upper, name: 'First floor', picture: { id: uuid(23), width: 400, height: 200 } },
  ],
};
export const annex: PlanSheets = {
  sheets: [{ id: ids.barn, name: 'Barn', picture: { id: uuid(31), width: 300, height: 300 } }],
};

const screen = (name: string, view: string, aggregate: string, actions: string[]): ScreenModel => ({
  name: `${name}Screen`,
  route: `/${name.toLowerCase()}`,
  title: `screen.${name}Screen`,
  reads: [{ kind: 'view', request: view, aggregate, route: `/${name.toLowerCase()}/:id` }],
  actions: actions.map((request) => ({
    request,
    label: `command.${request.charAt(0).toUpperCase()}${request.slice(1)}`,
    aggregate,
    kind: 'change',
  })),
  navigation: { hidden: false },
});
const screens = [
  screen('Cameras', 'cameraDetails', 'Camera', ['placeCamera', 'fixCamera']),
  screen('Buildings', 'buildingDetails', 'Building', ['drawBuilding']),
];
export const app: ScreenAppModel = {
  screens,
  reads: {
    cameraDetails: { kind: 'view', aggregate: 'Camera', title: 'name' },
    buildingDetails: { kind: 'view', aggregate: 'Building', title: 'name' },
  },
  pickers: {},
  hints: {},
  errorFields: {},
  navigation: () => screens,
  actions: (s) => s.actions,
};
const param = (aggregate: string) => ({ id: { type: 'id', id: aggregate } }) as const;
const build =
  (path: string, name: string) =>
  ({ id, ...body }: { id: string }) => ({ method: 'POST', path: `/${path}/${id}/${name}`, body });
export const api: ScreenApi = {
  requests: {
    cameraDetails: ({ id }: { id: string }) => ({ path: `/cameras/${id}`, subject: id, stream: 'Camera' }),
    buildingDetails: ({ id }: { id: string }) => ({ path: `/buildings/${id}`, subject: id, stream: 'Building' }),
    placeCamera: build('cameras', 'place'),
    fixCamera: build('cameras', 'fix'),
    drawBuilding: build('buildings', 'plan'),
  },
  rules: { fixCamera: { place: [{ rule: 'Required', code: 'Required' }] } },
  shapes: {
    enums: {},
    changes: {
      placeCamera: { kind: 'change', params: param('Camera'), fields: { place: { type: 'place', nullable: true } } },
      fixCamera: { kind: 'change', params: param('Camera'), fields: { place: { type: 'place' } } },
      drawBuilding: { kind: 'change', params: param('Building'), fields: { plan: { type: 'plan' } } },
    },
    reads: {
      cameraDetails: {
        kind: 'view',
        params: param('Camera'),
        fields: { name: { type: 'text' }, place: { type: 'place', nullable: true } },
      },
      buildingDetails: {
        kind: 'view',
        params: param('Building'),
        fields: { name: { type: 'text' }, plan: { type: 'plan' } },
      },
    },
  },
};
export const texts = {
  'command.PlaceCamera': 'Place camera',
  'command.FixCamera': 'Fix camera',
  'command.DrawBuilding': 'Change plan',
  'field.PlaceCamera.place': 'Place',
  'field.FixCamera.place': 'Place',
  'field.DrawBuilding.plan': 'Plan',
};

const ok = (value: unknown): Result<unknown> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
  version: 2,
});
/** One camera and one building in memory. */
export function planClient(place: PlaceOnPlan | null) {
  const camera: { id: string; name: string; place: PlaceOnPlan | null } = { id: ids.camera, name: 'Camera 1', place };
  const building = { id: ids.building, name: 'Building 2', plan };
  const changes: ChangeRequest[] = [];
  const listeners = new Set<() => void>();
  const state = { answer: undefined as Result<unknown> | undefined };
  const client: TarolClient = {
    read: <T>(path: string) => Promise.resolve(ok({ ...(path.startsWith('/cam') ? camera : building) }) as Result<T>),
    change<T>(r: ChangeRequest) {
      changes.push(r);
      if (state.answer) return Promise.resolve(state.answer as Result<T>);
      Object.assign(r.path.startsWith('/cam') ? camera : building, r.body);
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
  return { client, changes, state, camera, building };
}
