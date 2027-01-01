<!-- The sheets of a plan, or a place on one, in a detail. ScreenDetail loads it where a view has one. -->
<script lang="ts">
  import { Kept } from './kept.svelte.js';
  import ScreenPlace from './ScreenPlace.svelte';
  import type { ScreenPlanField, ScreenPlans } from './screen-plans.js';
  import { readPlace, readPlan } from './stored.js';
  import { placingDe, placingEn } from './words-placing.js';
  import { words } from './words.js';

  let {
    value,
    place,
    name,
    field,
    plans,
  }: {
    value: unknown;
    /** A place, else the sheets. */
    place: boolean;
    /** What the record is called. */
    name: string;
    field: ScreenPlanField;
    /** What the app gives. */
    plans: ScreenPlans | undefined;
  } = $props();
  const say = words({ en: placingEn, de: placingDe });
  const sheets = $derived(readPlan(value)?.sheets ?? []);
  const stands = $derived(readPlace(value));
  // a record that is read again is a new object with the same place: that is no new question
  const where = $derived(stands && JSON.stringify(stands));
  const asks = $derived(where !== undefined && plans?.on !== undefined);
  const on = new Kept(() => (where === undefined ? undefined : plans?.on?.(field)));
</script>

{#if place}
  {#if asks && on.failed}
    {say('plan.failed')}
  {:else if !asks || on.value}
    <ScreenPlace place={stands} {name} plans={on.value} picture={plans?.picture ?? (() => '')} {say} />
  {/if}
{:else if sheets.length === 0}
  —
{:else}
  <ol>
    {#each sheets as s (s.id)}
      <li>
        {#if plans}
          {#await plans.picture(s.picture.small ?? s.picture.id) then src}
            <img {src} alt="" loading="lazy" decoding="async" />
          {:catch}
            <small>{say('plan.noPicture')}</small>
          {/await}
        {/if}
        {s.name}
      </li>
    {/each}
  </ol>
{/if}

<style>
  ol {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    inline-size: min(12rem, 100%);
  }
  small {
    display: block;
  }
  img {
    display: block;
    inline-size: 100%;
    block-size: 8rem;
    object-fit: contain;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-1);
    background: #fff;
  }
</style>
