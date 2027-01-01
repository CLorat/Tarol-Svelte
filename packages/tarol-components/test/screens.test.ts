// The screen model's pure functions over the real generated files of Tarol-Language's rentals example (apps/screens):
// tarol-codegen's `shapes` and Tarol-Language's `app`. Field kinds, the input a form starts with and sends, routes, and
// what a role sees.
import { describe, expect, it } from 'vitest';
import { shapes } from '../../../apps/screens/src/rentals/api.js';
import { en } from '../../../apps/screens/src/rentals/messages.js';
import { app } from '../../../apps/screens/src/rentals/screens.js';
import {
  asQuery,
  blankRecord,
  changeActions,
  cleanInput,
  createActions,
  detailRoute,
  fieldKind,
  findingPasses,
  findingText,
  formatDuration,
  formatValue,
  hashPath,
  idParam,
  initialInput,
  matchRoute,
  mergeFindings,
  referencedAggregates,
  routesOf,
  sortOf,
  targetOf,
  withPlace,
  type ChangeShape,
  type FieldShape,
} from '../src/lib/screens.js';
import { planGroups } from '../src/lib/plan-groups.js';
import { placeWord, placeWords } from '../src/lib/place-words.js';
import { placingDe, placingEn, plansDe, plansEn } from '../src/lib/plans/index.js';
import { app as sites } from './fixtures/plan-model.js';

const change = (name: keyof typeof shapes.changes) => shapes.changes[name];
const field = (c: keyof typeof shapes.changes, f: string): FieldShape =>
  (change(c).fields as Record<string, FieldShape>)[f]!;
const screen = (name: string) => app.screens.find((s) => s.name === name)!;
const t = (id: string) => id;

describe('fieldKind', () => {
  it('chooses the input from the request body schema', () => {
    expect(fieldKind(field('startRental', 'bike'))).toBe('text');
    expect(fieldKind(field('startRental', 'note'), 'multiline')).toBe('textarea');
    expect(fieldKind(field('startRental', 'bike'), 'scan')).toBe('scan');
    expect(fieldKind({ type: 'formatted' })).toBe('formatted');
    // a client from before the type was known: the model's hint says it
    expect(fieldKind({ type: 'unknown' }, 'formatted')).toBe('formatted');
    expect(fieldKind(field('issueInvoice', 'amount'))).toBe('number');
    expect(fieldKind(field('countRide', 'day'))).toBe('date');
    expect(fieldKind(field('reportDamage', 'kind'))).toBe('select');
    expect(fieldKind(field('takeAccessories', 'accessories'))).toBe('texts');
    expect(fieldKind({ type: 'boolean' })).toBe('checkbox');
    expect(fieldKind({ type: 'datetime' })).toBe('datetime');
    expect(fieldKind({ type: 'list', of: { type: 'enum', enum: 'DamageKind' } })).toBe('choices');
  });

  it('picks a reference from a list when the aggregate has one, else asks for the id as text', () => {
    expect(fieldKind(field('issueInvoice', 'rental'))).toBe('reference');
    expect(fieldKind(field('issueInvoice', 'rental'), undefined, false)).toBe('text');
    expect(fieldKind({ type: 'list', of: { type: 'id', id: 'Rental' } })).toBe('references');
    expect(fieldKind({ type: 'list', of: { type: 'id', id: 'Rental' } }, undefined, false)).toBe('unsupported');
  });

  it("edits a record member by member, a list of records row by row (S-7); a record without members is the app's", () => {
    expect(fieldKind(field('countRide', 'at'))).toBe('record');
    expect(fieldKind({ type: 'list', of: { type: 'record', fields: {} } })).toBe('records');
    expect(fieldKind({ type: 'record' })).toBe('unsupported');
    expect(fieldKind({ type: 'list', of: { type: 'record' } })).toBe('unsupported');
  });
});

