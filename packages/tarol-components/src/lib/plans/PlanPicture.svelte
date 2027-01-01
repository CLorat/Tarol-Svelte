<!--
  The picture of a sheet: the small one until somebody wants more of it than it has, then the large one over it. It fills the
  element around it. Another sheet needs another one of these: `{#key sheet.id}`.
-->
<script lang="ts">
  import type { PanZoom } from './pan-zoom.svelte.js';
  import { addressOf, pictureOf, picturesHere, type Shows } from './pictures.js';
  import { unit, type PlanSheet } from './plan.js';

  let {
    sheet,
    look,
    shows = $bindable(),
    again = $bindable(),
  }: {
    sheet: PlanSheet;
    look: PanZoom;
    shows: Shows;
    /** Tries again what couldn't be had, the small one first (bindable: it is made here). */
    again: (() => void) | undefined;
  } = $props();
  const pictures = picturesHere();
  let img = $state<HTMLImageElement>();
  let zoomedIn = $state(false);
  let drawn = $state(false);
  /** The pictures that couldn't be had. */
  let broken = $state.raw<readonly unknown[]>([]);
  /** How often each was asked for again. */
  let tries = $state({ small: 0, src: 0 });
  const noSmall = $derived(sheet.small === undefined || broken.includes(pictureOf(sheet, 'small')));
  const noLarge = $derived(broken.includes(pictureOf(sheet, 'src')));
  $effect.pre(() => {
    if (noLarge && noSmall) shows = 'nothing';
    else if (drawn) shows = noLarge ? 'coarse' : 'picture';
    else shows = tries.src > 0 ? 'again' : 'loading';
  });
  // the small picture does until somebody wants more of it than it has
  $effect(() => {
    if (zoomedIn || look.scale === 0) return;
    const small = Math.min(sheet.width, (1600 * sheet.width) / Math.max(sheet.width, sheet.height));
    zoomedIn =
      noSmall || (look.zoom > 1 && look.scale * unit * (img?.ownerDocument.defaultView?.devicePixelRatio ?? 1) > small);
  });
  $effect.pre(() => {
    again = () => {
      if (shows === 'nothing') {
        drawn = zoomedIn = false;
        tries.small++;
      }
      pictures.again(sheet);
      tries.src++;
      broken = [];
    };
  });
</script>

{#if sheet.small !== undefined}
  {#key tries.small}
    <img
      bind:this={img}
      src={addressOf(sheet.small)}
      {@attach pictures.draw(sheet, 'small', true)}
      alt={sheet.name}
      draggable="false"
      decoding="async"
      onload={() => (drawn = true)}
      onerror={() => (broken = [...broken, pictureOf(sheet, 'small')])}
    />
  {/key}
{/if}
{#if zoomedIn && !noLarge}
  {#key tries.src}
    <img
      src={addressOf(sheet.src)}
      {@attach pictures.draw(sheet, 'src', sheet.small === undefined)}
      alt={sheet.small === undefined ? sheet.name : ''}
      draggable="false"
      decoding="async"
      onload={() => (drawn = true)}
      onerror={() => (broken = [...broken, pictureOf(sheet, 'src')])}
    />
  {/key}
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
