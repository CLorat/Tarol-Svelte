// The screen model's pure functions over the real generated files of Tarol-Language's rentals example (apps/screens):
// tarol-codegen's `shapes` and Tarol-Language's `app`. Field kinds, the input a form starts with and sends, routes, and
// what a role sees.
import { describe, expect, it } from 'vitest';
import { shapes } from '../../../apps/screens/src/rentals/api.js';
import { en } from '../../../apps/screens/src/rentals/messages.js';
import { app } from '../../../apps/screens/src/rentals/screens.js';
import {
  changeActions,
  cleanInput,
  createActions,
  detailRoute,
  fieldKind,
  formatValue,
  hashPath,
  idParam,
  initialInput,
  matchRoute,
  routesOf,
  sortOf,
  type FieldShape,
} from '../src/lib/screens.js';

const change = (name: keyof typeof shapes.changes) => shapes.changes[name];
const field = (c: keyof typeof shapes.changes, f: string): FieldShape =>
  (change(c).fields as Record<string, FieldShape>)[f]!;
const screen = (name: string) => app.screens.find((s) => s.name === name)!;
const t = (id: string) => id;

describe('fieldKind', () => {
  it('chooses the input from the request body schema', () => {
    expect(fieldKind(field('startRental', 'bike'))).toBe('text');
    expect(fieldKind(field('startRental', 'note'), 'multiline')).toBe('textarea');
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

  it('leaves a record or a list of records to the app', () => {
    expect(fieldKind(field('countRide', 'at'))).toBe('unsupported');
    expect(fieldKind({ type: 'list', of: { type: 'record', fields: {} } })).toBe('unsupported');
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