describe('the input of a form', () => {
  it('starts from the view where the names match, else empty', () => {
    const settings = { id: 'x', overdueAfter: '1.00:00:00', damageWindow: '00:30:00' };
    expect(initialInput(change('changeRentalSettings'), settings)).toEqual({
      overdueAfter: '1.00:00:00',
      damageWindow: '00:30:00',
    });
    expect(initialInput(change('startRental'), undefined)).toEqual({ bike: null, note: null });
    expect(initialInput(change('takeAccessories'), undefined)).toEqual({ accessories: [] });
  });

  it('copies a list from a reactive view (a proxy, which structuredClone refuses)', () => {
    const accessories = ['Helmet'];
    const input = initialInput(change('takeAccessories'), { accessories: new Proxy(accessories, {}) });
    expect(input).toEqual({ accessories: ['Helmet'] });
    expect(input['accessories']).not.toBe(accessories);
  });

  it('sends an empty optional text as null and keeps an empty required text for the backend to refuse', () => {
    expect(cleanInput(change('startRental'), { bike: 'B-1', note: '  ' })).toEqual({ bike: 'B-1', note: null });
    expect(cleanInput(change('startRental'), { bike: '', note: null })).toEqual({ bike: '', note: null });
  });

  it('sends an empty optional text inside a record, and inside each of a list, as null too', () => {
    const line: FieldShape = {
      type: 'record',
      fields: { sku: { type: 'text' }, note: { type: 'text', nullable: true }, tag: { type: 'text', optional: true } },
    };
    const shape: ChangeShape = {
      kind: 'creation',
      params: {},
      fields: { first: line, lines: { type: 'list', of: line }, texts: { type: 'list', of: { type: 'text' } } },
    };
    const typed = { sku: '', note: '', tag: ' ' };
    const sent = { sku: '', note: null };
    expect(cleanInput(shape, { first: typed, lines: [typed, { ...typed, sku: 'A' }], texts: ['a', ''] })).toEqual({
      first: sent,
      lines: [sent, { ...sent, sku: 'A' }],
      texts: ['a', ''],
    });
    expect(typed.note).toBe(''); // the form's own input stays as typed
  });

  it('finds the path value that names the aggregate', () => {
    expect(idParam(change('reportDamage'), 'Rental')).toBe('rental');
    expect(idParam(change('settleInvoice'), 'Invoice')).toBe('invoice');
    expect(idParam(change('startRental'), 'Rental')).toBeUndefined();
  });
});

describe('routes', () => {
  it('has a route per list and per view, the static ones first', () => {
    const routes = routesOf(app.screens).map((r) => r.pattern);
    // the station shows the rental's details too: its own detail route, so its navigation stays marked
    expect(routes).toEqual([
      '/rentals',
      '/station',
      '/invoices',
      '/settings',
      '/rentals/:id',
      '/station/:id',
      '/invoices/:id',
    ]);
  });

  it('matches a path and decodes its id', () => {
    expect(matchRoute('/rentals/:id', '/rentals/a%2Fb')).toEqual({ id: 'a/b' });
    expect(matchRoute('/rentals/:id', '/rentals')).toBeUndefined();
    expect(matchRoute('/rentals', '/station')).toBeUndefined();
    expect(hashPath('#/invoices/1')).toBe('/invoices/1');
    expect(hashPath('')).toBe('/');
    expect(hashPath('#/docs/app/rentals/1', '/docs/app')).toBe('/rentals/1');
    expect(hashPath('#/docs/app', '/docs/app')).toBe('/');
    expect(hashPath('#/docs/apps/rentals', '/docs/app')).toBe('/');
  });

  it('links a record to the detail of a screen the caller may open', () => {
    const rider = app.navigation(['rider']);
    expect(detailRoute(app, rider, 'Rental', 'r 1')).toBe('/rentals/r%201');
    // no screen the rider opens shows invoices: the link goes to the screen that does (the server decides)
    expect(detailRoute(app, rider, 'Invoice', 'i1')).toBe('/invoices/i1');
    expect(detailRoute(app, rider, 'BikeDay', 'b1')).toBeUndefined();
  });
});

