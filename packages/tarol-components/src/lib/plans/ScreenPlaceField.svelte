<!-- A place on a plan in a form: where it is, and PlanPlacing to change it. Nothing is saved before the form is. -->
<script lang="ts">
  import { Button, Select } from '@clorat/tarol-design';
  import { at, type Form } from '@clorat/tarol-svelte';
  import { tick } from 'svelte';
  import FieldConflict from '../FieldConflict.svelte';
  import { setAt } from '../paths.js';
  import { holds } from './holds.js';
  import type { PlanItem, SavePlace } from './plan.js';
  import PlanPlacing from './PlanPlacing.svelte';
  import ScreenPlace from './ScreenPlace.svelte';
  import { isUnknown, type Plans } from './model.js';
  import { sheetsWith, type ScreenPlanOf, type ScreenPlans } from './screen-plans.js';
  import { placeOn, readPlace, type PlaceOnPlan } from './stored.js';
  import { placingDe, placingEn } from './words-placing.js';
  import { words } from './words.js';

  let {
    form,
    path,
    label,
    name,
    own,
    picture,
    on,
    nullable,
    required,
  }: {
    form: Form<object, unknown>;
    path: string;
    label: string;
    /** What is placed: the record. */
    name: string;
    /** Its id, if it has one already. */
    own: string;
    picture: ScreenPlans['picture'];
    /** Asks what it may be on. */
    on: () => Promise<Plans>;
    nullable: boolean;
    required: boolean;
  } = $props();
  const say = words({ en: placingEn, de: placingDe });
  let root = $state<HTMLElement>();
  const place = $derived(readPlace(at(form.values, path)));
  // svelte-ignore state_referenced_locally
  const asked = on();
  $effect(() => form.register(path));

  let open = $state(false);
  /** Somebody wanted to save while the cross was still out: the form would have gone without that spot. */
  let tried = $state(false);
  function isOut(): boolean {
    tried = open;
    if (open) root?.querySelector<HTMLElement>('.t-placing-actions button')?.focus();
    return open;
  }
  /** Whose plan it is put on: the position in the list. */
  let chosen = $state<string>();
  const isOn = (p: ScreenPlanOf, where: PlaceOnPlan | undefined): boolean =>
    p.of === where?.of && (p.kind ?? undefined) === (where.kind ?? undefined);
  const wholePlans = (all: readonly ScreenPlanOf[]): readonly ScreenPlanOf[] =>
    all.filter((p) => (p.plan?.sheets.length ?? 0) > 0);
  /** What stands there, with what is being placed. */
  const itemsOf = (p: ScreenPlanOf, all: readonly ScreenPlanOf[]): readonly PlanItem[] => {
    const other = all.find((o) => o !== p && isOn(o, place));
    return [
      ...(p.items ?? []).filter((i) => i.key !== own),
      { key: own, name, ...placeOn(place, p, all), ...(other ? { above: { name: other.name } } : {}) },
    ];
  };
  function close(): void {
    open = tried = false;
    void tick().then(() => root?.querySelector('button')?.focus());
  }
  const put = (to: PlaceOnPlan | null): void => {
    setAt(form.values, path, to);
    form.touch(path);
  };
  const putOn =
    ({ of, kind }: ScreenPlanOf): SavePlace =>
    (_, to) => {
      put(to ? { of, ...(kind === undefined ? {} : { kind }), sheet: to.sheet, x: to.x, y: to.y } : null);
      close();
      return Promise.resolve({
        ok: true,
        value: undefined,
        status: 200,
        replayed: false,
        stale: false,
        notModified: false,
      });
    };
  const inWords = (theirs: unknown, { plans: all, hidden }: Plans): string => {
    const there = readPlace(theirs);
    if (!there) return say('plan.unplaced');
    if (isUnknown(there, { plans: all, hidden })) return say('plan.somewhere');
    const p = all.find((o) => isOn(o, there));
    const sheet = p?.plan?.sheets.find((s) => s.id === there.sheet)?.name;
    return p && sheet !== undefined ? `${p.name}, ${sheet}` : say('plan.gone');
  };
  const code = $derived(form.error(path));
</script>

<div bind:this={root} {@attach holds(isOut)}>
  <fieldset>
    <legend>
      {label}{#if required}<span class="t-place-required">&nbsp;({say('ui.required')})</span>{/if}
    </legend>
    {#await asked then found}
      {const all = $derived(found.plans)}
      {const may = $derived(wholePlans(all))}
      {const first = $derived(may.findIndex((p) => isOn(p, place)))}
      {const now = $derived(may[Number(chosen ?? Math.max(0, first))])}
      {#if open && now}
        {#if may.length > 1}
          <Select
            label={say('plan.onWhose')}
            options={may.map((p, i) => ({ value: String(i), label: p.name }))}
            bind:value={() => String(may.indexOf(now)), (v) => (chosen = v)}
          />
        {/if}
        {#key now}
          {#await sheetsWith(now.plan, picture, now.sheets) then sheets}
            <PlanPlacing
              {sheets}
              items={itemsOf(now, all)}
              item={own}
              takeOff={nullable}
              mayPlace={() => false}
              onplace={putOn(now)}
              onclose={close}
            />
            {#if tried}
              <p class="t-place-error" role="alert">
                {say('plan.openSpot', { put: say('plan.put'), cancel: say('plan.cancel') })}
              </p>
            {/if}
          {:catch}
            <p role="alert">{say('plan.failed')}</p>
          {/await}
        {/key}
      {:else}
        <div class="t-place-now">
          <ScreenPlace {place} {name} plans={isUnknown(place, found) ? undefined : all} {picture} {say} />
        </div>
        {#if may.length === 0}
          <p class="t-place-required">{say('plan.noPlans')}</p>
        {:else}
          <div class="t-place-actions">
            <Button
              variant="secondary"
              aria-disabled={form.pending}
              onclick={() => {
                if (form.pending) return;
                chosen = undefined;
                open = true;
              }}
            >
              {say(place ? 'plan.move' : 'plan.place')}
            </Button>
            {#if nullable && place}
              <Button
                variant="secondary"
                aria-disabled={form.pending}
                onclick={() => {
                  if (form.pending) return;
                  put(null);
                  close();
                }}
              >
                {say('plan.takeOff')}
              </Button>
            {/if}
          </div>
        {/if}
      {/if}
      <FieldConflict {form} {path} text={(theirs) => inWords(theirs, found)} />
    {:catch}
      <p role="alert">{say('plan.failed')}</p>
    {/await}
    {#if code !== undefined}<p class="t-place-error" role="alert">{say.code(code)}</p>{/if}
  </fieldset>
</div>

<style>
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    border: 0;
    font-size: var(--t-text-sm);
  }
  legend {
    margin-block-end: var(--t-space-1);
    padding: 0;
    font-weight: var(--t-weight-medium);
  }
  p {
    margin: 0;
  }
  .t-place-now {
    max-inline-size: 20rem;
  }
  .t-place-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2);
  }
  .t-place-required {
    color: var(--t-color-fg-muted);
    font-weight: normal;
  }
  .t-place-error {
    color: var(--t-color-danger);
  }
</style>
