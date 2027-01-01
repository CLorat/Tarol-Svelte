<!--
  @component
  The default page of a view read: a DetailLayout over the view by its id (none for a per-tenant aggregate's one record),
  each field by its schema with the model's label, a reference linked to its detail with the referenced record's name, a
  record or a list of records as a table (`RecordTable`), a formatted text as such (`texts`), a plan's sheets and a place on a plan as pictures.
  The screen's changing actions on the aggregate that the caller's roles and the record's state allow form a menu; each opens its form in a Dialog,
  with the id and the view's values, and the version the edit starts from. A command the model puts on the rows of a list
  of records (`rowActions`) leaves the menu: a button on each row that offers it opens its form with the row's values
  (filled, or offered as the only choice). A photo of the view (`photos`)
  is shown below its fields through a signed link to its file view, when the roles may read it; a record without one says so.
  A change's photo input named like it shows it in the form, kept unless another is chosen.
  Below the fields, each related list (`related`) the roles may read: the rows of
  another list whose reference column holds this record (`ScreenList` with that value fixed). What the model puts on a plan
  (`plan` of `related`, `entries`) stands there instead of in a table, once the plan has a sheet and the app says where
  pictures are. Needs a ScreenApp.
-->
<script lang="ts">
  import { fileLink } from '@clorat/tarol-client';
  import { Button, getMessages, Skeleton } from '@clorat/tarol-design';
  import { getTarol, query, type ReadRequest } from '@clorat/tarol-svelte';
  import DetailLayout from './DetailLayout.svelte';
  import FormattedValue from './FormattedValue.svelte';
  import RecordTable from './RecordTable.svelte';
  import ScreenActions, { type ScreenActionPreset } from './ScreenActions.svelte';
  import ScreenList from './ScreenList.svelte';
  import { referenceNames } from './names.svelte.js';
  import { planGroups, type PlanGroup } from './plan-groups.js';
  import { getScreenContext, overrideOf } from './screen-context.js';
  import {
    changeActions,
    formatValue,
    humanize,
    idParam,
    memberLabel,
    referencedAggregates,
    sheetNames,
    text,
    userIds,
    withPlace,
    withReference,
    withUser,
    type FieldShape,
    type RowActionModel,
    type ScreenActionModel,
    type ScreenModel,
    type ScreenReadModel,
  } from './screens.js';

  interface Props {
    /** The screen. */
    screen: ScreenModel;
    /** The view read of the screen. */
    read: ScreenReadModel;
    /** The aggregate's id; none for a per-tenant aggregate. */
    id?: string | undefined;
  }

  type View = Readonly<Record<string, unknown>>;

  let { screen, read, id }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  // one page per record: the props never change while it lives (ScreenApp keys it by route)
  // svelte-ignore state_referenced_locally
  const shape = ctx.api.shapes.reads[read.request] ?? { kind: 'view', params: {}, fields: {} };
  // svelte-ignore state_referenced_locally
  const model = ctx.app.reads[read.request];
  // svelte-ignore state_referenced_locally
  const build = (ctx.api.requests as Readonly<Record<string, ((p: object) => ReadRequest) | undefined>>)[read.request];
  // svelte-ignore state_referenced_locally
  const param = idParam(shape, read.aggregate);
  const references = model?.references ?? {};
  // svelte-ignore state_referenced_locally
  const params = param && id !== undefined ? { [param]: id } : {};
  const view = query<View>(() => build?.(params) ?? null);
  /** A field's shape; the places in its records with what they may be on, and the sheets that the page shows itself. */
  const placed = (name: string, sheets?: Readonly<Record<string, string>>): FieldShape => {
    const s = shape.fields[name] ?? { type: 'text' };
    const within = (of: FieldShape): FieldShape => ({
      ...of,
      ...(of.fields && {
        fields: Object.fromEntries(
          Object.entries(of.fields).map(([m, f]) => {
            const place = model?.places?.[`${name}.${m}`];
            return [m, place === undefined ? f : withPlace(f, ctx.app.plans?.places[place], sheets)];
          }),
        ),
      }),
    });
    return s.of ? { ...s, of: within(s.of) } : within(s);
  };
  const names = referenceNames(
    ctx,
    referencedAggregates(Object.fromEntries(Object.keys(shape.fields).map((f) => [f, placed(f)])), references),
  );
  // svelte-ignore state_referenced_locally
  const Agg = read.aggregate;
  const fields = Object.keys(shape.fields).filter((k) => k !== 'id');
  const label = (name: string): string => text(ctx.texts, [`field.${Agg}.${name}`], humanize(name));
  // a member typed User is shown by the person's name (S-15)
  const users = model?.users ?? [];
  const shapeOf = (name: string) =>
    users.includes(name) ? withUser(shape.fields[name]) : withReference(shape.fields[name], references[name]);
  $effect(() => {
    const v = view.value;
    if (v && users.length > 0) ctx.wantUsers?.(users.flatMap((u) => userIds(v[u])));
  });
  // the heading: the member the model names the record by (`title`, S-16), else the record's name as its picker list
  // names it, else the screen's title (a view's first text may be a code or a duration, which names nothing)
  const named = ctx.app.pickers[Agg]?.label;
  const heading = (v: View): string => {
    const own = model?.title;
    if (own !== undefined && v[own] !== null && v[own] !== undefined && v[own] !== '')
      return formatValue(v[own], shapeOf(own), ctx.texts, t, names, ctx.format);
    const raw = named ? v[named] : undefined;
    const via = ctx.app.pickers[Agg]?.labelRef;
    const value = via && typeof raw === 'string' ? (names(via, raw) ?? raw) : raw;
    return typeof value === 'string' && value !== '' ? value : text(ctx.texts, [screen.title], humanize(screen.name));
  };
  const allowed = $derived(changeActions(read, ctx.app.actions(screen, ctx.roles), view.value?.['state']));
  // a command on rows is offered on its rows only, where the caller may run it
  const onRows = $derived(
    (model?.rowActions ?? []).flatMap((r) => {
      const a = allowed.find((x) => x.request === r.request);
      return a ? [{ ...r, action: a }] : [];
    }),
  );
  // the header's commands: a row's button opens its form there
  let commands = $state<{ start(request: string, values: ScreenActionPreset): void }>();
  type Row = Readonly<Record<string, unknown>>;
  const recordOf = (s: FieldShape): FieldShape => (s.type === 'list' ? s.of : s) ?? { type: 'record' };
  const offers = (r: RowActionModel, row: Row): boolean => r.when === undefined || row[r.when] === true;
  const runOnRow = (r: RowActionModel & { action: ScreenActionModel }, row: Row, s: FieldShape): void => {
    const record = recordOf(s);
    commands?.start(r.request, {
      fixed: Object.fromEntries(Object.entries(r.fill ?? {}).map(([input, m]) => [input, row[m]])),
      choices: Object.fromEntries(
        Object.entries(r.choose ?? {}).map(([input, members]) => [
          input,
          members
            .filter((m) => row[m] !== null && row[m] !== undefined)
            .map((m) => ({
              value: row[m],
              label: `${memberLabel(record, m, ctx.texts)}: ${formatValue(row[m], record.fields?.[m], ctx.texts, t, names, ctx.format)}`,
            })),
        ]),
      ),
    });
  };
  const commandLabel = (a: ScreenActionModel): string => text(ctx.texts, [a.label], humanize(a.request));
  // svelte-ignore state_referenced_locally
  const aside = ctx.overrides.asides?.[read.request];
  const related = (model?.related ?? []).filter((r) => ctx.app.may?.(r.request, ctx.roles) ?? true);
  // what stands on a plan: one plan instead of its sheets and of a table for each. What the app shows itself stays its own
  // svelte-ignore state_referenced_locally
  const groups = planGroups(ctx.app, read.request, ({ list, field }) =>
    list ? related.includes(list) : !overrideOf(ctx.overrides.values, read.request, field ?? ''),
  ).filter(({ sheets: s }) => s.at.length > 0 || !overrideOf(ctx.overrides.values, read.request, s.field));
  /** Whether each of them stands there; `undefined` while nobody knows yet, and then there is no table either. */
  let stands = $state<(boolean | undefined)[]>([]);
  /** Whether a record may have sheets: of its own it is seen, and those of something else have to be read. */
  const sheeted = ({ sheets: s }: PlanGroup, v: View): boolean =>
    ctx.plans !== undefined && (s.at.length > 0 || !(s.field in v) || Object.keys(sheetNames(v[s.field])).length > 0);
  const onPlan = (key: string, v: View): boolean =>
    groups.some(
      (g, i) =>
        sheeted(g, v) &&
        stands[i] !== false &&
        (g.sources.some((s) => s.key === key) || (g.sheets.at.length === 0 && g.sheets.field === key)),
    );
  /** The names of the sheets that this page shows, by their ids. */
  const ownSheets = (v: View): Record<string, string> =>
    Object.fromEntries(
      fields.flatMap((f) => (shape.fields[f]?.type === 'plan' ? Object.entries(sheetNames(v[f])) : [])),
    );
  const loadPlan = (i: number) =>
    import('./plans/ScreenPlanView.svelte').catch((e: unknown) => {
      stands[i] = false; // the tables say the same
      throw e;
    });
  const idOf = (v: View): string => (typeof v['id'] === 'string' ? v['id'] : (id ?? ''));
  // the view's photos: a signed link per photo the roles may read, asked for again when the view is read again (after an
  // edit that may have changed it); `null` when the record has none (404 File.NotFound), absent while loading or on error
  const { client } = getTarol();
  const builds = ctx.api.requests as Readonly<Record<string, ((p: object) => ReadRequest) | undefined>>;
  const photos = (model?.photos ?? []).filter((p) => ctx.app.may?.(p.request, ctx.roles) ?? true);
  let links = $state<Record<string, string | null | undefined>>({});
  $effect(() => {
    if (!view.value || photos.length === 0) return;
    let live = true;
    for (const p of photos) {
      const path = builds[p.request]?.(params).path;
      if (path === undefined) continue;
      void fileLink(client, path).then((r) => {
        if (!live) return;
        if (r.ok) links[p.field] = r.value.url;
        else if (r.violation.kind === 'error' && r.violation.code === 'File.NotFound') links[p.field] = null;
        else links[p.field] = undefined;
      });
    }
    return () => {
      live = false;
    };
  });
  // the links a change's photo input of the same name shows (the photo it keeps unless another is chosen)
  const stored = $derived(
    Object.fromEntries(Object.entries(links).flatMap(([f, url]) => (typeof url === 'string' ? [[f, url]] : []))),
  );
  const relatedTitle = (r: { request: string; label: string }): string =>
    text(ctx.texts, [r.label, `read.${r.request.charAt(0).toUpperCase()}${r.request.slice(1)}`], humanize(r.request));
</script>

{#snippet rowButtons(field: string, row: Row)}
  {#each onRows.filter((r) => r.field === field && offers(r, row)) as r (r.request)}
    <Button
      variant="secondary"
      onclick={() => {
        runOnRow(r, row, shape.fields[field] ?? { type: 'record' });
      }}
    >
      {commandLabel(r.action)}
    </Button>
  {/each}
{/snippet}

<DetailLayout query={view} title={heading} aside={aside ? asideOf : undefined}>
  {#snippet children(v: View)}
    <dl class="t-fields">
      {#each fields.filter((f) => !onPlan(f, v)) as f (f)}
        {const custom = $derived(overrideOf(ctx.overrides.values, read.request, f))}
        {const s = $derived(shapeOf(f))}
        {const formatted = $derived(!custom && (s?.type === 'formatted' || model?.texts?.includes(f)))}
        {const plan = $derived(!custom && s && (s.type === 'plan' || s.type === 'place') ? s.type : undefined)}
        <div class={['t-field-row', { 't-wide': plan === 'plan' ? true : formatted }]}>
          <dt>{label(f)}</dt>
          <dd>
            {#if custom}
              {@render custom(v[f], f, v)}
            {:else if formatted}
              <FormattedValue value={v[f]} />
            {:else if plan}
              {#await import('./plans/ScreenPlanValue.svelte') then { default: ScreenPlanValue }}
                <ScreenPlanValue
                  value={v[f]}
                  place={plan === 'place'}
                  name={heading(v)}
                  field={{ request: read.request, field: f, id }}
                  record={{ aggregate: Agg, id: id ?? (idOf(v) || undefined), values: v }}
                  plans={ctx.plans}
                />
              {:catch}
                {t('error.generic')}
              {/await}
            {:else if s?.type === 'id' && s.id && typeof v[f] === 'string' && ctx.href(s.id, v[f])}
              <a href={ctx.href(s.id, v[f])}>{formatValue(v[f], s, ctx.texts, t, names, ctx.format)}</a>
            {:else if s && (s.type === 'record' || (s.type === 'list' && s.of?.type === 'record'))}
              {#snippet buttons(row: Row)}{@render rowButtons(f, row)}{/snippet}
              <RecordTable
                value={v[f]}
                shape={placed(f, ownSheets(v))}
                label={label(f)}
                {names}
                action={onRows.some((r) => r.field === f) ? buttons : undefined}
              />
            {:else if s?.type === 'list' && s.of?.type === 'id' && s.of.id && Array.isArray(v[f]) && v[f].length > 0}
              {const of = $derived(s.of)}
              <ul class="t-refs">
                {#each v[f] as item, i (i)}
                  {const to = $derived(ctx.href(of.id ?? '', String(item)))}
                  <li>
                    {#if to}<a href={to}>
                        {formatValue(item, of, ctx.texts, t, names, ctx.format)}
                      </a>{:else}{formatValue(item, of, ctx.texts, t, names, ctx.format)}{/if}
                  </li>
                {/each}
              </ul>
            {:else}
              {formatValue(v[f], s, ctx.texts, t, names, ctx.format)}
            {/if}
          </dd>
        </div>
      {/each}
      {#each photos as p (p.field)}
        {const url = $derived(links[p.field])}
        <div class="t-field-row">
          <dt>{label(p.field)}</dt>
          <dd>
            {#if url}
              <img class="t-photo" src={url} alt={label(p.field)} />
            {:else if url === null}
              <span class="t-none">{t('ui.photoNone')}</span>
            {/if}
          </dd>
        </div>
      {/each}
    </dl>
    {#each groups as group, i (i)}
      {#if ctx.plans && sheeted(group, v)}
        {const plans = $derived(ctx.plans)}
        <!-- as much room as the plan takes at first -->
        {#await loadPlan(i)}
          <Skeleton height="24rem" />
        {:then { default: ScreenPlanView }}
          <ScreenPlanView
            {group}
            record={{ aggregate: Agg, id: idOf(v), values: v }}
            version={view.version}
            name={heading(v)}
            {plans}
            refresh={() => void view.refresh()}
            {rowButtons}
            onstands={(s: boolean | undefined) => (stands[i] = s)}
          />
        {:catch}
          <!-- the tables stand there then -->
        {/await}
      {/if}
    {/each}
    <!-- one list may be related twice, by two columns (Tarol Atlas 15) -->
    {#each related.filter((r) => !onPlan(`${r.request}/${r.column}`, v)) as r (`${r.request}/${r.column}`)}
      {const own = $derived(idOf(v))}
      <div class="t-related">
        <ScreenList
          {screen}
          read={{ kind: 'list', request: r.request, aggregate: ctx.app.reads[r.request]?.aggregate ?? '', route: '' }}
          fixed={{ [r.column]: own }}
          title={relatedTitle(r)}
          sheets={ownSheets(v)}
        />
      </div>
    {/each}
  {/snippet}
  {#snippet actions()}
    <ScreenActions bind:this={commands} {screen} read={read.request} {id} {view} photos={stored} />
  {/snippet}
</DetailLayout>
{#snippet asideOf(v: View)}{@render aside?.(v)}{/snippet}

<style>
  a {
    color: var(--t-color-accent);
  }
  .t-related {
    margin-top: var(--t-space-6);
  }
  .t-fields {
    display: grid;
    grid-template-columns: minmax(8rem, max-content) minmax(0, 1fr);
    gap: var(--t-space-2) var(--t-space-4);
    margin: 0;
  }
  .t-field-row {
    display: contents;
  }
  /* a text has the whole width, its label stands above */
  .t-wide > * {
    grid-column: 1 / -1;
  }
  dt {
    color: var(--t-color-fg-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .t-photo {
    display: block;
    max-inline-size: min(100%, 24rem);
    max-block-size: 18rem;
    border-radius: var(--t-radius-2);
    object-fit: contain;
  }
  .t-none {
    color: var(--t-color-fg-muted);
  }
  .t-refs {
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