describe('what a role sees', () => {
  it('hides the screens and actions the roles may not use', () => {
    expect(app.navigation(['rider']).map((s) => s.name)).toEqual(['MyRentalsScreen', 'StationScreen']);
    expect(app.navigation(['staff']).map((s) => s.name)).toEqual([
      'MyRentalsScreen',
      'StationScreen',
      'InvoicesScreen',
      'SettingsScreen',
    ]);
    expect(app.navigation([])).toEqual([]);
    expect(app.actions(screen('InvoicesScreen'), ['rider'])).toEqual([]);
  });

  it('offers the creating actions on the list and the changing ones on the detail', () => {
    const mine = screen('MyRentalsScreen');
    const [list, view] = [mine.reads[0], mine.reads[1]!];
    const rider = app.actions(mine, ['rider']);
    expect(createActions(mine, list, rider).map((a) => a.request)).toEqual(['startRental']);
    expect(changeActions(view, rider).map((a) => a.request)).toEqual(['returnBike', 'reportDamage']);
    // staff may not start a rental (only riders may)
    expect(createActions(mine, list, app.actions(mine, ['staff']))).toEqual([]);
  });

  it('offers on a detail what can be called in the state, and everything where the state is not known', () => {
    const view = screen('MyRentalsScreen').reads[1]!;
    const action = (request: string, states?: readonly string[]) =>
      ({ request, label: '', aggregate: 'Rental', kind: 'change', ...(states ? { states } : {}) }) as const;
    const all = [action('note'), action('returnBike', ['Active', 'Overdue']), action('reopen', ['Returned'])];
    const offered = (state?: unknown): string[] => changeActions(view, all, state).map((a) => a.request);
    expect(offered('Overdue')).toEqual(['note', 'returnBike']);
    expect(offered('Returned')).toEqual(['note', 'reopen']);
    expect(offered('Lost')).toEqual(['note']);
    for (const unknown of [undefined, null]) expect(offered(unknown)).toEqual(['note', 'returnBike', 'reopen']);
    expect(changeActions(view, [action('never', [])], 'Active')).toEqual([]);
  });
});

describe('values', () => {
  it('shows enum labels, nothing, references by name and sortable columns', () => {
    const state: FieldShape = { type: 'enum', enum: 'RentalState' };
    expect(formatValue('Active', state, en, t)).toBe('Active');
    expect(formatValue('Flat', { type: 'enum', enum: 'DamageKind' }, en, t)).toBe('Flat tyre');
    expect(formatValue(null, state, en, t)).toBe('—');
    expect(formatValue(true, { type: 'boolean' }, en, t)).toBe('ui.yes');
    expect(formatValue('r1', { type: 'id', id: 'Rental' }, en, t, () => 'B-1')).toBe('B-1');
    expect(formatValue('r1', { type: 'id', id: 'Rental' }, en, t)).toBe('r1');
    expect(sortOf(shapes.reads.stationRentals, 'startedAt')).toBe('StartedAt');
    expect(sortOf(shapes.reads.stationRentals, 'bike')).toBeUndefined();
  });
});

