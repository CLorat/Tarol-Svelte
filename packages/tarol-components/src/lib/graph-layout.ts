// The layered layout of a directed graph (Sugiyama's frame, small): cycles cut by a depth-first walk, layers by the
// longest path, a dummy item per layer an edge skips (so it runs through the gaps, not under the boxes), rows ordered by
// barycentre sweeps that keep the order with the fewest crossings, then coordinates. Pure and deterministic: the same
// keys and edges in the same order give the same layout.

/** An edge between two node keys: an arrow from `source` to `target` (e.g. from who needs to what is needed). */
export interface GraphEdge {
  /** The key of the node the arrow starts at. */
  readonly source: string;
  /** The key of the node the arrow points to. */
  readonly target: string;
}

/** The sizes of a graph layout, in pixels. */
export interface GraphLayoutOptions {
  /** The width of every box. Default 210. */
  readonly nodeWidth?: number | undefined;
  /** The height of every box. Default 84. */
  readonly nodeHeight?: number | undefined;
  /** The gap between two layers (the arrows run there). Default 110. */
  readonly gapX?: number | undefined;
  /** The gap between two boxes of a layer (an arrow that skips the layer runs there). Default 36. */
  readonly gapY?: number | undefined;
  /** The margin around the picture. Default 24. */
  readonly padding?: number | undefined;
  /** The most down-and-up barycentre sweeps after the first pass. Default 4; 0 keeps the first pass. */
  readonly sweeps?: number | undefined;
}

/** A placed box. */
export interface GraphNodePlace {
  /** The node's key. */
  readonly key: string;
  /** The layer, from the left (0: nothing points to it, or a cycle was cut there). */
  readonly layer: number;
  /** The position in its layer, from the top. */
  readonly row: number;
  /** The left side of the box. */
  readonly x: number;
  /** The top of the box. */
  readonly y: number;
}

/** A placed arrow. */
export interface GraphEdgePlace {
  /** The source's key. */
  readonly source: string;
  /** The target's key. */
  readonly target: string;
  /** The position of the edge in the input. */
  readonly index: number;
  /** The edge goes back (right to left): it closes a cycle and is drawn below the boxes. */
  readonly back: boolean;
  /**
   * The route. Forward: the source's right middle, then for each layer the edge skips the gap point where it enters
   * and leaves that layer, then the target's left middle. Back: corners of a path from the source's bottom middle through
   * the gaps below the boxes to the target's bottom middle. `graphEdgePath` turns it into an SVG path.
   */
  readonly points: readonly { readonly x: number; readonly y: number }[];
}

/** The result of `graphLayout`. */
export interface GraphLayout {
  /** The boxes, by layer, then row: the reading and keyboard order. */
  readonly nodes: readonly GraphNodePlace[];
  /** The drawn edges in input order: no self-loops, no unknown keys, one per (source, target) pair (the first). */
  readonly edges: readonly GraphEdgePlace[];
  /** The number of layers. */
  readonly layers: number;
  /** The most boxes in one layer. */
  readonly rows: number;
  /** The width of the picture. */
  readonly width: number;
  /** The height of the picture (with the back edges below the boxes). */
  readonly height: number;
  /** The crossings of the forward edges between adjacent layers (back edges run below and are not counted). */
  readonly crossings: number;
}

/**
 * Lays out a directed graph in layers from left to right: an edge's target is right of its source, on the longest path.
 * `keys` are the nodes in their tie order (e.g. sorted by name): the first layer keeps it, and so does every tie later.
 * Throws on a duplicate key.
 */
