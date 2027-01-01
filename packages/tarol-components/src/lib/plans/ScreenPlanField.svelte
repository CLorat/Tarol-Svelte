<!-- The sheets of a plan, or a place on one, in a command's form. CommandForm loads it where a command takes one. -->
<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import type { Sending } from '@clorat/tarol-richtext/editor';
  import { at, getTarol, type Form } from '@clorat/tarol-svelte';
  import { getScreenContext } from '../screen-context.js';
  import { plansOf, standingOn, type Known, type Plans, type Row } from './model.js';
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
    record,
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
    /** The record as it is saved, if there is one. */
    record?: (() => Readonly<Record<string, unknown>> | undefined) | undefined;
    nullable: boolean;
    required: boolean;
    busy?: boolean;
  } = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const { app } = ctx;
  const { client } = getTarol();
  // one field for the life of a form
  // svelte-ignore state_referenced_locally
  const model = app.plans?.inputs[field.request]?.[field.field];
  const aggregate = $derived(
    app.screens.flatMap((s) => s.actions).find((a) => a.request === field.request)?.aggregate ?? '',
  );
  const known = (of: string): Known => ({ aggregate: of, id: field.id, values: record?.() });
  /** Of a record of a list (`Trailer.damages.place`): which list that is. */
  const entries = model && 'place' in model ? model.place.split('.').slice(1, -1)[0] : undefined;
  // what is placed is called what the record is called, as far as the model says which member that is
  const name = $derived.by(() => {
    const reads = Object.values(app.reads).filter((r) => r.aggregate === aggregate);
    const titled =
      entries === undefined
        ? reads.find((r) => r.title !== undefined)?.title
        : reads.flatMap((r) => r.entries ?? []).find((e) => e.field === entries && e.plan.name !== undefined)?.plan
            .name;
    const said =
      titled === undefined
        ? undefined
        : ((entries === undefined ? record?.()?.[titled] : undefined) ?? at(form.values, titled));
    return typeof said === 'string' && said !== '' ? said : label;
  });
  /** What the place may be on: as the app says, or else the model. */
  const on = $derived.by((): (() => Promise<Plans>) | undefined => {
    const own = plans?.on;
    if (own) return () => own(field).then((all) => ({ plans: all, hidden: false }));
    const input = model && 'place' in model ? model : undefined;
    const things = input && app.plans?.places[input.place];
    if (!plans || !things || things === 'code') return undefined;
    const { entry: names } = input;
    return () => {
      const entry = names === undefined ? undefined : at(form.values, names);
      const all = entries === undefined ? undefined : record?.()?.[entries];
      const one = Array.isArray(all) ? (all as readonly Row[]).find((e) => e['id'] === entry) : undefined;
      return plansOf(ctx, client, things, known(aggregate), one);
    };
  });
  /** Whose sheets they are, as far as the model says it. */
  const whose = $derived(
    model && 'field' in model && field.id !== undefined
      ? { aggregate: model.aggregate, id: field.id, field: model.field }
      : undefined,
  );
  let items = $state.raw<readonly PlanItem[]>([]);
  // svelte-ignore state_referenced_locally
  const standing = place
    ? undefined
    : (plans?.items?.(field) ??
      (plans?.upload && model && 'field' in model
        ? standingOn(ctx, client, model, known(model.aggregate))
        : undefined));
  if (standing)
    void standing.then(
      (all) => (items = all),
      // without them it can't be said how many stand there; the sheets can be changed all the same
      () => undefined,
    );
</script>

{#if place && plans && on}
  <ScreenPlaceField
    {form}
    {path}
    {label}
    {name}
    own={field.id ?? ''}
    picture={plans.picture}
    {on}
    {nullable}
    {required}
  />
{:else if !place && plans?.upload}
  {const send = $derived(plans.upload)}
  <PlanSheetsField
    {form}
    {path}
    {label}
    {items}
    {nullable}
    {required}
    picture={(id: string) => plans.picture(id, whose)}
    upload={(picture: Blob, how: Sending) => send(picture, how, whose)}
    max={model && 'field' in model ? model.max : undefined}
    stored={record && (() => record()?.[path] as PlanSheets | null | undefined)}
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
