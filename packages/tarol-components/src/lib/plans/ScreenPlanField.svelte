<!-- The sheets of a plan, or a place on one, in a command's form. CommandForm loads it where a command takes one. -->
<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import type { Form } from '@clorat/tarol-svelte';
  import type { PlanItem } from './plan.js';
  import PlanSheetsField from './PlanSheetsField.svelte';
  import type { ScreenPlanField, ScreenPlans } from './screen-plans.js';
  import ScreenPlaceField from './ScreenPlaceField.svelte';
  import type { PlanSheets } from './stored.js';

  let {
    form,
    path,
    label,
    place,
    field,
    plans,
    stored,
    nullable,
    required,
    busy = $bindable(false),
  }: {
    form: Form<object, unknown>;
    path: string;
    label: string;
    /** A place, else the sheets. */
    place: boolean;
    field: ScreenPlanField;
    /** What the app gives. */
    plans: ScreenPlans | undefined;
    stored?: (() => unknown) | undefined;
    nullable: boolean;
    required: boolean;
    busy?: boolean;
  } = $props();
  const t = getMessages();
  let items = $state.raw<readonly PlanItem[]>([]);
  // svelte-ignore state_referenced_locally
  if (!place && plans?.items)
    void plans.items(field).then(
      (all) => (items = all),
      // without them it can't be said how many stand there; the sheets can be changed all the same
      () => undefined,
    );
</script>

{#if place && plans?.on}
  <ScreenPlaceField {form} {path} {label} {field} picture={plans.picture} on={plans.on} {nullable} {required} />
{:else if !place && plans?.upload}
  <PlanSheetsField
    {form}
    {path}
    {label}
    {items}
    {nullable}
    {required}
    picture={plans.picture}
    upload={plans.upload}
    stored={stored && (() => stored() as PlanSheets | null | undefined)}
    bind:busy
  />
{:else}
  <p role="note">{t('ui.inputMissing', { name: label })}</p>
{/if}

<style>
  p {
    margin: 0;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
</style>
