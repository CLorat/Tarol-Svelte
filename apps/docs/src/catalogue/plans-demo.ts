import type { FetchPicture, PlanItem, PlanKind, PlanSheet, PlanSheets, PlanState } from '@clorat/tarol-components/plans';

/** A drawing as a picture. An application gives the address of a JPEG, PNG or WebP. */
const picture = (width: number, height: number, lines: string, texts: readonly (readonly [number, number, string])[]): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">` +
      `<rect width="100%" height="100%" fill="#fff"/><path d="${lines}" fill="none" stroke="#333" stroke-width="10"/>` +
      `<g font-family="sans-serif" font-size="34" fill="#555">${texts.map(([x, y, t]) => `<text x="${String(x)}" y="${String(y)}">${t}</text>`).join('')}</g></svg>`,
  )}`;

const ground = picture(
  1600,
  1000,
  'M60 60H1540V940H60ZM60 420H620M760 420H1540M620 60V300M620 420V560M620 700V940M1100 420V560M1100 700V940M1100 60V300',
  [
    [90, 110, 'Workshop'],
    [650, 110, 'Store'],
    [1130, 110, 'Office'],
    [90, 480, 'Loading hall'],
    [650, 480, 'Battery room'],
    [1130, 480, 'Server room'],
  ],
);
const first = picture(1600, 1000, 'M60 60H1540V940H60ZM800 60V380M800 520V940M60 500H660M940 500H1540', [
  [90, 110, 'Meeting room'],
  [830, 110, 'Archive'],
  [90, 560, 'Canteen'],
  [830, 560, 'Training'],
]);

export const sheets: PlanSheet[] = [
  { id: 'ground', name: 'Ground floor', src: ground, small: ground, width: 1600, height: 1000 },
  { id: 'first', name: 'First floor', src: first, small: first, width: 1600, height: 1000 },
];
/** As with a server that wants to know who asks: each picture is fetched once somebody sees it. */
const fetched =
  (address: string): FetchPicture =>
  async (signal) =>
    (await fetch(address, { signal })).blob();
export const fetchedSheets: PlanSheet[] = [
  { id: 'ground', name: 'Ground floor', file: 'ground', src: fetched(ground), small: fetched(ground), width: 1600, height: 1000 },
  { id: 'first', name: 'First floor', file: 'first', src: fetched(first), small: fetched(first), width: 1600, height: 1000 },
];
export const kinds: PlanKind[] = [
  { key: 'camera', name: 'Cameras', one: 'Camera', symbol: 'C' },
  { key: 'door', name: 'Doors', one: 'Door', symbol: 'D' },
  { key: 'room', name: 'Rooms', one: 'Room', symbol: 'R' },
];
export const states: PlanState[] = [
  { key: 'due', name: 'Inspection overdue', tone: 'danger' },
  { key: 'soon', name: 'Inspection due soon', tone: 'warning' },
  { key: 'ok', name: 'In order', tone: 'success' },
];
const page = (key: string): string => `#/components/PlanView?entry=${key}`;
const entry = (key: string, name: string, kind: string, state: string | undefined, more: Partial<PlanItem>): PlanItem => ({
  key,
  name,
  kind,
  state,
  href: page(key),
  ...more,
});
export const items: PlanItem[] = [
  entry('c1', 'Camera 1', 'camera', 'ok', { place: { sheet: 'ground', x: 700, y: 700 }, note: 'Above the gate' }),
  entry('c2', 'Camera 2', 'camera', 'due', { place: { sheet: 'ground', x: 4300, y: 900 } }),
  entry('c3', 'Camera 3', 'camera', 'ok', { place: { sheet: 'ground', x: 4500, y: 980 } }),
  entry('c4', 'Camera 4', 'camera', 'ok', { place: { sheet: 'ground', x: 4400, y: 1120 } }),
  entry('d1', 'Door 1', 'door', 'soon', { place: { sheet: 'ground', x: 4300, y: 2620 } }),
  entry('d2', 'Door 2', 'door', 'ok', { place: { sheet: 'ground', x: 6880, y: 3900 } }),
  entry('server', 'Server room', 'room', undefined, {
    place: { sheet: 'ground', x: 8200, y: 4300 },
    plan: '#/components/PlanView',
  }),
  entry('c5', 'Camera 5', 'camera', 'due', { inside: 'server', placed: true }),
  entry('c6', 'Camera 6', 'camera', 'ok', { inside: 'server' }),
  entry('c7', 'Camera 7', 'camera', 'ok', { place: { sheet: 'first', x: 1200, y: 1500 } }),
  entry('d3', 'Door 3', 'door', 'due', { place: { sheet: 'first', x: 5000, y: 2800 } }),
  entry('c8', 'Camera 8', 'camera', 'ok', { above: { name: 'the site', href: '#/components/PlanView' } }),
  entry('d4', 'Door 4', 'door', 'ok', {}),
  entry('c9', 'Camera 9', 'camera', 'ok', { place: { sheet: 'cellar', x: 1000, y: 1000 } }),
];

/** The same plan as a server keeps it: a file is an id, and a sheet has one that never changes. */
export const building: PlanSheets = {
  sheets: [
    { id: '0193f5a0-0000-7000-8000-000000000001', name: 'Ground floor', picture: { id: '0193f5a0-0000-7000-8000-00000000000a', width: 1600, height: 1000 } },
    { id: '0193f5a0-0000-7000-8000-000000000002', name: 'First floor', picture: { id: '0193f5a0-0000-7000-8000-00000000000b', width: 1600, height: 1000 } },
  ],
};
/** Where the files are that the demo's server has. */
export const files: Record<string, string> = {
  '0193f5a0-0000-7000-8000-00000000000a': ground,
  '0193f5a0-0000-7000-8000-00000000000b': first,
};
