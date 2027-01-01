<!-- The sheets of a plan, or a place on one, in a detail. ScreenDetail loads it where a view has one. -->
<script lang="ts">
  import { getTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { getScreenContext } from '../screen-context.js';
  import { Kept } from './kept.svelte.js';
  import { isUnknown, plansOf, type Known, type Plans } from './model.js';
  import ScreenPlace from './ScreenPlace.svelte';
  import { sheetsWith, type ScreenPlanField, type ScreenPlans } from './screen-plans.js';
  import SheetPicture from './SheetPicture.svelte';
  import { readPlace, readPlan } from './stored.js';
  import { placingDe, placingEn } from './words-placing.js';
  import { words } from './words.js';

  let {
    value,
    place,
    name,
    field,
    record,
    plans,
  }: {
    value: unknown;
    /** A place, else the sheets. */
    place: boolean;
    /** What the record is called. */
    name: string;
    field: ScreenPlanField;
    /** The record it is shown of. */
    record: Known;
    /** What the app gives. */
    plans: ScreenPlans | undefined;
  } = $props();
  const say = words({ en: placingEn, de: placingDe });
  const plan = $derived(readPlan(value));
  const stands = $derived(readPlace(value));
  const ctx = getScreenContext();
  const { client } = getTarol();
  /** What the model says that the place may be on. */
  const things = $derived.by(() => {
    const key = ctx.app.reads[field.request]?.places?.[field.field];
    const said = key === undefined ? undefined : ctx.app.plans?.places[key];
    return said === 'code' ? undefined : said;
  });
  // a record that is read again is a new object with the same place: that is no new question. But a camera that gets another
  // room keeps its place, and that is then on other plans or on none
  const question = $derived(
    stands &&
      JSON.stringify([
        stands,
        things?.map((o) => record.values?.[o.at[0]?.field ?? o.sheets.at[0]?.field ?? o.sheets.field]),
      ]),
  );
  const ask = $derived.by((): (() => Promise<Plans>) | undefined => {
    const own = plans?.on;
    if (own) return () => own(field).then((all) => ({ plans: all, hidden: false }));
    const all = things;
    return plans && all && (() => plansOf(ctx, client, all, record));
  });
  const on = new Kept(() => (question === undefined || !ask ? undefined : untrack(ask)));
  const whose = $derived(
    record.id === undefined ? undefined : { aggregate: record.aggregate, id: record.id, field: field.field },
  );
</script>

{#if place}
  {const asks = $derived(stands && ask)}
  {#if asks && on.failed}
    {say('plan.failed')}
  {:else if !asks || on.value}
    <ScreenPlace
      place={stands}
      {name}
      plans={on.value && !isUnknown(stands, on.value) ? on.value.plans : undefined}
      picture={plans?.picture ?? (() => '')}
      {say}
    />
  {/if}
{:else if !plan?.sheets.length}
  —
{:else}
  <ol>
    {#each sheetsWith(plan, plans?.picture ?? (() => ''), whose) as s (s.id)}
      <li>
        {#if plans}<div><SheetPicture sheet={s} name={s.name} {say} /></div>{/if}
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
  div {
    block-size: 8rem;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-1);
    overflow: hidden;
  }
</style>
