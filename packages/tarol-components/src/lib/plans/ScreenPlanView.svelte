<!-- What the model puts on the plan of a record: one PlanView with its lists and records, in the place of a table for each. Without
  a sheet, or if something can't be read, it says so to ScreenDetail, which shows the tables. ScreenDetail loads it. -->
<script lang="ts">
  import type { ChangeRequest, Result } from '@clorat/tarol-client';
  import { Button, Skeleton } from '@clorat/tarol-design';
  import { action, all, getTarol, type Action } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import { referenceNames } from '../names.svelte.js';
  import type { PlanGroup } from '../plan-groups.js';
  import { getScreenContext } from '../screen-context.js';
  import { humanize, idParam, text } from '../screens.js';
  import { Kept } from './kept.svelte.js';
  import {
    aggregateOf,
    belongs,
    idOf,
    itemsOf,
    may,
    questions,
    sheetsAt,
    titleOf,
    viewOf,
    type Known,
    type Row,
  } from './model.js';
  import type { PlanItem, PlanState, SavePlace } from './plan.js';
  import PlanView from './PlanView.svelte';
  import { sheetsWith, type ScreenPlans, type ScreenPlanSheets } from './screen-plans.js';
  import { readPlace, type PlanSheets } from './stored.js';
  import { words } from './words.js';

  let {
    group,
    record,
    version,
    name,
    plans,
    refresh,
    rowButtons,
    onstands,
  }: {
    group: PlanGroup;
    /** The record whose page it is. Its id never changes. */
    record: Known;
    /** Its version, which a change of one of its own records is sent with. */
    version: number | undefined;
    /** What it is called. */
    name: string;
    plans: ScreenPlans;
    /** Reads the record again. */
    refresh: () => void;
    /** What the model offers on a row of the record's own lists: there is no row here, so an entry's card has it. */
    rowButtons: Snippet<[field: string, row: Row]>;
    /** Whether the plan stands there; `undefined` while nobody knows yet. */
    onstands: (stands: boolean | undefined) => void;
  } = $props();
  const say = words();
  const ctx = getScreenContext();
  const { client } = getTarol();
  // the group and the record's id are the page's, which is made anew for another record
  // svelte-ignore state_referenced_locally
  const { sources, sheets: model } = group;
  // svelte-ignore state_referenced_locally
  const here = record.id ?? '';

  // ---- the sheets ----
  /** Counts up when a change was refused: somebody may have taken a sheet out. What reads it asks again. */
  let again = $state(0);
  // asked again whenever the record is read again: the sheets of something else change without it
  const found = new Kept(() => (again < 0 ? undefined : sheetsAt(ctx, client, record, model)));
  const stored = $derived(found.value?.plan);
  // the same sheets are no new question for their addresses, or every picture would be loaded again
  const shown = $derived(stored && JSON.stringify([stored, found.value?.whose]));
  const sheets = new Kept(() => {
    if (shown === undefined) return undefined;
    const [plan, whose] = JSON.parse(shown) as [PlanSheets, ScreenPlanSheets];
    return sheetsWith(plan, plans.picture, whose);
  });

  // ---- what stands there ----
  const most = 1000;
  // two questions for each list: what belongs here, and what has a place here. No list can be asked both at once
  const lists = sources.map((s) => questions(ctx, s, here).map((r) => all<Row>(() => r, { max: most })));
  const rowsOf = (i: number): readonly Row[] => {
    const own = record.values?.[sources[i]?.key ?? ''];
    return sources[i]?.list
      ? (lists[i] ?? []).flatMap((l) => l.items)
      : Array.isArray(own)
        ? (own as readonly Row[])
        : [];
  };
  /** Whether something stands on the plan of a thing further up, which then is named. */
  const above = $derived(
    sources.some((s, i) =>
      rowsOf(i).some((row) => {
        const of = readPlace(row[s.plan.place])?.of;
        return of !== undefined && s.plan.things.some((column, n) => n > s.plan.on && row[column] === of);
      }),
    ),
  );
  const names = referenceNames(
    ctx,
    sources.flatMap((s) => s.things.slice(s.plan.on + 1).map((o) => o.aggregate)),
    () => above,
  );
  const entries = $derived(
    sources.flatMap((s, i) => itemsOf(ctx, s, rowsOf(i), record, names).map((e) => ({ ...e, source: s }))),
  );
  const byKey = $derived(new Map(entries.map((e) => [e.item.key, e])));
  const states = $derived(
    [...new Set(entries.flatMap((e) => e.item.state ?? []))].map((s): PlanState => ({ key: s, name: s })),
  );

  // ---- whether it stands ----
  const stands = $derived.by((): boolean | undefined => {
    // a question that is asked again and fails takes nothing away that stands there
    if ((found.failed && !found.value) || (sheets.failed && !sheets.value)) return false;
    if (found.value === null || stored?.sheets.length === 0) return false;
    if (found.value && !stored) return false;
    if (lists.flat().some((l) => !l.ready && l.violation)) return false;
    return sheets.value !== undefined && lists.flat().every((l) => l.ready) ? true : undefined;
  });
  $effect(() => {
    onstands(stands);
  });
  $effect(() => () => {
    onstands(undefined);
  });

  // ---- placing ----
  /** A command that the roles may run, if the record can be changed by it in its state. */
  const runs = (command: string | undefined, state: unknown): command is string => {
    if (command === undefined || !may(ctx, command)) return false;
    const states = ctx.app.screens.flatMap((s) => s.actions).find((a) => a.request === command)?.states;
    return typeof state !== 'string' || (states?.includes(state) ?? true);
  };
  const can = (item: PlanItem, what: 'put' | 'takeOff'): boolean => {
    const e = byKey.get(item.key);
    if (!e || idOf(e.row) === undefined) return false;
    const { source: s, row } = e;
    return runs(s.plan[what], s.list ? row['state'] : record.values?.['state']);
  };
  const mayPlace = (item: PlanItem): boolean => {
    const e = byKey.get(item.key);
    // what doesn't belong here any more can't be put here
    return e !== undefined && belongs(e.source, e.row, record) && can(item, 'put');
  };
  // one for each entry: who doesn't wait for one can go on with the next, and the same change sent again is the same
  const actions: Record<string, Action<ChangeRequest, unknown>> = {};
  const changed: Result<never> = {
    ok: false,
    status: 409,
    violation: { kind: 'error', code: 'Stream.VersionConflict', details: {} },
  } as Result<never>;
  const save: SavePlace = async ({ key }, place) => {
    const e = byKey.get(key);
    const command = e?.source.plan[place ? 'put' : 'takeOff'];
    const id = e && idOf(e.row);
    if (!e || command === undefined || id === undefined) return undefined;
    const { source: s, row } = e;
    const { plan, things, list } = s;
    let expected = version;
    if (list) {
      // a row of a list has no version: a view of it does
      const aggregate = aggregateOf(ctx, s);
      const views = Object.entries(ctx.app.reads).filter(
        ([n, r]) => r.kind === 'view' && r.aggregate === aggregate && may(ctx, n),
      );
      const shows = (r: (typeof views)[number][1]): string | undefined =>
        Object.entries(r.places ?? {}).find(([, p]) => p === ctx.app.reads[list.request]?.places?.[plan.place])?.[0];
      const [view, read] = views.find(([, r]) => shows(r) !== undefined) ?? views[0] ?? [];
      const request = view === undefined ? undefined : viewOf(ctx, view, aggregate, id);
      const r = request && (await client.read<Row>(request.path));
      if (r && !r.ok) return r;
      expected = r?.version;
      // somebody has moved it since: whoever saves now would do it without having seen that
      const member = read && shows(read);
      if (r && member !== undefined && !same(r.value[member], row[plan.place])) {
        await Promise.all(lists.flat().map((l) => l.refresh()));
        return changed;
      }
    }
    const shape = ctx.api.shapes.changes[command];
    const param = shape && idParam(shape, list ? aggregateOf(ctx, s) : record.aggregate);
    const input = Object.entries(ctx.app.plans?.inputs[command] ?? {}).find(([, i]) => 'place' in i)?.[0];
    const kind = things[plan.on]?.kind;
    const build = (ctx.api.requests as Readonly<Record<string, ((i: object) => ChangeRequest) | undefined>>)[command];
    if (!build || (place && input === undefined)) return undefined;
    const request = build({
      ...(param === undefined ? {} : { [param]: list ? id : here }),
      ...(plan.entry === undefined ? {} : { [plan.entry]: id }),
      ...(place && input !== undefined
        ? { [input]: { of: here, ...(kind === undefined ? {} : { kind }), ...place } }
        : {}),
    });
    const run = (actions[key] ??= action((r: ChangeRequest) => r, { client, awaitRevalidation: true }));
    const r = await run.run(request, { expectedVersion: expected });
    if (r && !r.ok && r.violation.kind === 'invalid') {
      again++;
      refresh();
    }
    return r;
  };
  const same = (one: unknown, other: unknown): boolean =>
    JSON.stringify(readPlace(one)) === JSON.stringify(readPlace(other));
  /** What can't be put anywhere here can still be taken off: a camera that has left the room, or by who may only do that. */
  const onlyOff = (item: PlanItem): string | undefined => {
    const e = byKey.get(item.key);
    const stored = e && readPlace(e.row[e.source.plan.place]);
    const command = e?.source.plan.takeOff;
    return stored?.of === here && !mayPlace(item) && can(item, 'takeOff') ? command : undefined;
  };
  /** What was said of taking off an entry. */
  let refused = $state<{ readonly key: string; readonly text: string }>();
  async function off(item: PlanItem): Promise<void> {
    refused = undefined;
    const r = await save(item, undefined).catch(() => undefined);
    if (r?.ok) return;
    const code = r?.violation.kind === 'error' ? r.violation.code : undefined;
    refused = { key: item.key, text: say.code(code) };
  }
  const title = $derived(text(ctx.texts, [`field.${model.aggregate}.${model.field}`], humanize(model.field)));