export function graphLayout(
  keys: readonly string[],
  edges: readonly GraphEdge[],
  options: GraphLayoutOptions = {},
): GraphLayout {
  const w = options.nodeWidth ?? 210;
  const h = options.nodeHeight ?? 84;
  const gapX = options.gapX ?? 110;
  const gapY = options.gapY ?? 36;
  const pad = options.padding ?? 24;
  const sweeps = options.sweeps ?? 4;
  const n = keys.length;

  const index = new Map<string, number>();
  keys.forEach((k, i) => {
    if (index.has(k)) throw new Error(`graphLayout: duplicate key "${k}"`);
    index.set(k, i);
  });
  // one edge per pair, in input order; self-loops and unknown keys are not drawn
  const drawn: { s: number; t: number; index: number }[] = [];
  const out: number[][] = keys.map(() => []);
  const seen = new Set<number>();
  const pair = (s: number, t: number): number => s * n + t;
  edges.forEach((e, i) => {
    const s = index.get(e.source);
    const t = index.get(e.target);
    if (s === undefined || t === undefined || s === t || seen.has(pair(s, t))) return;
    seen.add(pair(s, t));
    drawn.push({ s, t, index: i });
    out[s]?.push(t);
  });

  // a depth-first walk in input order: an edge to a node still on the walk closes a cycle and is cut (a back edge);
  // the walk's reverse finishing order is a topological order of the rest
  const state = new Uint8Array(n); // 0 new, 1 walking, 2 done
  const back = new Set<number>();
  const finished: number[] = [];
  for (let root = 0; root < n; root++) {
    if (state[root] !== 0) continue;
    const stack: [number, number][] = [[root, 0]];
    state[root] = 1;
    for (let top = stack.at(-1); top; top = stack.at(-1)) {
      const [v, next] = top;
      const t = out[v]?.[next];
      if (t !== undefined) {
        top[1] = next + 1;
        if (state[t] === 1) back.add(pair(v, t));
        else if (state[t] === 0) {
          state[t] = 1;
          stack.push([t, 0]);
        }
      } else {
        state[v] = 2;
        finished.push(v);
        stack.pop();
      }
    }
  }
  // layers: the longest path over the edges that were not cut
  const layer = new Array<number>(n).fill(0);
  for (const v of finished.toReversed())
    for (const t of out[v] ?? []) if (!back.has(pair(v, t))) layer[t] = Math.max(layer[t] ?? 0, (layer[v] ?? 0) + 1);
  const layers = n === 0 ? 0 : Math.max(...layer) + 1;

  // items: the nodes, then a dummy per layer a forward edge skips; `up`/`down` link items of adjacent layers
  const itemLayer = [...layer];
  const up: number[][] = keys.map(() => []);
  const down: number[][] = keys.map(() => []);
  const chains = new Map<number, number[]>(); // edge index → its dummies, left to right
  for (const e of drawn) {
    if (back.has(pair(e.s, e.t))) continue;
    const chain: number[] = [];
    let previous = e.s;
    for (let l = (layer[e.s] ?? 0) + 1; l < (layer[e.t] ?? 0); l++) {
      const d = itemLayer.length;
      itemLayer.push(l);
      up.push([previous]);
      down.push([]);
      down[previous]?.push(d);
      chain.push(d);
      previous = d;
    }
    down[previous]?.push(e.t);
    up[e.t]?.push(previous);
    chains.set(e.index, chain);
  }

  // the order in each layer: input order (nodes, then dummies) to start
  const order: number[][] = Array.from({ length: layers }, () => []);
  itemLayer.forEach((l, item) => order[l]?.push(item));
  const position = new Array<number>(itemLayer.length).fill(0);
  const place = (l: number): void => order[l]?.forEach((item, i) => (position[item] = i));
  for (let l = 0; l < layers; l++) place(l);
  /** Sorts a layer by the mean position of the neighbours; an item without any goes last (`last`) or stays put. */
  const sortLayer = (l: number, neighbours: number[][], last: boolean): void => {
    const here = order[l] ?? [];
    const centre = new Map<number, number>();
    for (const item of here) {
      const ns = neighbours[item] ?? [];
      centre.set(
        item,
        ns.length === 0
          ? last
            ? Number.MAX_SAFE_INTEGER
            : (position[item] ?? 0)
          : ns.reduce((a, b) => a + (position[b] ?? 0), 0) / ns.length,
      );
    }
    here.sort((a, b) => (centre.get(a) ?? 0) - (centre.get(b) ?? 0) || (position[a] ?? 0) - (position[b] ?? 0));
    place(l);
  };
  const countCrossings = (): number => {
    let total = 0;
    for (let l = 0; l + 1 < layers; l++) total += crossingsBetween(order[l] ?? [], down, position);
    return total;
  };
  // the first pass (left to right, as the catalogue's map did), then sweeps that keep the best order
  for (let l = 1; l < layers; l++) sortLayer(l, up, true);
  let best = countCrossings();
  let bestOrder = order.map((o) => [...o]);
  for (let sweep = 0; sweep < sweeps && best > 0; sweep++) {
    for (let l = 1; l < layers; l++) sortLayer(l, up, false);
    for (let l = layers - 2; l >= 0; l--) sortLayer(l, down, false);
    const c = countCrossings();
    if (c < best) {
      best = c;
      bestOrder = order.map((o) => [...o]);
    }
  }
  bestOrder.forEach((o, l) => {
    order[l] = o;
    place(l);
  });

  // coordinates: a box takes its height, a dummy none, a gap between items; each layer centred on the tallest
  const top = new Array<number>(itemLayer.length).fill(0);
  const tall = order.map(
    (items) => items.reduce((sum, item) => sum + (item < n ? h : 0), 0) + gapY * (items.length - 1),
  );
  const tallest = Math.max(0, ...tall);
  order.forEach((items, l) => {
    let y = pad + (tallest - (tall[l] ?? 0)) / 2;
    for (const item of items) {
      top[item] = y;
      y += (item < n ? h : 0) + gapY;
    }
  });
  const left = (l: number): number => pad + l * (w + gapX);
  const rowOf = new Array<number>(n).fill(0);
  let rows = 0;
  const nodes: GraphNodePlace[] = [];
  order.forEach((items, l) => {
    const boxes = items.filter((item) => item < n);
    rows = Math.max(rows, boxes.length);
    boxes.forEach((item, row) => {
      rowOf[item] = row;
      nodes.push({ key: keys[item] ?? '', layer: l, row, x: left(l), y: top[item] ?? 0 });
    });
  });

  let bottom = pad * 2 + tallest;
  const placed: GraphEdgePlace[] = drawn.map((e) => {
    const ls = layer[e.s] ?? 0;
    const lt = layer[e.t] ?? 0;
    const ys = top[e.s] ?? 0;
    const yt = top[e.t] ?? 0;
    const base = { source: keys[e.s] ?? '', target: keys[e.t] ?? '', index: e.index };
    if (!back.has(pair(e.s, e.t))) {
      const points = [{ x: left(ls) + w, y: ys + h / 2 }];
      for (const d of chains.get(e.index) ?? []) {
        const x = left(itemLayer[d] ?? 0);
        points.push({ x, y: top[d] ?? 0 }, { x: x + w, y: top[d] ?? 0 });
      }
      points.push({ x: left(lt), y: yt + h / 2 });
      return { ...base, back: false, points };
    }
    // back (lt < ls): down into the gap below the source, left into the gap before its layer, down below every box of
    // the layers between, left to the gap after the target's layer, up into the gap below the target, into its bottom
    const belowSource = ys + h + gapY / 2;
    const belowTarget = yt + h + gapY / 2;
    let low = Math.max(belowSource, belowTarget);
    for (let l = lt + 1; l < ls; l++)
      for (const item of order[l] ?? []) low = Math.max(low, (top[item] ?? 0) + (item < n ? h : 0) + gapY / 2);
    bottom = Math.max(bottom, low + gapY / 2);
    const xs = left(ls) + w / 2;
    const xt = left(lt) + w / 2;
    const points = [
      { x: xs, y: ys + h },
      { x: xs, y: belowSource },
      { x: left(ls) - gapX / 2, y: belowSource },
      { x: left(ls) - gapX / 2, y: low },
      { x: left(lt) + w + gapX / 2, y: low },
      { x: left(lt) + w + gapX / 2, y: belowTarget },
      { x: xt, y: belowTarget },
      { x: xt, y: yt + h },
    ];
    return { ...base, back: true, points: withoutRepeats(points) };
  });

  return {
    nodes,
    edges: placed,
    layers,
    rows,
    width: pad * 2 + layers * w + Math.max(0, layers - 1) * gapX,
    height: n === 0 ? pad * 2 : bottom,
    crossings: best,
  };
}

