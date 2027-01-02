<!-- Where a place is, as far as the app says what it may be on: a piece of the sheet, or why there is none. -->
<script lang="ts">
  import PlanCutout from './PlanCutout.svelte';
  import { sheetsWith, type ScreenPlanOf, type ScreenPlans } from './screen-plans.js';
  import { placeToDo, type PlaceOnPlan } from './stored.js';
  import type { Say } from './words.js';

  let {
    place,
    name,
    plans,
    picture,
    say,
  }: {
    place: PlaceOnPlan | undefined;
    /** What the cutout is called. */
    name: string;
    /** Everything that it may be on; `undefined` if nobody says. */
    plans: readonly ScreenPlanOf[] | undefined;
    picture: ScreenPlans['picture'];
    say: Say;
  } = $props();
  const todo = $derived(place && plans ? placeToDo(place, plans) : undefined);
  const on = $derived(plans?.find((p) => p.of === place?.of && (p.kind ?? undefined) === (place.kind ?? undefined)));
  const named = $derived(place?.sheet);
  const stored = $derived(todo ? undefined : on?.plan?.sheets.find((s) => s.id === named));
  const sheet = $derived(stored && sheetsWith({ sheets: [stored] }, picture, on?.sheets)[0]);
</script>

{#if !place}
  {say('plan.unplaced')}
{:else if !plans}
  {say('plan.somewhere')}
{:else if !on || todo}
  {say('plan.gone')}{#if todo}. {say.code(todo.code)}{/if}
{:else if sheet}
  <PlanCutout {name} {sheet} {place} plan={on.name} href={on.href} />
{/if}
