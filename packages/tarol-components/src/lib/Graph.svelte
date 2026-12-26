<!--
  @component
  A directed graph in layers from left to right (`graphLayout`): a box per node with a snippet for its content, an arrow
  per edge from `source` to `target` (its width from `weight`), a cycle's back arrow routed below the boxes. A box is a
  link (`href`), a button (`onselect`) or plain; the boxes are in the tab order by layer, then row. Hovering or focusing a
  box marks its arrows. The arrows are repeated as a list below the picture. Zoom buttons, and dragging the background
  (or scrolling) pans. Needs a ThemeRoot (texts).
-->
<script module lang="ts">
  import type { Snippet } from 'svelte';
  import type { GraphEdge } from './graph-layout.js';

  /** The props of Graph over nodes of type `N` and edges of type `E`. */
  export interface GraphProps<N, E extends GraphEdge> {
    /** The nodes, in their tie order (e.g. sorted by name): the layout keeps it where nothing else decides. */
    nodes: readonly N[];
    /** The edges: an arrow from `source` to `target` (node keys). Self-loops and unknown keys are not drawn. */
    edges: readonly E[];
    /** A stable, unique key per node: what `source` and `target` name. */
    nodeKey: (node: N) => string;
    /** The node's name: the box's text without a `node` snippet, and the name in the list of arrows. */
    label: (node: N) => string;
    /** The name of the picture (the app's own, translated). */
    caption: string;
    /** Renders a box's content (phrasing content: it may sit in a link or a button). Default: `label`. */
    node?: Snippet<[N]> | undefined;
    /** The box links here (an `<a>`). */
    href?: ((node: N) => string | undefined) | undefined;
    /** The box is a button that calls this (when it has no `href`). */
    onselect?: ((node: N) => void) | undefined;
    /** The text of an arrow: its tooltip and its entry in the list (e.g. the links it stands for). */
    edgeLabel?: ((edge: E) => string) | undefined;
    /** The arrow's weight: its width is `1 + weight / 2`, from 1 to 4 px. Default 1. */
    weight?: ((edge: E) => number) | undefined;
    /** Draws the box with a dashed border on a muted background (e.g. a retired system). */
    dimmed?: ((node: N) => boolean) | undefined;
    /** The width of every box in pixels. Default 210. */
    nodeWidth?: number | undefined;
    /** The height of every box in pixels. Default 84. */
    nodeHeight?: number | undefined;
    /** The zoom factor, 0.25 to 2 (bindable). Default 1. */
    zoom?: number | undefined;
  }
</script>

<script lang="ts" generics="N, E extends GraphEdge">
  import { Button, getMessages } from '@clorat/tarol-design';
  import { tick } from 'svelte';
  import { graphEdgePath, graphLayout } from './graph-layout.js';

  let {
    nodes,
    edges,
    nodeKey,
    label,
    caption,
    node,
    href,
    onselect,
    edgeLabel,
    weight,
    dimmed,
    nodeWidth = 210,
    nodeHeight = 84,
    zoom = $bindable(1),
  }: GraphProps<N, E> = $props();
  const t = getMessages();
  const id = $props.id();

  const byKey = $derived(new Map(nodes.map((n) => [nodeKey(n), n])));
  const placed = $derived(graphLayout([...byKey.keys()], edges, { nodeWidth, nodeHeight }));
  const name = (key: string): string => {
    const n = byKey.get(key);
    return n === undefined ? key : label(n);
  };
  const edgeText = (e: E): string => {
    const text = t('ui.graphEdge', { source: name(e.source), target: name(e.target) });
    const extra = edgeLabel?.(e);
    return extra ? `${text}: ${extra}` : text;
  };
  const width = (e: E): number => Math.min(4, Math.max(1, 1 + (weight?.(e) ?? 1) / 2));
  // the box hovered or focused: its arrows are marked
  let active = $state<string | null>(null);

  let viewport = $state<HTMLDivElement>();
  async function zoomTo(next: number): Promise<void> {
    const z = Math.min(2, Math.max(0.25, Math.round(next * 100) / 100));
    const v = viewport;
    if (!v || z === zoom) return;
    // keep the middle of the view in the middle
    const cx = (v.scrollLeft + v.clientWidth / 2) / zoom;
    const cy = (v.scrollTop + v.clientHeight / 2) / zoom;
    zoom = z;
    await tick();
    v.scrollLeft = cx * z - v.clientWidth / 2;
    v.scrollTop = cy * z - v.clientHeight / 2;
  }
  // rounded down, so the picture never overflows the view
  const fit = (): Promise<void> =>
    zoomTo(viewport ? Math.min(1, Math.floor((viewport.clientWidth / placed.width) * 100) / 100) : 1);

  // dragging the background with a mouse pans; touch scrolls natively, the boxes keep their clicks
  let drag: { x: number; y: number; left: number; top: number } | null = null;
  function down(e: PointerEvent): void {
    const v = viewport;
    if (!v || e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('.t-graph-node')) return;
    drag = { x: e.clientX, y: e.clientY, left: v.scrollLeft, top: v.scrollTop };
    v.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent): void {
    if (!drag || !viewport) return;
    viewport.scrollLeft = drag.left - (e.clientX - drag.x);
    viewport.scrollTop = drag.top - (e.clientY - drag.y);
  }
  const up = (): void => {
    drag = null;
  };
</script>

