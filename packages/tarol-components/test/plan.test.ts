import { describe, expect, it } from 'vitest';
import { PanZoom } from '../src/lib/plans/pan-zoom.svelte.js';
import {
  arrange,
  bundle,
  depth,
  fits,
  holding,
  nearest,
  sameFilter,
  worst,
  type PlanItem,
  type PlanSheet,
} from '../src/lib/plans/plan.js';
import { plansDe, plansEn } from '../src/lib/plans/index.js';

const sheets: PlanSheet[] = [
  { id: 'a', name: 'A', src: 'a.png', width: 2000, height: 1000 },
  { id: 'b', name: 'B', src: 'b.png', width: 1000, height: 3000 },
];
const at = (sheet: string, x: number, y: number) => ({ place: { sheet, x, y } });
const groups = (items: PlanItem[]) => Object.fromEntries(arrange(sheets, items).map((r) => [r.item.key, r.group]));

describe('the groups of a plan', () => {
  it('has every entry in one group, with the reason', () => {
    const items: PlanItem[] = [
      { key: 'room', name: 'Room', ...at('a', 100, 100) },
      { key: 'box', name: 'Box in the room', inside: 'room' },
      { key: 'deep', name: 'In the box', inside: 'box', placed: true },
      { key: 'site', name: 'On the site', above: { name: 'Site' } },
      { key: 'there', name: 'On a plan nobody gave', placed: true },
      { key: 'new', name: 'New' },
      { key: 'sheet', name: 'Sheet removed', ...at('cellar', 100, 100) },
      { key: 'beside', name: 'Beside the picture', ...at('a', 100, 5001) },
      { key: 'left', name: 'Left the room', ...at('a', 100, 100), gone: true },
      { key: 'round', name: 'In itself', inside: 'about' },
      { key: 'about', name: 'In the other', inside: 'round' },
    ];
    expect(groups(items)).toEqual({
      room: 'here',
      box: 'inside',
      deep: 'inside',
      site: 'above',
      there: 'above',
      new: 'unplaced',
      sheet: 'gone',
      beside: 'gone',
      left: 'gone',
      round: 'unplaced',
      about: 'unplaced',
    });
    const marks = arrange(sheets, items).filter((r) => r.mark);
    // what has no place of its own is known in every group; `deep` and `there` have one elsewhere
    expect(marks.map((r) => r.item.key)).toEqual(['box', 'new', 'sheet', 'beside', 'left', 'round', 'about']);
  });

  it('takes a spot up to the edges of the picture, which is measured by its width', () => {
    expect(depth(sheets[1]!)).toBe(30_000);
    expect(groups([{ key: 'edge', name: '', ...at('b', 10_000, 30_000) }])).toEqual({ edge: 'here' });
    expect(groups([{ key: 'out', name: '', ...at('b', 10_001, 0) }])).toEqual({ out: 'gone' });
    expect(groups([{ key: 'out', name: '', ...at('b', 0, -1) }])).toEqual({ out: 'gone' });
    expect(groups([{ key: 'nan', name: '', ...at('b', NaN, 0) }])).toEqual({ nan: 'gone' });
  });

  it('refuses a key that is there twice', () => {
    expect(() =>
      arrange(sheets, [
        { key: 'x', name: '' },
        { key: 'x', name: '' },
      ]),
    ).toThrow('PlanView: duplicate key "x"');
  });

  it('refuses a sheet that is there twice', () => {
    expect(() => arrange([...sheets, sheets[0]!], [])).toThrow('PlanView: duplicate sheet "a"');
  });

  it('finds what stands in something in one pass: many in many take no longer', () => {
    let read = 0;
    const inside = (key: string, holder: string) => ({
      item: { key, name: '' },
      group: 'inside' as const,
      get holders() {
        read++;
        return [{ key: holder, name: '' }];
      },
    });
    const all = Array.from({ length: 900 }, (_, i) => inside(String(i), `h${String(i % 300)}`));
    const held = holding(all);
    expect(held.size).toBe(300);
    expect(held.get('h7')?.map((r) => r.item.key)).toEqual(['7', '307', '607']);
    expect(read).toBeLessThan(10 * all.length);
  });

  it('keeps what a switch of every row lets through', () => {
    const [row] = arrange(sheets, [{ key: 'x', name: '', kind: 'door', state: 'due' }]);
    expect(fits(row!, {})).toBe(true);
    expect(fits(row!, { kinds: [], states: [] })).toBe(true);
    expect(fits(row!, { kinds: ['door', 'camera'], states: ['due'], unplaced: true })).toBe(true);
    expect(fits(row!, { kinds: ['camera'] })).toBe(false);
    expect(fits(row!, { kinds: ['camera'], states: ['due'] }, 'kinds')).toBe(true);
  });
});

