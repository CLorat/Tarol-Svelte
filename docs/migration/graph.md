# Step 15: a graph component (Tarol Atlas)

Tarol Atlas's catalogue draws a system map: systems as boxes, an arrow from a system to each system it needs, a box
linking to the system's page. Its layout (`graph.ts`) and SVG (`SystemMap.svelte`) are hand-written, and every
landscape, process or dependency tree needs the same picture. The request is Tarol Atlas's
`catalogue/docs/upstream/tarol-svelte-02-graph.md` (branch `claude/inspiring-newton-c8cinr`; its names are proposals);
the stop-gaps are `catalogue/ui/src/lib/graph.ts`, `graph.test.ts` and `SystemMap.svelte` there **[verified by
reading]**. Labels as in the [philosophy](../architecture/philosophy.md).

## The gaps of the stop-gap, confirmed in its code

| Gap | Where | Fixed by |
|---|---|---|
| An arrow that skips a layer runs under the boxes between (Webshop → Integration Platform crosses CRM) | `SystemMap.svelte` `path()`: one cubic curve from source to target | a dummy item per skipped layer; the edge runs through the gap where the dummy sits (`graph-layout.test.ts` "runs an edge that skips a layer through the gap") |
| One barycentre pass: a crossing caused by the first layer's order stays | `graph.ts`: one loop over the layers | down-and-up sweeps after the first pass, the order with the fewest crossings kept |
| A back edge (cycle) bends below the lower of its two boxes, through boxes below them in other layers | `path()`: `low = max(y1, y2) + gapY` | the route goes through the gaps: below the source, the gap before its layer, below every box of the layers between, up into the target |
| A box's content is SVG `<text>`: no HTML in it, no button form | `SystemMap.svelte` | boxes are HTML over the SVG (link, button or plain) with a snippet |
| A fixed-size SVG in a scrolling div | `SystemMap.svelte` `.canvas` | zoom (buttons, Fit), drag-to-pan |

## Changes (every public API and behaviour change)

### `@clorat/tarol-components`

* `graphLayout(keys, edges, options?)` (new): pure and deterministic. Edges with an unknown key, self-loops and a second
  edge of a (source, target) pair are not drawn; a duplicate key throws `graphLayout: duplicate key "…"`.
  * Cycles: a depth-first walk in key order (targets in edge order); an edge to a node still on the walk is a back edge.
  * Layers: the longest path over the other edges (a node nothing points to is in layer 0).
  * A forward edge that skips layers gets a dummy item in each; it takes no height, only the gap (`gapY`) to its
    neighbours, so the edge runs between two boxes of that layer.
  * Rows: the first pass as the catalogue's (layer 0 in key order; then by the mean row of the items pointing in, items
    without any last, ties in key order); then up to `sweeps` (4) down-and-up barycentre sweeps (an item without
    neighbours keeps its place); the order with the fewest crossings is kept (counted between adjacent layers over the
    forward edges and their dummies, a Fenwick tree per layer pair). It stops at 0 crossings.
  * Coordinates: boxes `nodeWidth` × `nodeHeight` (210 × 84), `gapX` 110, `gapY` 36, `padding` 24 (the catalogue's
    values); each layer centred on the tallest.
  * Result `GraphLayout`: `nodes` (`GraphNodePlace`: `key`, `layer`, `row`, `x`, `y`, ordered by layer, then row),
    `edges` (`GraphEdgePlace`: `source`, `target`, `index` into the input, `back`, `points`), `layers`, `rows`,
    `width`, `height` (grown for back edges), `crossings`.
* `graphEdgePath(edge)` (new): the SVG path: forward as cubic curves with horizontal ends through the gaps, a straight
  line across each skipped layer; back as lines with rounded corners (radius ≤ 8), ending upwards at the target.