/**
 * The SVG path of a placed edge: a forward edge as curves through the gaps (straight across a layer it skips), ending
 * horizontally at the target's left side; a back edge as lines with rounded corners, ending upwards at the target's bottom.
 */
export function graphEdgePath(edge: GraphEdgePlace): string {
  const p = edge.points;
  const first = p[0];
  if (!first) return '';
  let d = `M ${num(first.x)} ${num(first.y)}`;
  if (!edge.back) {
    // pairs (gap start, gap end) are curves with horizontal ends; between pairs a straight line across a skipped layer
    for (let i = 0; i + 1 < p.length; i += 2) {
      const a = p[i];
      const b = p[i + 1];
      if (!a || !b) break;
      const mid = num((a.x + b.x) / 2);
      if (i > 0) d += ` L ${num(a.x)} ${num(a.y)}`;
      d += ` C ${mid} ${num(a.y)}, ${mid} ${num(b.y)}, ${num(b.x)} ${num(b.y)}`;
    }
    return d;
  }
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1];
    const b = p[i];
    const c = p[i + 1];
    if (!a || !b) break;
    if (!c) {
      d += ` L ${num(b.x)} ${num(b.y)}`;
      break;
    }
    // a corner at b: stop short of it, a quadratic curve round it
    const r = Math.min(8, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const into = toward(b, a, r);
    const outOf = toward(b, c, r);
    d += ` L ${num(into.x)} ${num(into.y)} Q ${num(b.x)} ${num(b.y)}, ${num(outOf.x)} ${num(outOf.y)}`;
  }
  return d;
}