describe('many pins', () => {
  // the same numbers in every run
  let seed = 7;
  const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;

  it('joins what would touch: no two results are closer, none is lost', () => {
    const spots = Array.from({ length: 1000 }, () => ({ x: random() * 10_000, y: random() * 7000 }));
    for (const distance of [1, 300, 900, 20_000]) {
      const out = bundle(spots, distance);
      expect(out.flat().length).toBe(1000);
      expect(new Set(out.flat()).size).toBe(1000);
      const first = out.map((b) => b[0]!);
      for (const [i, a] of first.entries())
        expect(Math.min(distance, ...first.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)))).toBe(distance);
      for (const b of out) for (const s of b) expect(Math.hypot(s.x - b[0]!.x, s.y - b[0]!.y)).toBeLessThan(distance);
    }
  });

  it('finds the nearest one in a direction, rather straight on than aside', () => {
    const from = { x: 0, y: 0 };
    const all = [
      { x: 30, y: 33, name: 'aside' },
      { x: 60, y: 0, name: 'ahead' },
      { x: -5, y: 0, name: 'behind' },
    ];
    expect(nearest(all, from, [1, 0])?.name).toBe('ahead');
    expect(nearest(all, from, [0, 1])?.name).toBe('aside');
    expect(nearest(all, from, [0, -1])).toBeUndefined();
  });

  it('takes the tone that needs somebody most', () => {
    expect(worst(['success', undefined, 'warning', 'accent'])).toBe('warning');
    expect(worst([])).toBe('muted');
  });
});

describe('moving around', () => {
  const look = () => {
    const l = new PanZoom(
      () => 5000,
      () => 4000,
      () => false,
    );
    [l.width, l.height] = [1032, 532];
    return l;
  };

  it('shows the whole sheet in the middle', () => {
    const l = look();
    expect([l.scale, l.left, l.top]).toEqual([0.1, 16, 16]);
  });

  it('keeps the spot under the pointer while it zooms', () => {
    const l = look();
    const before = l.at(700, 300);
    l.by(3, 700, 300);
    const after = l.at(700, 300);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
    expect(l.zoom).toBe(3);
  });

  it('never leaves the sheet, and zooms no further than twice the pixels or eight times', () => {
    const l = look();
    l.by(0.1);
    expect(l.zoom).toBe(1);
    l.by(1000);
    expect(l.zoom).toBe(8);
    l.pan(-1e6, 1e6);
    expect([l.x, l.y]).toEqual([10_000, 0]);
  });
});

it('says the same in both languages', () => {
  expect(Object.keys(plansDe)).toEqual(Object.keys(plansEn));
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const [id, text] of Object.entries(plansEn)) expect([id, holes(plansDe[id]!)]).toEqual([id, holes(text)]);
});

describe('numbers from outside', () => {
  it('count for the same switches, in any order, and for no others', () => {
    expect(sameFilter(undefined, { kinds: [], unplaced: false })).toBe(true);
    expect(sameFilter({ kinds: ['a', 'b'], states: ['x'] }, { states: ['x'], kinds: ['b', 'a'] })).toBe(true);
    expect(sameFilter({ kinds: ['a'] }, { states: ['a'] })).toBe(false);
    expect(sameFilter({ kinds: ['a'] }, { kinds: ['a'], unplaced: true })).toBe(false);
  });
});