describe("the app's locale and notation (S-13)", () => {
  it("writes numbers, dates and instants in the given locale, not the browser's", () => {
    const de = { locale: 'de' };
    expect(formatValue(1234.5, { type: 'number' }, en, t, undefined, de)).toBe('1.234,5');
    expect(formatValue('2026-12-07', { type: 'date' }, en, t, undefined, de)).toBe('7.12.2026');
    expect(formatValue('2026-12-07', { type: 'date' }, en, t, undefined, { locale: 'en-US' })).toBe('12/7/2026');
    const at = '2026-12-07T10:50:00Z';
    expect(formatValue(at, { type: 'datetime' }, en, t, undefined, { locale: 'en-US' })).toBe(
      new Date(at).toLocaleString('en-US'),
    );
    expect(formatValue('not a date', { type: 'date' }, en, t, undefined, de)).toBe('not a date');
  });

  it("takes the app's notation: a written-out date, 24-hour time", () => {
    const format = {
      locale: 'en',
      notation: {
        date: { dateStyle: 'long' },
        dateTime: { dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23', timeZone: 'UTC' },
      },
    } as const;
    expect(formatValue('2026-12-07', { type: 'date' }, en, t, undefined, format)).toBe('December 7, 2026');
    expect(formatValue('2026-12-07T13:05:00Z', { type: 'datetime' }, en, t, undefined, format)).toBe(
      'December 7, 2026 at 13:05',
    );
    expect(
      formatValue('2026-12-07', { type: 'date' }, en, t, undefined, { locale: 'en-GB', notation: format.notation }),
    ).toBe('7 December 2026');
  });

  it('writes a duration in words: its two largest units from the first that is not zero', () => {
    expect(formatDuration('01:10:00', 'en')).toBe('1 hr 10 min');
    expect(formatDuration('01:10:30.5', 'en')).toBe('1 hr 10 min');
    expect(formatDuration('2.03:00:00', 'en')).toBe('2 days 3 hr');
    expect(formatDuration('2.00:30:00', 'en')).toBe('2 days');
    expect(formatDuration('00:00:45', 'en')).toBe('45 sec');
    expect(formatDuration('00:00:00', 'en')).toBe('0 min');
    expect(formatDuration('-00:05:00', 'en')).toBe('-5 min');
    expect(formatDuration('01:10:00', 'de')).toBe('1 Std. 10 Min.');
    expect(formatDuration('01:10:00', 'en', 'long')).toBe('1 hour, 10 minutes');
    expect(formatDuration('01:10:00', 'de', 'long')).toBe('1 Stunde, 10 Minuten');
    expect(formatDuration('01:10:00', 'en', 'narrow')).toBe('1h 10m');
    expect(formatDuration('PT1H', 'en')).toBeUndefined();
    // S-18: the app's own unit texts, the number in the locale
    const units = { day: 'd', hour: 'h', minute: 'min', second: 's' };
    expect(formatDuration('01:10:00', 'en-GB', units)).toBe('1 h 10 min');
    expect(formatDuration('2.03:00:00', 'de-DE', units)).toBe('2 d 3 h');
    expect(formatDuration('00:00:00', 'en-GB', units)).toBe('0 min');
    expect(formatDuration('-00:05:00', 'en-GB', units)).toBe('-5 min');
    expect(formatDuration('1234.00:00:00', 'de-DE', units)).toBe('1.234 d');
    const duration: FieldShape = { type: 'duration' };
    expect(formatValue('01:10:00', duration, en, t, undefined, { locale: 'de' })).toBe('1 Std. 10 Min.');
    expect(formatValue('01:10:00', duration, en, t, undefined, { notation: { duration: 'digital' } })).toBe('01:10:00');
    expect(formatValue('01:10:00', duration, en, t, undefined, { notation: { duration: units } })).toBe('1 h 10 min');
    expect(formatValue('soon', duration, en, t)).toBe('soon');
  });

  it("writes a finding's instant in the app's notation", () => {
    const f = { code: 'c', severity: 'Error', aggregate: 'A', id: '1', values: { at: '2026-12-07T13:05:00Z' } };
    expect(
      findingText(f, { 'finding.c': 'since {at}' }, 'en-GB', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'UTC',
      }),
    ).toBe('since 7 December 2026 at 13:05');
  });
});

describe('users (S-15)', () => {
  it('shows a user by the name the app knows, else by the id', () => {
    const user: FieldShape = { type: 'user' };
    const names = { user: (id: string) => (id === 'qa-2' ? 'Quinn Weber' : undefined) };
    expect(formatValue('qa-2', user, en, t, undefined, names)).toBe('Quinn Weber');
    expect(formatValue('qa-9', user, en, t, undefined, names)).toBe('qa-9');
    expect(formatValue('qa-2', user, en, t)).toBe('qa-2');
    expect(formatValue(['qa-2', 'qa-9'], { type: 'list', of: user }, en, t, undefined, names)).toBe(
      'Quinn Weber, qa-9',
    );
    expect(fieldKind(user)).toBe('text');
    expect(fieldKind({ type: 'duration' })).toBe('text');
  });
});