* `GraphEdge`, `GraphLayoutOptions`, `GraphLayout`, `GraphNodePlace`, `GraphEdgePlace` (new types).
* `Graph` (new), `GraphProps<N, E extends GraphEdge>` (new): `nodes`, `edges`, `nodeKey`, `label`, `caption`, and
  optional `node` (snippet), `href`, `onselect`, `edgeLabel`, `weight`, `dimmed`, `nodeWidth`, `nodeHeight`, `zoom`
  (bindable).
  * The arrows: an SVG behind the boxes, `aria-hidden`; a marker per instance (`markerUnits="userSpaceOnUse"`, so a
    thick arrow keeps a 10 px head; `fill="context-stroke"`); `stroke-width` `1 + weight / 2` clamped to 1…4 (default
    weight 1: 1.5 px, as the catalogue); a `<title>` "Source → Target: edgeLabel".
  * The boxes: HTML, absolutely placed: `<a href>` with `href(n)`, else `<button type="button">` with `onselect`,
    else a `<div>`; the content is the `node` snippet (default `label(n)`) and so the accessible name. In the DOM by
    layer, then row: the tab order. Hover and focus-visible: the accent border; hovering or focusing a box gives its
    arrows the accent colour. `dimmed(n)`: dashed border, `--t-color-bg-muted`.
  * The list: `<details>` "The arrows as a list" with one `<li>` per edge whose ends exist (self-loops included), in
    input order.
  * Size: the viewport scrolls (`overflow: auto`, at most 80vh, border, `--t-color-bg-subtle`); "Zoom out", "Zoom in"
    (× 1.25 steps, 25 %…200 %), "Fit" (the picture as wide as the view, rounded down, never above 100 %) and the zoom in
    percent (`<output>`); zooming keeps the middle of the view; a mouse drag on the background pans (touch scrolls
    natively; a drag that starts on a box does not pan). Without links or buttons the viewport is focusable
    (`tabindex="0"`, `role="region"`, the caption as name) so the keyboard can scroll it.
* `tarol-graph` skill (new), `skills/tarol-graph/SKILL.md` in the package.

### `@clorat/tarol-design`

* `en`/`de`: `ui.zoomIn`, `ui.zoomOut`, `ui.zoomFit`, `ui.graphEdges`, `ui.graphEdge` (`{source} → {target}`). In
  `en`/`de`, not `uiEn` (TS-34, as the calendar and the list screen), so `Graph` needs a `ThemeRoot` or an app catalogue.

### `apps/docs`

* A catalogue page `#/components/Graph`: six systems, two edges skipping a layer, a cycle, a dimmed box, buttons.

## Decisions