{#snippet content(n: N)}
  {#if node}{@render node(n)}{:else}{label(n)}{/if}
{/snippet}

<figure class="t-graph" aria-label={caption}>
  <div class="t-graph-tools">
    <Button variant="secondary" onclick={() => zoomTo(zoom / 1.25)} disabled={zoom <= 0.25}>{t('ui.zoomOut')}</Button>
    <Button variant="secondary" onclick={() => zoomTo(zoom * 1.25)} disabled={zoom >= 2}>{t('ui.zoomIn')}</Button>
    <Button variant="secondary" onclick={fit}>{t('ui.zoomFit')}</Button>
    <output class="t-graph-zoom" for="{id}-viewport">{Math.round(zoom * 100)} %</output>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region without links or buttons in it must be focusable to scroll with the keyboard: axe scrollable-region-focusable) -->
  <div
    id="{id}-viewport"
    class="t-graph-viewport"
    bind:this={viewport}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    tabindex={href || onselect ? undefined : 0}
    role={href || onselect ? undefined : 'region'}
    aria-label={href || onselect ? undefined : caption}
  >
    <div class="t-graph-canvas" style:width="{placed.width * zoom}px" style:height="{placed.height * zoom}px">
      <div
        class="t-graph-world"
        style:width="{placed.width}px"
        style:height="{placed.height}px"
        style:transform="scale({zoom})"
      >
        <svg
          width={placed.width}
          height={placed.height}
          viewBox="0 0 {placed.width} {placed.height}"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="{id}-arrow"
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="10"
              markerHeight="10"
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
            </marker>
          </defs>
          {#each placed.edges as p (p.index)}
            {const e = $derived(edges[p.index])}
            {#if e}<path
                class={[
                  't-graph-edge',
                  { 't-graph-edge-active': active !== null && (p.source === active || p.target === active) },
                ]}
                data-edge="{p.source}>{p.target}"
                d={graphEdgePath(p)}
                stroke-width={width(e)}
                marker-end="url(#{id}-arrow)"
              >
                <title>{edgeText(e)}</title>
              </path>{/if}
          {/each}
        </svg>
        {#each placed.nodes as p (p.key)}
          {const n = $derived(byKey.get(p.key))}
          {const link = $derived(n === undefined ? undefined : href?.(n))}
          {const style = $derived(
            `left: ${String(p.x)}px; top: ${String(p.y)}px; width: ${String(nodeWidth)}px; height: ${String(nodeHeight)}px`,
          )}
          {#if n === undefined}
            <!-- not reached: every placed key is a node's -->
          {:else if link !== undefined}
            <a
              class={['t-graph-node', { 't-graph-node-dimmed': dimmed?.(n) }]}
              href={link}
              {style}
              onpointerenter={() => (active = p.key)}
              onpointerleave={() => (active = null)}
              onfocus={() => (active = p.key)}
              onblur={() => (active = null)}
            >
              {@render content(n)}
            </a>
          {:else if onselect}
            <button
              type="button"
              class={['t-graph-node', { 't-graph-node-dimmed': dimmed?.(n) }]}
              {style}
              onclick={() => {
                onselect(n);
              }}
              onpointerenter={() => (active = p.key)}
              onpointerleave={() => (active = null)}
              onfocus={() => (active = p.key)}
              onblur={() => (active = null)}
            >
              {@render content(n)}
            </button>
          {:else}
            <!-- svelte-ignore a11y_no_static_element_interactions (the pointer only marks the box's arrows, a visual aid; the arrows are also listed below) -->
            <div
              class={['t-graph-node', { 't-graph-node-dimmed': dimmed?.(n) }]}
              {style}
              onpointerenter={() => (active = p.key)}
              onpointerleave={() => (active = null)}
            >
              {@render content(n)}
            </div>
          {/if}
        {/each}
      </div>
    </div>
  </div>
  <details class="t-graph-list">
    <summary>{t('ui.graphEdges')}</summary>
    <ul>
      {#each edges as e, i (i)}
        {#if byKey.has(e.source) && byKey.has(e.target)}
          <li>{edgeText(e)}</li>
        {/if}
      {/each}
    </ul>
  </details>
</figure>

<style>
  .t-graph {
    margin: 0;
  }
  .t-graph-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    margin-block-end: var(--t-space-2);
  }
  .t-graph-zoom {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
    font-variant-numeric: tabular-nums;
  }
  .t-graph-viewport {
    overflow: auto;
    max-height: 80vh;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg-subtle);
    cursor: grab;
  }
  .t-graph-canvas {
    position: relative;
  }
  .t-graph-world {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    transform-origin: 0 0;
  }
  svg {
    position: absolute;
    inset: 0;
    display: block;
    pointer-events: none;
  }
  .t-graph-edge {
    fill: none;
    stroke: var(--t-color-border-strong);
    pointer-events: visibleStroke;
  }
  .t-graph-edge-active {
    stroke: var(--t-color-accent);
  }
  .t-graph-node {
    position: absolute;
    box-sizing: border-box;
    display: block;
    overflow: hidden;
    margin: 0;
    padding: var(--t-space-2) var(--t-space-3);
    border: 1.5px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
    text-align: start;
    text-decoration: none;
    cursor: default;
  }
  a.t-graph-node,
  button.t-graph-node {
    cursor: pointer;
  }
  .t-graph-node:hover,
  .t-graph-node:focus-visible {
    border-color: var(--t-color-accent);
    box-shadow: inset 0 0 0 1px var(--t-color-accent);
  }
  .t-graph-node-dimmed {
    border-style: dashed;
    background: var(--t-color-bg-muted);
  }
  .t-graph-list {
    margin-block-start: var(--t-space-2);
  }
</style>
