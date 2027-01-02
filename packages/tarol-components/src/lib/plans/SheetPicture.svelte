<!-- The small picture of a sheet in a list of them, fetched once it is in view. If it can't be had it says so, with the way to try
  again. It fills the element around it. `around` draws that element, e.g. a link: the way to try again stands beside it then. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { addressOf, pictureOf, picturesHere, sizeOf, type Pictured, type Shows } from './pictures.js';
  import PlanMissing from './PlanMissing.svelte';
  import type { Say } from './words.js';

  let {
    sheet,
    name,
    say,
    around,
    back,
  }: {
    sheet: Pictured;
    name: string;
    say: Say;
    around?: Snippet<[Snippet]>;
    /** What gets the focus once a picture that was asked for again is there. */
    back?: () => HTMLElement | undefined;
  } = $props();
  const pictures = picturesHere();
  const size = $derived(sizeOf(sheet));
  /** The picture that there is, and the one that couldn't be had. */
  let drawn = $state.raw<unknown>();
  let broken = $state.raw<unknown>();
  let tries = $state(0);
  const key = $derived(pictureOf(sheet, size));
  const shows = $derived<Shows>(
    drawn === key || (tries === 0 && broken !== key) ? 'picture' : broken === key ? 'nothing' : 'again',
  );
</script>

{#snippet picture()}{#key tries}
    <img
      class={{ off: shows !== 'picture' }}
      src={addressOf(sheet[size])}
      {@attach pictures.draw(sheet, size, true)}
      alt=""
      loading="lazy"
      decoding="async"
      onload={() => (drawn = key)}
      onerror={() => (broken = key)}
    />
  {/key}{/snippet}
{#if around}{@render around(picture)}{:else}{@render picture()}{/if}
<PlanMissing
  {shows}
  {name}
  {say}
  {back}
  onagain={() => {
    drawn = broken = undefined;
    pictures.again(sheet);
    tries++;
  }}
/>

<style>
  img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
    background: #fff;
  }
  .off {
    block-size: 0;
  }
</style>