* **Names**: `Graph` (as proposed), `graphLayout` rather than `layout` (the package exports `DetailLayout`; `layout`
  alone says nothing in an app's imports), `graphEdgePath`, `GraphEdge` with `source`/`target` (the catalogue's names),
  `nodeKey`, `href`, `edgeLabel`, `weight` (as proposed), `label` (needed: the list of arrows names the boxes, and
  the default content), `caption` (as `DataTable`), `onselect` (as `Calendar` and `SearchBox`), `dimmed` (the
  catalogue's retired state, generic).
* **Boxes in HTML over an SVG of arrows**, not SVG `<a>` and `<text>`: a snippet can hold any phrasing content and the
  design tokens' text styles, a box can be a real `<button>`, focus-visible is the global outline, and text wraps.
  Zoom is a CSS `scale()` of both layers together.
* **`edges` keep the app's type** (`E extends GraphEdge`): `weight` and `edgeLabel` read the app's own fields (the
  catalogue's `links`) without a mapping.
* **Every box the same size**: the catalogue's boxes are, and a fixed size keeps the layout pure (no measuring of the
  DOM before laying out). Varying sizes are a later change of `graphLayout` (a size per key).
* **No layout library** (as requested): `graphLayout` is 2,299 B gzip; elkjs 0.12.2 (`lib/elk.bundled.js`, what the
  catalogue's main view uses) is 481,319 B gzip, 357,419 B brotli **[verified]**. Not a dependency, nothing to decide in
  `dependencies.md`.
* **Back edges below the boxes**, as the catalogue, but through the gaps; several back edges may share the low line.
* **The zoom buttons always shown**: showing them only when the picture is wider than the view would move the page
  after the first measurement (catalogue e2e CLS ≤ 0.01).
* **Two `svelte-ignore`s with their reason** in `Graph.svelte`: `a11y_no_noninteractive_tabindex` on the viewport (a
  scrolling region with no link or button inside must be focusable to scroll by keyboard: axe
  `scrollable-region-focusable`; it gets `role="region"` and a name then), and `a11y_no_static_element_interactions` on
  a plain box (its pointer handlers only mark the box's arrows; the arrows are listed below).
* Not done: edge labels on the picture (the tooltip and the list carry them), orthogonal routing, layout hints
  ("column first"), a layout direction other than left to right, ctrl+wheel zoom.

## Size **[verified]**

Measured on the compiled bundle (`eng/bundle-svelte.mjs`, incl. CSS, without svelte and `@clorat`), gzip level 9 and
brotli quality 11 (`node:zlib`), and `pnpm size` (size-limit):

| Bundle | gzip / brotli | Budget |
|---|---|---|
| `Graph` (with `graphLayout`, `graphEdgePath`) | 5,510 / 4,853 B | 6 kB gzip, 6 kB brotli (new) |
| `graphLayout` + `graphEdgePath` alone | 2,299 / 2,079 B | — |
| `ListScreen` (unchanged) | 5,422 / 4,745 B | 6 kB |

The budget was shown to work: at 5 kB size-limit fails ("Package size limit has exceeded by 510 B") **[verified]**.

## Timing **[verified]**

`graphLayout` in Node 22 (compiled `dist/graph-layout.js`), the minimum of 7 runs, on a chain of n nodes plus random
edges (both directions, so many cycles and long edges):

| Nodes | Edges | Minimum | Layers | Back edges | Crossings left |
|---|---|---|---|---|---|
| 30 | 69 | 1.3 ms | 30 | 17 | 38 |
| 100 | 299 | 16.6 ms | 100 | 95 | 572 |
| 500 | 1,999 | 799 ms | 500 | 732 | 46,003 |

The 500-node chain is a worst case (500 layers, so every random forward edge gets hundreds of dummies); a landscape of
tens of systems in a few layers takes about a millisecond. The test "lays out a large graph in time" pins the 500-node
case below 5 s.

## Tests **[verified]**

* `graph-layout.test.ts` (12): the catalogue's example (Reporting [0,0], Webshop [0,1], ERP [1,0], Hub [2,0]; 3
  layers, 2 rows; the reading order; width and height); a skipping edge through the gap (its points and SVG path); a
  cycle (one back edge `c>a`, its route touching no box, inside the height); a two-node cycle (forward and back route);
  barycentre sweeps (`sweeps: 0` leaves 1 crossing, the default 0, and the first layer reordered); crossings counted
  through dummies; the same input gives an equal result and the input is unchanged; the tie order of the keys;
  self-loops, unknown keys, duplicates, a duplicate key throws; an empty graph; centring; a 500-node graph in time.
  **Deliberate violations**: without dummies the skipping-edge test fails; without sweeps the sweep test fails; without
  cutting cycles both cycle tests fail.
* `graph.test.ts` (7, Chromium): every node a named link with its `href`, the snippet as the name, 4 arrows (the edge
  to an unknown key not drawn), their widths (1.5, 2.5 for 3 links) and titles, a dimmed box dashed, the boxes' order
  left to right, axe 0; the list of arrows with their labels, axe 0; the tab order Zoom out, Zoom in, Fit, then
  Reporting, Webshop, ERP, Hub, then the list's summary; focusing ERP marks its three arrows, blur clears them;
  `onselect` makes buttons, a click calls it, axe 0; zoom in/out and Fit change the canvas; a mouse drag pans by its
  distance. **Deliberate violations**: boxes in key order instead of layer and row: the tab-order test fails; the list
  without the check of the ends: the list test fails.
* `types.test.ts` (svelte-check): edges `{ from, to }` are an error; an edge type with extra fields feeds `weight`.
* Catalogue e2e (`npx playwright test --project catalogue`): 72 of 72, `Graph` in both themes axe 0 and CLS ≤ 0.01,
  its props table from `GraphProps`.
* The browser tests ran with the container's pre-installed Chromium (the lockfile's Playwright wants build 1255, the
  container has 1243; a local symlink, nothing committed), as in steps 13 and 14.

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
|---|---|---|---|
| tarol-graph | "A system map: each system a box linking to its page, an arrow to each system it needs" | `<Graph nodes edges nodeKey label caption href>`, edges `{ source, target }` with node keys | a hand-written SVG and layout, an SVG without the list of arrows |
| tarol-graph | "Show how many links an arrow stands for and which" | `weight={(e) => e.links.length}`, `edgeLabel={(e) => e.links.join(', ')}` | one edge per link (only the first per pair is drawn) |
| tarol-graph | "Mark retired systems; show name and owner in a box" | `dimmed`, a `node` snippet with `<strong>`/`<span style="display: block">` | a `<div>` or a link inside a linked box |
| tarol-graph | "The picture changes order on every update" | sort `nodes` (the tie order), stable `nodeKey` | nodes from a `Set` in arrival order |
| tarol-graph | "Draw the same layout in our own canvas" | `graphLayout(keys, edges, options)`, `graphEdgePath(edge)` | elkjs or another layout library for a few dozen nodes |
| tarol-graph | "A process with a loop back" | nothing extra: the back edge is drawn below | removing the edge, or a second graph |

## Verification

**[verified]** `pnpm verify` exit 0 (format, build, lint, typecheck, test, size, package checks, API reports, eng tests):
Vitest 34 files passed, 3 skipped; 334 tests passed, 15 skipped (the contract tests: no sample running here
**[unverified against the sample]**); `eng:test` 20 of 20; check-text 0 literal texts. `pnpm api:update` regenerated
`tarol-components.api.md` (tarol-design's report has no message keys, so it is unchanged); run again it reports no
change. `apps/docs` catalogue e2e: 72 of 72. The tarol-graph skill is 5,556 B; the tarol-components skill is unchanged
(8,190 B).
