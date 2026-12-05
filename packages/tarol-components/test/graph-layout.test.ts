import { describe, expect, it } from 'vitest';
import { graphEdgePath, graphLayout, type GraphLayout } from '../src/lib/graph-layout.js';

// the catalogue's example (Tarol Atlas, graph.test.ts): the keys sorted by name, an edge from who needs to what is needed
const keys = ['erp', 'hub', 'dwh', 'shop']; // ERP, Hub, Reporting, Webshop
const edges = [
  { source: 'erp', target: 'hub' },
  { source: 'dwh', target: 'erp' },
  { source: 'shop', target: 'erp' },
  { source: 'shop', target: 'hub' },
];
const at = (g: GraphLayout) => Object.fromEntries(g.nodes.map((n) => [n.key, [n.layer, n.row]]));
const box = (g: GraphLayout, key: string) => g.nodes.find((n) => n.key === key)!;

/** Whether an axis-parallel segment runs through the inside of a box (w × h). */
function hits(a: { x: number; y: number }, b: { x: number; y: number }, n: { x: number; y: number }, w = 210, h = 84) {
  const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return x1 < n.x + w && x2 > n.x && y1 < n.y + h && y2 > n.y;
}

describe('graphLayout', () => {
  it('puts a target right of its source, on the longest path (the catalogue`s example)', () => {
    const g = graphLayout(keys, edges);
    expect(at(g)).toEqual({ dwh: [0, 0], shop: [0, 1], erp: [1, 0], hub: [2, 0] });
    expect([g.layers, g.rows]).toEqual([3, 2]);
    // the reading order: by layer, then row
    expect(g.nodes.map((n) => n.key)).toEqual(['dwh', 'shop', 'erp', 'hub']);
    expect(g.edges.every((e) => !e.back)).toBe(true);
    expect(g.crossings).toBe(0);
    expect([g.width, g.height]).toEqual([24 * 2 + 3 * 210 + 2 * 110, 24 * 2 + 2 * 84 + 36]);
  });

  it('runs an edge that skips a layer through the gap, not under the boxes', () => {
    const g = graphLayout(keys, edges);
    const skip = g.edges.find((e) => e.source === 'shop' && e.target === 'hub')!;
    const erp = box(g, 'erp');
    // source right middle, the skipped layer's entry and exit, target left middle
    expect(skip.points).toHaveLength(4);
    expect(skip.points[1]).toEqual({ x: erp.x, y: erp.y + 84 + 36 });
    expect(skip.points[2]).toEqual({ x: erp.x + 210, y: erp.y + 84 + 36 });
    expect(hits(skip.points[1]!, skip.points[2]!, erp)).toBe(false);
    const ys = String(box(g, 'shop').y + 42);
    const ym = String(erp.y + 120);
    const yh = String(box(g, 'hub').y + 42);
    expect(graphEdgePath(skip)).toBe(
      `M 234 ${ys} C 289 ${ys}, 289 ${ym}, 344 ${ym} L 554 ${ym} C 609 ${ym}, 609 ${yh}, 664 ${yh}`,
    );
  });

  it('cuts a cycle where the walk meets it again and draws that edge back, below the boxes', () => {
    const g = graphLayout(
      ['a', 'b', 'c', 'x', 'y'],
      [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
        { source: 'c', target: 'a' }, // closes the cycle
        { source: 'a', target: 'x' },
        { source: 'x', target: 'y' },
        { source: 'b', target: 'y' },
      ],
    );
    expect(g.nodes.every((n) => n.layer >= 0 && n.layer < g.layers)).toBe(true);
    expect(at(g)).toMatchObject({ a: [0, 0], b: [1, 0], c: [2, 0] });
    const backs = g.edges.filter((e) => e.back);
    expect(backs.map((e) => `${e.source}>${e.target}`)).toEqual(['c>a']);
    const route = backs[0]!.points;
    // from the source's bottom middle to the target's bottom middle, never through a box
    expect(route[0]).toEqual({ x: box(g, 'c').x + 105, y: box(g, 'c').y + 84 });
    expect(route.at(-1)).toEqual({ x: box(g, 'a').x + 105, y: box(g, 'a').y + 84 });
    for (let i = 1; i < route.length; i++)
      for (const n of g.nodes)
        expect(hits(route[i - 1]!, route[i]!, n), `${n.key} at segment ${String(i)}`).toBe(false);
    expect(Math.max(...route.map((p) => p.y))).toBeLessThanOrEqual(g.height);
    expect(graphEdgePath(backs[0]!)).toMatch(/^M [\d.]+ [\d.]+ L .* Q .* L [\d.]+ [\d.]+$/);
  });

  it('a two-node cycle goes forward above and back below', () => {
    const g = graphLayout(
      ['a', 'b'],
      [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'a' },
      ],
    );
    expect(g.edges.map((e) => [e.source, e.back])).toEqual([
      ['a', false],
      ['b', true],
    ]);
    // down from b into the gap below it, left below both, up into a
    expect(g.edges[1]!.points.map((p) => [p.x, p.y])).toEqual([
      [24 + 320 + 105, 24 + 84],
      [24 + 320 + 105, 24 + 84 + 18],
      [24 + 105, 24 + 84 + 18],
      [24 + 105, 24 + 84],
    ]);
  });

  it('orders the rows by barycentre sweeps when the first pass leaves a crossing', () => {
    // the first pass keeps the first layer as given (a, b, c): b → y then crosses c → x
    const crossing = { keys: ['a', 'b', 'c', 'x', 'y'], edges: ['a>x', 'c>x', 'b>y'] };
    const edgesOf = (list: string[]) => list.map((e) => ({ source: e[0]!, target: e[2]! }));
    const first = graphLayout(crossing.keys, edgesOf(crossing.edges), { sweeps: 0 });
    expect(first.crossings).toBe(1);
    expect(first.nodes.map((n) => n.key)).toEqual(['a', 'b', 'c', 'x', 'y']);
    const swept = graphLayout(crossing.keys, edgesOf(crossing.edges));
    expect(swept.crossings).toBe(0);
    expect(swept.nodes.map((n) => n.key)).toEqual(['a', 'c', 'b', 'x', 'y']);
  });

  it('counts crossings through the dummies of long edges', () => {
    // a → d skips layer 1; b → c sits there; the dummy and c share layer 1
    const g = graphLayout(
      ['a', 'b', 'c', 'm', 'd'],
      [
        { source: 'a', target: 'm' },
        { source: 'm', target: 'd' },
        { source: 'b', target: 'c' },
        { source: 'c', target: 'd' },
        { source: 'a', target: 'd' },
      ],
      { sweeps: 0 },
    );
    expect(at(g)).toMatchObject({ a: [0, 0], b: [0, 1], m: [1, 0], c: [1, 1], d: [2, 0] });
    expect(g.crossings).toBe(0);
  });

  it('gives the same layout for the same input, and does not change its input', () => {
    const input = structuredClone(edges);
    const a = graphLayout(keys, edges);
    const b = graphLayout([...keys], structuredClone(edges));
    expect(b).toEqual(a);
    expect(edges).toEqual(input);
  });

  it('keeps the tie order of the keys', () => {
    const g = graphLayout(['b', 'a', 'c'], []);
    expect(g.nodes.map((n) => [n.key, n.layer, n.row])).toEqual([
      ['b', 0, 0],
      ['a', 0, 1],
      ['c', 0, 2],
    ]);
  });

  it('draws no self-loop, no edge to an unknown key, one edge per pair; throws on a duplicate key', () => {
    const g = graphLayout(
      ['a', 'b'],
      [
        { source: 'a', target: 'a' },
        { source: 'a', target: 'zzz' },
        { source: 'a', target: 'b' },
        { source: 'a', target: 'b' },
      ],
    );
    expect(g.edges.map((e) => e.index)).toEqual([2]);
    expect(() => graphLayout(['a', 'a'], [])).toThrow('graphLayout: duplicate key "a"');
  });

  it('lays out nothing', () => {
    expect(graphLayout([], [])).toEqual({
      nodes: [],
      edges: [],
      layers: 0,
      rows: 0,
      width: 48,
      height: 48,
      crossings: 0,
    });
  });

  it('centres each layer against the tallest', () => {
    const g = graphLayout(
      ['a', 'b', 'c'],
      [
        { source: 'a', target: 'c' },
        { source: 'b', target: 'c' },
      ],
    );
    expect(box(g, 'c').y).toBe(24 + (2 * 84 + 36 - 84) / 2);
  });

  it('lays out a large graph in time', () => {
    // 500 nodes in a chain with 1,500 extra edges forward and back: well below a frame budget per thousand
    const n = 500;
    const ks = Array.from({ length: n }, (_, i) => `n${String(i)}`);
    const es = ks.slice(1).map((k, i) => ({ source: ks[i]!, target: k }));
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 1500; i++)
      es.push({ source: ks[Math.floor(random() * n)]!, target: ks[Math.floor(random() * n)]! });
    const started = performance.now();
    const g = graphLayout(ks, es);
    expect(g.nodes).toHaveLength(n);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
