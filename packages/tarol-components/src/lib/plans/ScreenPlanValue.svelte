<!-- The sheets of a plan, or a place on one, in a detail. ScreenDetail loads it where a view has one. -->
<script lang="ts">
  import ScreenPlace from './ScreenPlace.svelte';
  import type { ScreenPlanField, ScreenPlans } from './screen-plans.js';
  import { readPlace, readPlan } from './stored.js';
  import { placingDe, placingEn } from './words-placing.js';
  import { words } from './words.js';

  let {
    value,
    place,
    label,
    field,
    plans,
  }: {
    value: unknown;
    /** A place, else the sheets. */
    place: boolean;
    label: string;
    field: ScreenPlanField;
    /** What the app gives. */
    plans: ScreenPlans | undefined;
  } = $props();
  const say = words({ en: placingEn, de: placingDe });
  const sheets = $derived(readPlan(value)?.sheets ?? []);
  const stands = $derived(readPlace(value));
  const on = $derived(stands && plans?.on ? plans.on(field) : undefined);
</script>

{#if place}
  {#await on then given}
    <ScreenPlace place={stands} name={label} plans={given} picture={plans?.picture ?? (() => '')} {say} />
  {:catch}
    {say('plan.failed')}
  {/await}
{:else if sheets.length === 0}
  —
{:else}
  <ol>
    {#each sheets as s (s.id)}
      <li>
        {#if plans}
          {#await plans.picture(s.picture.small ?? s.picture.id) then src}
            <img {src} alt="" loading="lazy" decoding="async" />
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
