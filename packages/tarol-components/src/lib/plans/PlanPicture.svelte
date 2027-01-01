<!--
  The picture of a sheet: the small one until somebody wants more of it than it has, then the large one over it. It fills the
  element around it. Another sheet needs another one of these: `{#key sheet.id}`.
-->
<script lang="ts">
  import type { PanZoom } from './pan-zoom.svelte.js';
  import { unit, type PlanSheet } from './plan.js';

  let {
    sheet,
    look,
    shows = $bindable(),
  }: {
    sheet: PlanSheet;
    look: PanZoom;
    /** What is there (bindable): `loading`, `picture`, or `nothing` if none of the two can be had. */
    shows: 'loading' | 'picture' | 'nothing';
  } = $props();
  let img = $state<HTMLImageElement>();
  let zoomedIn = $state(false);
  let drawn = $state(false);
  /** The pictures that couldn't be had. */
  let broken = $state.raw<readonly string[]>([]);
  const noPicture = $derived(broken.includes(sheet.src) && (sheet.small === undefined || broken.includes(sheet.small)));
  $effect.pre(() => {
    shows = noPicture ? 'nothing' : drawn ? 'picture' : 'loading';
  });
  // the small picture does until somebody wants more of it than it has
  $effect(() => {
    if (zoomedIn || look.scale === 0) return;
    const small = Math.min(sheet.width, (1600 * sheet.width) / Math.max(sheet.width, sheet.height));
    zoomedIn =
      sheet.small === undefined ||
      (look.zoom > 1 && look.scale * unit * (img?.ownerDocument.defaultView?.devicePixelRatio ?? 1) > small);
  });
</script>

{#if sheet.small !== undefined}
  <img
    bind:this={img}
    src={sheet.small}
    alt={sheet.name}
    draggable="false"
    decoding="async"
    onload={() => (drawn = true)}
    onerror={() => {
      broken = [...broken, sheet.small ?? ''];
      zoomedIn = true;
    }}
  />
{/if}
{#if zoomedIn && !broken.includes(sheet.src)}
  <img
    src={sheet.src}
    alt={sheet.small === undefined ? sheet.name : ''}
    draggable="false"
    decoding="async"
    onload={() => (drawn = true)}
    onerror={() => (broken = [...broken, sheet.src])}
  />
{/if}

<style>
  img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
  }
</style>