/** The crossings between a layer and the next one: pairs of links whose ends are in opposite order (Fenwick count). */
function crossingsBetween(items: readonly number[], down: readonly number[][], position: readonly number[]): number {
  const links: [number, number][] = [];
  let width = 0;
  for (const item of items)
    for (const t of down[item] ?? []) {
      const p = position[t] ?? 0;
      links.push([position[item] ?? 0, p]);
      width = Math.max(width, p + 1);
    }
  links.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const tree = new Array<number>(width + 1).fill(0);
  let crossings = 0;
  links.forEach(([, p], seenSoFar) => {
    // links already counted that end at or above p do not cross this one
    let atOrAbove = 0;
    for (let i = p + 1; i > 0; i -= i & -i) atOrAbove += tree[i] ?? 0;
    crossings += seenSoFar - atOrAbove;
    for (let i = p + 1; i <= width; i += i & -i) tree[i] = (tree[i] ?? 0) + 1;
  });
  return crossings;
}

function withoutRepeats(points: { x: number; y: number }[]): { x: number; y: number }[] {
  // drops a point equal to the one before, and the middle of three points on one line
  const out: { x: number; y: number }[] = [];
  for (const p of points) {
    const last = out.at(-1);
    const before = out.at(-2);
    if (last?.x === p.x && last.y === p.y) continue;
    if (last && before && ((before.x === last.x && last.x === p.x) || (before.y === last.y && last.y === p.y)))
      out.pop();
    out.push(p);
  }
  return out;
}

function toward(from: { x: number; y: number }, to: { x: number; y: number }, r: number): { x: number; y: number } {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return length === 0
    ? from
    : { x: from.x + ((to.x - from.x) * r) / length, y: from.y + ((to.y - from.y) * r) / length };
}

const num = (v: number): string => String(Math.round(v * 10) / 10);