</script>

{#if stands}
  <section>
    <h2>{title}</h2>
    <PlanView
      label="{name}: {title}"
      sheets={sheets.value ?? []}
      items={entries.map((e) => e.item)}
      kinds={sources.map((s) => ({ key: s.key, name: titleOf(ctx, s) }))}
      {states}
      more={lists.flat().some((l) => l.truncated)}
      onplace={entries.some((e) => mayPlace(e.item)) ? save : undefined}
      {mayPlace}
      mayTakeOff={(i: PlanItem) => can(i, 'takeOff')}
    >
      {#snippet card(item: PlanItem)}
        {const e = $derived(byKey.get(item.key))}
        {const command = $derived(onlyOff(item))}
        {#if e && !e.source.list}{@render rowButtons(e.source.key, e.row)}{/if}
        {#if command !== undefined}
          <Button variant="secondary" onclick={() => void off(item)}>
            {text(ctx.texts, [`command.${command.charAt(0).toUpperCase()}${command.slice(1)}`], humanize(command))}
          </Button>
        {/if}
        {#if refused?.key === item.key}<p role="alert">{refused.text}</p>{/if}
      {/snippet}
    </PlanView>
  </section>
{:else if stands === undefined}
  <Skeleton height="24rem" />
{/if}

<style>
  section {
    margin-block-start: var(--t-space-6);
  }
  h2 {
    margin: 0 0 var(--t-space-3);
    font-size: var(--t-text-lg);
  }
</style>