describe('plans and places', () => {
  const { plans, reads } = sites;
  const place = (of: string, kind: string, sheet: string) => ({ of, kind, sheet, x: 1, y: 2 });
  const names = (a: string, id: string) => `${a} ${id}`;
  const shape = withPlace({ type: 'place', nullable: true }, plans!.places['Camera.place'], { s1: 'Walls' });

  it('calls a place what it is on, by its sheet where the page shows that, and never writes its numbers', () => {
    const say = (v: unknown, s: FieldShape = shape) => formatValue(v, s, {}, t, names);
    expect(say(place('r1', 'Room', 's9'))).toBe('Room r1');
    expect(say(place('b1', 'Building', 's9'))).toBe('Building b1');
    expect(say(place('r1', 'Room', 's1'))).toBe('Walls');
    // of a kind that the model doesn't have, or nothing said at all
    expect(say(place('x', 'Ship', 's9'))).toBe('Placed on a plan');
    expect(say(place('r1', 'Room', 's9'), { type: 'place' })).toBe('Placed on a plan');
    expect(say(null)).toBe('Not placed yet');
    expect(
      say(
        {
          sheets: [
            { id: 's1', name: 'Walls' },
            { id: 's2', name: 'Roof' },
          ],
        },
        { type: 'plan' },
      ),
    ).toBe('Walls, Roof');
    expect(say({ sheets: [] }, { type: 'plan' })).toBe('—');
  });

  it('leads to what a place is on, but not to the record that has the place', () => {
    expect(targetOf(place('b1', 'Building', 's9'), shape)).toEqual({ aggregate: 'Building', id: 'b1' });
    const own = withPlace({ type: 'place' }, plans!.places['Trailer.damages.place']);
    expect(targetOf({ of: 't1', sheet: 's', x: 1, y: 2 }, own)).toBeUndefined();
    expect(targetOf('r1', { type: 'id', id: 'Room' })).toEqual({ aggregate: 'Room', id: 'r1' });
    expect(referencedAggregates({ a: shape, b: own })).toEqual(['Building', 'Room']);
  });

  it('groups what stands on the same sheets, and only what is shown', () => {
    const everything = () => true;
    const doors = { ...reads['roomDetails']!.related![0]!, request: 'doors', label: 'Doors' };
    const app = {
      ...sites,
      reads: {
        ...reads,
        doors: reads['cameras']!,
        roomDetails: { ...reads['roomDetails']!, related: [...reads['roomDetails']!.related!, doors] },
      },
    };
    expect(
      planGroups(app, 'roomDetails', everything).map((g) => [g.sheets.field, g.sources.map((s) => s.key)]),
    ).toEqual([['plan', ['cameras/room', 'doors/room']]]);
    expect(planGroups(app, 'roomDetails', ({ list }) => list === doors)[0]?.sources.map((s) => s.key)).toEqual([
      'doors/room',
    ]);
    expect(planGroups(app, 'trailerDetails', everything)[0]).toMatchObject({
      sheets: { aggregate: 'TrailerModel', field: 'drawings' },
      sources: [{ key: 'damages', label: ['entries.TrailerDetails.damages', 'field.Trailer.damages'] }],
    });
    const { plans: _, ...silent } = app;
    expect(_).toBeDefined();
    expect(planGroups(silent, 'roomDetails', everything)).toEqual([]);
    expect(
      planGroups({ ...app, plans: { places: { 'Camera.place': 'code' }, inputs: {} } }, 'roomDetails', everything),
    ).toEqual([]);
  });

  it('asks a set filter with a set, as the endpoint reads it', () => {
    const list = { kind: 'list', params: {}, fields: {}, filters: { rooms: { type: 'list' }, room: { type: 'uuid' } } };
    expect(asQuery(list, { rooms: 'r1', room: 'r1', limit: 5 })).toEqual({ rooms: ['r1'], room: 'r1', limit: 5 });
    expect(asQuery(list, { rooms: ['r1', 'r2'] })).toEqual({ rooms: ['r1', 'r2'] });
  });

  it('has the words of the plans themselves', () => {
    for (const [id, [english, german]] of Object.entries(placeWords)) {
      if (id === 'plan.otherSpot') continue; // only a change history says it
      expect([id, english]).toEqual([id, { ...plansEn, ...placingEn }[id]]);
      expect([id, german]).toEqual([id, { ...plansDe, ...placingDe }[id]]);
    }
    const own = Object.assign((id: string) => `own ${id}`, {
      has: (id: string) => id === 'plan.unplaced',
      locale: 'de-AT',
    });
    expect([placeWord(own, 'plan.unplaced'), placeWord(own, 'plan.somewhere')]).toEqual([
      'own plan.unplaced',
      'Auf einem Plan eingezeichnet',
    ]);
  });
});

