// What a server keeps of a plan. The samples are Tarol.Plans' own, unchanged: the page and the server must say the same.
import { describe, expect, it } from 'vitest';
import {
  placeOn,
  placeToDo,
  readPlace,
  readPlan,
  sheetsOf,
  type FetchPicture,
  type PlaceOnPlan,
  type PlanOf,
  type PlanSheet,
  type PlanSheets,
} from '../src/lib/plans/index.js';
import { arrange } from '../src/lib/plans/plan.js';
import forms from './corpus/plans/form.json';
import places from './corpus/plans/place.json';

interface FormCase {
  name: string;
  type: 'plan' | 'place';
  in: string;
  out?: string;
  refused?: boolean;
}
interface PlaceCase {
  name: string;
  place: PlaceOnPlan;
  on: PlanOf[];
  says?: string;
  detail?: string;
}

describe('the stored form', () => {
  // JSON.parse takes the last of two members with one name, so a page can't see that there are two
  const unseen = ['sheets twice', 'x twice'];
  const all = forms.form as FormCase[];
  it('has the two samples that no page can see', () => {
    expect(all.filter((c) => unseen.includes(c.name)).length).toBe(2);
    expect(all.length).toBeGreaterThan(40);
  });
  for (const c of all.filter((x) => !unseen.includes(x.name)))
    it(`${c.type}: ${c.name}`, () => {
      const read = (): unknown => {
        try {
          return (c.type === 'plan' ? readPlan : readPlace)(JSON.parse(c.in));
        } catch (e) {
          if (e instanceof SyntaxError) return undefined;
          throw e;
        }
      };
      // as text: a form compares the member with the server's in the order they stand in
      expect(JSON.stringify(read())).toBe(c.refused ? undefined : c.out);
    });
});

describe('whether a place counts', () => {
  for (const c of places.place as PlaceCase[])
    it(c.name, () => {
      expect(placeToDo(c.place, c.on)).toEqual(
        c.says === undefined ? undefined : { code: c.says, ...(c.detail === undefined ? {} : { detail: c.detail }) },
      );
    });

  it('the plan that is shown says the same about its own places', () => {
    let n = 0;
    for (const c of places.place as PlaceCase[]) {
      const here = c.on.find((o) => o.of === c.place.of && o.kind === c.place.kind);
      if (!here?.plan) continue;
      n++;
      const sheets = sheetsOf(here.plan, (id) => id);
      const [row] = arrange(sheets, [{ key: 'a', name: 'A', ...placeOn(c.place, here, c.on) }]);
      // of a thing with two plans the first one is shown
      const counts = placeToDo(c.place, [here]) ? 'above' : 'here';
      expect([c.name, row?.group]).toEqual([c.name, c.says === undefined ? counts : 'gone']);
    }
    expect(n).toBeGreaterThan(12);
  });
});

describe('what PlanView takes', () => {
  const ids = (n: number) => `0197a000-0000-7000-8000-00000000000${String(n)}`;
  const plan: PlanSheets = {
    sheets: [
      { id: ids(2), name: 'Ground floor', picture: { id: ids(3), width: 5826, height: 4120, small: ids(4) } },
      { id: ids(5), name: 'Roof', picture: { id: ids(6) } },
    ],
  };
  it('has the addresses of the pictures, and a square for one that nobody measured', () => {
    expect(sheetsOf(plan, (id) => `/files/${id}`)).toEqual([
      {
        id: ids(2),
        name: 'Ground floor',
        src: `/files/${ids(3)}`,
        small: `/files/${ids(4)}`,
        width: 5826,
        height: 4120,
      },
      { id: ids(5), name: 'Roof', src: `/files/${ids(6)}`, small: undefined, width: 0, height: 0 },
    ]);
    expect(sheetsOf(null, (id) => id)).toEqual([]);
  });

  it('has addresses that are strings, also in its type, and functions where it is given some', () => {
    let sheets = sheetsOf(plan, (id) => `/files/${id}`);
    expect(sheets[0]?.src.startsWith('/files/')).toBe(true);
    sheets = sheetsOf(plan, (id) => `/other/${id}`);
    sheets = sheets.map((s) => ({ ...s, src: s.src.concat('?v=2') }));
    expect(sheets[0]?.src).toBe(`/other/${ids(3)}?v=2`);
    let fetched: PlanSheet[] = sheetsOf(plan, () => (signal) => Promise.resolve(signal.aborted ? '' : '/files/a'));
    expect(fetched.map((s) => [typeof s.src, s.file])).toEqual([
      ['function', ids(3)],
      ['function', ids(6)],
    ]);
    // one of both, as an application's own function may give
    fetched = sheetsOf(plan, (id): string | FetchPicture => `/files/${id}`);
    expect(fetched[1]?.src).toBe(`/files/${ids(6)}`);
  });

  it('counts the last step that has any of the picture, and no further one', () => {
    const on: PlanOf = {
      of: ids(1),
      plan: { sheets: [{ id: ids(2), name: 'Low', picture: { id: ids(3), width: 300, height: 100 } }] },
    };
    const at = (y: number): PlaceOnPlan => ({ of: on.of, sheet: ids(2), x: 1, y });
    expect(placeToDo(at(3334), [on])).toBeUndefined();
    expect(placeToDo(at(3335), [on])).toEqual({ code: 'Place.OffSheet', detail: '10000x3334' });
  });

  it('says where something stands: here, on another plan, on none any more, or nowhere yet', () => {
    const building: PlanOf = { of: ids(1), kind: 'Building', plan };
    const room: PlanOf = { of: ids(7), kind: 'Room', plan: { sheets: [plan.sheets[1]!] } };
    const at = (on: PlanOf, sheet: string): PlaceOnPlan => ({ of: on.of, kind: on.kind, sheet, x: 1, y: 2 });
    const all = [room, building];
    expect(placeOn(at(building, ids(2)), building, all)).toEqual({ place: { sheet: ids(2), x: 1, y: 2 } });
    expect(placeOn(at(room, ids(5)), building, all)).toEqual({ placed: true });
    // the room has lost that sheet, or the thing stands in another room now
    expect(placeOn(at(room, ids(2)), building, all)).toEqual({ gone: true });
    expect(placeOn({ ...at(room, ids(5)), of: ids(8) }, building, all)).toEqual({ gone: true });
    // the same id of another kind is another thing
    expect(placeOn({ ...at(building, ids(2)), kind: 'Room' }, building, all)).toEqual({ gone: true });
    expect(placeOn(null, building, all)).toEqual({});
    // a building with two plans: what stands on the other one isn't gone from this one
    const network: PlanOf = { ...building, plan: { sheets: [plan.sheets[1]!] } };
    const rooms: PlanOf = { ...building, plan: { sheets: [plan.sheets[0]!] } };
    const both = [rooms, network];
    expect(placeOn(at(building, ids(5)), rooms, both)).toEqual({ placed: true });
    expect(placeOn(at(building, ids(5)), network, both)).toEqual({ place: { sheet: ids(5), x: 1, y: 2 } });
    expect(placeOn(at(building, ids(9)), rooms, both)).toEqual({ place: { sheet: ids(9), x: 1, y: 2 } });
    // without its plan nobody knows which one is shown
    expect(placeOn(at(building, ids(5)), { of: ids(1), kind: 'Building' }, both)).toHaveProperty('place');
  });
});
