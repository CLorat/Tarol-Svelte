---
name: tarol-graph
description: >-
  Use when drawing a directed graph in a Tarol app: a system map, a landscape, a process or a dependency tree as boxes
  and arrows. Covers Graph, GraphProps, GraphEdge, graphLayout and graphEdgePath from @clorat/tarol-components. Do not
  hand-write a layered layout or an SVG of boxes, add a layout library for it, or draw a graph without the list of its
  arrows.
---

# tarol-graph

## Rules

1. `Graph` needs a `ThemeRoot` (from `@clorat/tarol-design`) above it for its texts, and
   `import '@clorat/tarol-design/tokens.css'` once.
2. Props: `nodes` (any type `N`), `edges` (`E extends GraphEdge`: `{ source, target }` are node **keys**),
   `nodeKey(n)` (stable, unique), `label(n)` (the name: the default box text and the name in the list of arrows) and
   `caption` (the picture's name, the app's own text). An arrow goes from `source` to `target`: from who needs to what
   is needed, from a step to the next.
3. The layout is `graphLayout`: layers left to right by the longest path, a cycle cut where a depth-first walk meets it
   (that edge is drawn back, below the boxes), an edge that skips a layer runs through the gaps, rows ordered by
   barycentre sweeps with the fewest crossings kept. It is deterministic: **the order of `nodes` is the tie order**, so
   sort them (e.g. by name) before passing them; the same input gives the same picture.
4. A box is a link with `href={(n) => …}`, a button with `onselect={(n) => …}`, otherwise plain. Its content is the
   `node` snippet (default `label(n)`) and so its accessible name: put the name first. The snippet sits inside a link or
   a button: phrasing content only (`<strong>`, `<span style="display: block">`), never a link or button inside.
5. Every box has the same size: `nodeWidth` (210) × `nodeHeight` (84) px; the content is clipped. Keep it to two or
   three short lines, or raise both sizes.
6. Arrows: `weight(e)` sets the width (`1 + weight / 2`, 1 to 4 px; e.g. the number of links an edge stands for),
   `edgeLabel(e)` the tooltip and the list text ("Webshop → ERP: …"). Join several edges of one pair yourself: only the
   first edge per (source, target) is drawn; self-loops and edges to unknown keys are not drawn (an unknown key is not
   listed either).
7. `dimmed(n)` draws a dashed box on a muted background (a retired system, a planned step).
8. The arrows are repeated in a `<details>` list below the picture ("The arrows as a list"): screen readers and copying
   use it; do not add your own. The boxes are in the tab order by layer, then row; hovering or focusing a box marks its
   arrows.
9. Size: the picture scrolls in a bordered viewport (at most 80vh high); Zoom out, Zoom in and Fit (25 % to 200 %,
   `bind:zoom`); a mouse drag on the background pans, touch scrolls. Do not wrap it in another scrolling element.
10. Your own drawing: `graphLayout(keys, edges, { nodeWidth, nodeHeight, gapX, gapY, padding, sweeps })` returns
   `nodes` (`key`, `layer`, `row`, `x`, `y`, in reading order), `edges` (`points`, `back`, `index` into your edges),
   `width`, `height`, `layers`, `rows`, `crossings`; `graphEdgePath(edge)` is its SVG path. It throws on a duplicate key.

## Example

```svelte
<script lang="ts">
  import { Graph, type GraphEdge } from '@clorat/tarol-components';

  interface System {
    id: string;
    name: string;
    owner: string;
    retired: boolean;
  }
  interface Need extends GraphEdge {
    links: string[];
  }
  const { systems, needs }: { systems: System[]; needs: Need[] } = $props();
  const sorted = $derived([...systems].sort((a, b) => a.name.localeCompare(b.name)));
</script>

<Graph
  caption="System map"
  nodes={sorted}
  edges={needs}
  nodeKey={(s: System) => s.id}
  label={(s: System) => s.name}
  href={(s: System) => `#/systems/${s.id}`}
  edgeLabel={(e: Need) => e.links.join(', ')}
  weight={(e: Need) => e.links.length}
  dimmed={(s: System) => s.retired}
>
  {#snippet node(s: System)}
    <strong style="display: block">{s.name}</strong>
    <span style="display: block">{s.owner}</span>
  {/snippet}
</Graph>
```

## Common mistakes

| Mistake | What happens |
|---|---|
| edges as `{ from, to }` | svelte-check: `Type '{ from: string; to: string; }' does not satisfy the constraint 'GraphEdge'` … `missing the following properties from type 'GraphEdge': source, target` |
| `source`/`target` hold names, not `nodeKey` values | the arrows are missing from the picture and the list, without an error |
| two nodes with the same `nodeKey` | `Error: graphLayout: duplicate key "…"` |
| no `ThemeRoot` above | the buttons and the list's summary read `ui.zoomOut`, `ui.zoomIn`, `ui.zoomFit`, `ui.graphEdges` (the message ids) |
| nodes in an unstable order (a `Set` filled by a live update) | the rows jump between renders: sort the nodes |
| a `<div>` or `<p>` in the `node` snippet of a linked box | invalid content of a link or button; use `<span style="display: block">` |
| ESLint `no-unsafe-*` on `s` in the snippet or a callback | typescript-eslint cannot infer a generic component's types: annotate `(s: System)` (svelte-check infers them) |
| several arrows for one pair (one per link) | only the first is drawn: join them into one edge and give `weight` |

## Notes

No layout library: `graphLayout` is about 2.3 KB gzip (elkjs 0.12.2 is 481 KB). It lays out tens of nodes in about a
millisecond; a 500-node chain with 2,000 edges takes under a second. Boxes of different sizes, edge labels on the
picture and orthogonal routing are not supported.