describe('records and findings', () => {
  const location: FieldShape = {
    type: 'record',
    record: 'Location',
    fields: { station: { type: 'text' }, dock: { type: 'integer' }, owner: { type: 'id', id: 'Rider' } },
  };

  it("names a record's members by the model's texts and its references by their names (S-6)", () => {
    const texts = { 'field.Location.dock': 'Dock' };
    const names = (a: string, id: string) => (a === 'Rider' && id === 'u1' ? 'Ada' : undefined);
    expect(formatValue({ station: 'S', dock: 3, owner: 'u1' }, location, texts, t, names)).toBe(
      `Station: S; Dock: ${(3).toLocaleString()}; Owner: Ada`,
    );
    expect(formatValue({ dock: 3 }, { type: 'record', fields: { dock: { type: 'integer' } } }, texts, t)).toBe(
      'Dock: 3',
    );
  });

  it('finds the references inside records and lists of records, for one read of each picker list', () => {
    expect(
      referencedAggregates({ at: location, many: { type: 'list', of: location }, bike: { type: 'id', id: 'Bike' } }),
    ).toEqual(['Bike', 'Rider']);
  });

  it('starts a new entry with each member empty, and a required record field with its members', () => {
    expect(blankRecord(location)).toEqual({ station: null, dock: null, owner: null });
    expect(initialInput({ kind: 'creation', params: {}, fields: { at: location } }, undefined)).toEqual({
      at: { station: null, dock: null, owner: null },
    });
  });

  it("writes a finding's message with its values, an instant in the locale, the code without a message (S-10)", () => {
    const f = {
      code: 'flow-silent',
      severity: 'Error',
      aggregate: 'Flow',
      id: 'f1',
      values: { reference: 'L-1', last: '2026-12-06T08:20:00Z' },
    };
    const at = new Date('2026-12-06T08:20:00Z').toLocaleString('de', { dateStyle: 'short', timeStyle: 'short' });
    expect(findingText(f, { 'finding.flow-silent': '{reference}: nichts seit {last}.' }, 'de')).toBe(
      `L-1: nichts seit ${at}.`,
    );
    expect(findingText(f, {})).toBe('flow-silent');
  });
});

describe('findings the app computes (Tarol Atlas 18)', () => {
  const f = (severity: string, aggregate: string, code: string, id: string) => ({
    code,
    severity,
    aggregate,
    id,
    values: {},
  });
  it("merges them in the backend's order: severity, aggregate, code, id; leaves out those the backend has", () => {
    const server = [f('Error', 'System', 'a', '2b'), f('Warning', 'Component', 'b', '01')];
    const extra = [
      f('Info', 'Component', 'c', '01'),
      f('Error', 'System', 'a', '1f'),
      f('Error', 'Component', 'z', '09'),
      f('Warning', 'Component', 'b', '01'),
    ];
    expect(mergeFindings(server, extra).map((x) => `${x.severity}/${x.aggregate}/${x.code}/${x.id}`)).toEqual([
      'Error/Component/z/09',
      'Error/System/a/1f',
      'Error/System/a/2b',
      'Warning/Component/b/01',
      'Info/Component/c/01',
    ]);
  });
  it("keeps those that pass the page's filter, as the backend filters", () => {
    const extra = [f('Error', 'System', 'a', '1'), f('Warning', 'System', 'b', '2'), f('Info', 'Vendor', 'a', '3')];
    expect(mergeFindings([], extra, { severity: ['Error', 'Warning'], limit: 200 })).toHaveLength(2);
    expect(mergeFindings([], extra, { code: ['a'], aggregate: 'Vendor' }).map((x) => x.id)).toEqual(['3']);
    expect(findingPasses(f('Error', 'System', 'a', '1'), { id: '1' })).toBe(true);
    expect(findingPasses(f('Error', 'System', 'a', '1'), { id: '2' })).toBe(false);
  });
});
