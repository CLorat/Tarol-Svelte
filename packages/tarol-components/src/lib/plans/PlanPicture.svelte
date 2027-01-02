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
  /** An address that is signed anew is no other picture: the one before stays until that is there. */
  const is = (size: 'small' | 'src'): unknown => (typeof sheet[size] === 'function' ? pictureOf(sheet, size) : size);
  /** The large picture that somebody wanted more of than the small one has, or that stands in for the small one. */
  let wanted = $state.raw<unknown>();
  const large = $derived(wanted === is('src'));
  /** The pictures that are there, and those that couldn't be had. */
  let drawn = $state.raw<readonly unknown[]>([]);
  let broken = $state.raw<readonly unknown[]>([]);
  /** How often each was asked for again, and whether that is still going on. */
  let tries = $state({ small: 0, src: 0 });
  let trying = $state(false);
  const noSmall = $derived(sheet.small === undefined || broken.includes(pictureOf(sheet, 'small')));
  const noLarge = $derived(broken.includes(pictureOf(sheet, 'src')));
  $effect.pre(() => {
    const [some, all] = [drawn.includes(is('small')), drawn.includes(is('src'))];
    if (noLarge && noSmall) shows = 'nothing';
    else if (trying && !all && !(some && (noLarge || !large))) shows = 'again';
    else if (some || all) shows = noLarge ? 'coarse' : 'picture';
    else shows = 'loading';
    if (shows !== 'again') trying = false;
  });
  function came(size: 'small' | 'src'): void {
    drawn = [...drawn, is(size)];
    if (size === 'small' && noSmall) {
      // something else has fetched it: the large one isn't needed in its place any more, and can be had again too
      broken = [];
      wanted = undefined;
    } else broken = broken.filter((key) => key !== pictureOf(sheet, size));
  }
  function failed(size: 'small' | 'src'): void {
    broken = [...broken, pictureOf(sheet, size)];
    drawn = drawn.filter((key) => key !== is(size));
  }
  // the small picture does until somebody wants more of it than it has
  $effect(() => {
    if (large || look.scale === 0) return;
    const small = Math.min(sheet.width, (1600 * sheet.width) / Math.max(sheet.width, sheet.height));
    if (
      noSmall ||
      (look.zoom > 1 && look.scale * unit * (img?.ownerDocument.defaultView?.devicePixelRatio ?? 1) > small)
    )
      wanted = is('src');
  });
  $effect.pre(() => {
    again = () => {
      if (shows === 'nothing') {
        drawn = [];
        wanted = undefined;
        tries.small++;
      }
      pictures.again(sheet);
      tries.src++;
      broken = [];
      trying = true;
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
      onload={() => {
        came('small');
      }}
      onerror={() => {
        failed('small');
      }}
    />
  {/key}
{/if}
{#if large}
  {#key tries.src}
    <img
      src={addressOf(sheet.src)}
      hidden={noLarge}
      {@attach pictures.draw(sheet, 'src', sheet.small === undefined)}
      alt={sheet.small === undefined ? sheet.name : ''}
      draggable="false"
      decoding="async"
      onload={() => {
        came('src');
      }}
      onerror={() => {
        failed('src');
      }}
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
