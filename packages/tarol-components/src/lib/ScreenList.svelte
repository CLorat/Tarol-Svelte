<!--
  @component
  The default page of a list read: a ListScreen over the backend list, its columns, labels, sorts and filters from the row
  schema (`shapes`) and the model (visible columns, references, copies, texts). A row's first column links to its detail;
  a reference column, or the copied name that follows it, links to the referenced detail. A filter of an enum or a boolean
  is a choice (a set filter sends the chosen value as its set). The screen's creating actions open their form in a Dialog.
  A list with tabs (`tabs` of the read) shows "All" and each tab, whose fixed query values replace their filters. With
  `fixed` it is a list inside another page (a detail's related list): those values fixed and their columns left out (with
  the names copied through them), an `h2`, no actions, no tabs.
  Needs a ScreenApp.
-->
<script lang="ts">
  import type { Created } from '@clorat/tarol-client';
  import { Button, Dialog, getMessages, Tabs } from '@clorat/tarol-design';
  import { list, type ReadRequest } from '@clorat/tarol-svelte';
  import type { Column } from './column.js';
  import CommandForm from './CommandForm.svelte';
  import ListScreen from './ListScreen.svelte';
  import type { ListFilter } from './ListScreen.svelte';
  import { referenceNames } from './names.svelte.js';
  import { getScreenContext, overrideOf } from './screen-context.js';
  import {
    createActions,
    enumValues,
    formatValue,
    humanize,
    referencedAggregates,
    sortOf,
    text,
    withReference,
    type ScreenActionModel,
    type ScreenModel,
    type ScreenReadModel,
  } from './screens.js';

  interface Props {
    /** The screen. */
    screen: ScreenModel;
    /** The list read of the screen. */
    read: ScreenReadModel;
    /** Query values fixed by the page it is part of (a detail's related list): a list inside a page. */
    fixed?: Readonly<Record<string, unknown>> | undefined;
    /** The heading, instead of the list's own. */
    title?: string | undefined;
  }

  type Row = Readonly<Record<string, unknown>>;

  let { screen, read, fixed, title: heading }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  // one page per read: the props never change while it lives (ScreenApp keys it by route)
  // svelte-ignore state_referenced_locally
  const shape = ctx.api.shapes.reads[read.request] ?? { kind: 'list', params: {}, fields: {} };
  // svelte-ignore state_referenced_locally
  const model = ctx.app.reads[read.request];
  // svelte-ignore state_referenced_locally
  const build = (ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>)[read.request];
  const references = model?.references ?? {};
  const copies = model?.copies ?? {};
  const Agg = model?.aggregate ?? '';
  const label = (name: string): string =>
    text(
      ctx.texts,
      [`field.${Agg}.${name}`, ...(copies[name] ? [`field.${Agg}.${copies[name]}`] : [])],
      humanize(name),
    );
  const shapeOf = (name: string) => withReference(shape.fields[name], references[name]);
  // a reference column that a copied name follows is shown by the name (the id says nothing to a person)
  const followed = new Set(Object.values(copies));
  // a list inside a page leaves out what the page fixes: the column, and the names copied through it (Tarol Atlas 19)
  const isFixed = (c: string): boolean => fixed !== undefined && (c in fixed || (copies[c] ?? '') in fixed);
  const visible = (model?.columns ?? Object.keys(shape.fields).filter((k) => k !== 'id')).filter(
    (c) => !followed.has(c) && !isFixed(c),
  );
  // the model's references, and those inside the records a column shows (a fixed child's asset type), read once by name
  const inRecords = Object.fromEntries(
    visible.flatMap((c) => {
      const f = shape.fields[c];
      return f && (f.type === 'record' || (f.type === 'list' && f.of?.type === 'record')) ? [[c, f] as const] : [];
    }),
  );
  const names = referenceNames(ctx, referencedAggregates(inRecords, references));
  const columns: Column<Row>[] = visible.map((name) => {
    const s = shapeOf(name);
    const sort = sortOf(shape, name);
    return {
      key: name,
      header: label(name),
      text: (row: Row) => formatValue(row[name], s, ctx.texts, t, names),
      ...(sort ? { sort: { value: sort, direction: 'ascending' as const } } : {}),
      ...(s?.type === 'number' || s?.type === 'integer' ? { align: 'end' as const } : {}),
      ...(s?.type === 'list' ? { wrap: true } : {}),
    };
  });
  // the detail of a row: this screen's view of the aggregate first, else any screen's
  // svelte-ignore state_referenced_locally
  const own = screen.reads.find((r) => r.kind === 'view' && r.aggregate === Agg && r.route.includes(':id'));
  const detail = (id: string): string | undefined =>
    own ? ctx.link(own.route.replace(':id', encodeURIComponent(id))) : ctx.href(Agg, id);

  // svelte-ignore state_referenced_locally
  const tabs = fixed ? [] : (read.tabs ?? []);
  let tab = $state('*');
  const tabQuery = $derived(tabs.find((x) => x.key === tab)?.query ?? {});
  // a fixed value is sent as the endpoint reads it: a set filter's as a set
  const asQuery = (values: Readonly<Record<string, unknown>>): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, shape.filters?.[k]?.type === 'list' && !Array.isArray(v) ? [v] : v]),
    );
  const allFilters: ListFilter<Row>[] = Object.entries(shape.filters ?? {}).flatMap(([name, f]) => {
    const item = f.type === 'list' ? f.of : f;
    // a filter's values are labelled by the row field's enum (an inline enum in the query has no name)
    const named = shape.fields[name]?.of ?? shape.fields[name];
    const values =
      item?.type === 'boolean'
        ? [true, false]
        : enumValues(item, ctx.api.shapes).length > 0
          ? enumValues(item, ctx.api.shapes)
          : [];
    if (values.length === 0) return [];
    return [
      {
        key: name,
        label: label(name),
        options: values.map((v) => ({
          value: String(v),
          label: formatValue(v, item?.type === 'boolean' ? item : (named ?? item), ctx.texts, t),
        })),
      },
    ];
  });
  // a value a tab or the page fixes is no filter to choose
  const filters = $derived(
    allFilters.filter(({ key }: { readonly key: string }) => !(key in tabQuery) && !(fixed && key in fixed)),
  );
  let chosen = $state<Readonly<Record<string, string | null>>>({});
  let sort = $state<string | undefined>();
  const query = $derived.by(() => {
    const q: Record<string, unknown> = { count: true, ...asQuery(tabQuery), ...asQuery(fixed ?? {}) };
    for (const [k, v] of Object.entries(chosen)) {
      if (v === null || k in q) continue;
      const f = shape.filters?.[k];
      q[k] = f?.type === 'list' ? [v] : f?.type === 'boolean' ? v === 'true' : v;
    }
    if (sort) q['sort'] = sort;
    return q;
  });
  const rows = list<Row>(() => build?.(query) ?? null);

  const actions = $derived(fixed ? [] : createActions(screen, read, ctx.app.actions(screen, ctx.roles)));
  let running = $state<ScreenActionModel | undefined>();
  let open = $state(false);
  const title = $derived(
    heading ??
      text(
        ctx.texts,
        [`read.${read.request.charAt(0).toUpperCase()}${read.request.slice(1)}`, screen.title],
        humanize(read.request),
      ),
  );
  const commandLabel = (a: ScreenActionModel): string => text(ctx.texts, [a.label], humanize(a.request));

  function created(a: ScreenActionModel, c: Created | undefined): void {
    open = false;
    const to = c?.id ? (a.aggregate === Agg ? detail(c.id) : ctx.href(a.aggregate, c.id)) : undefined;
    if (to) ctx.go(to);
  }
</script>

{#if actions.length > 0}
  <div class="t-screen-actions">
    {#each actions as a (a.request)}
      <Button
        onclick={() => {
          running = a;
          open = true;
        }}
      >
        {commandLabel(a)}
      </Button>
    {/each}
  </div>
{/if}
{#if tabs.length > 0}
  <Tabs
    tabs={[
      { id: '*', label: t('ui.allRows') },
      ...tabs.map((x) => ({ id: x.key, label: text(ctx.texts, [x.label], humanize(x.key)) })),
    ]}
    bind:selected={tab}
    label={title}
  >
    {@render page()}
  </Tabs>
{:else}
  {@render page()}
{/if}
{#snippet page()}
  <ListScreen
    {title}
    level={fixed ? 2 : 1}
    {columns}
    {filters}
    list={rows}
    rowKey={(r: Row) => String(r['id'])}
    bind:chosen
    bind:sort
  >
    {#snippet cell(row: Row, column: Column<Row>)}
      {@const custom = overrideOf(ctx.overrides.cells, read.request, column.key)}
      {@const ref = references[column.key]}
      {@const via = copies[column.key]}
      {#if custom}
        {@render custom(row, column)}
      {:else if ref && typeof row[column.key] === 'string' && ctx.href(ref, String(row[column.key]))}
        <a href={ctx.href(ref, String(row[column.key]))}>{column.text?.(row)}</a>
      {:else if via && references[via] && typeof row[via] === 'string' && ctx.href(references[via], row[via])}
        <a href={ctx.href(references[via], row[via])}>{column.text?.(row)}</a>
      {:else if column.key === visible[0] && detail(String(row['id']))}
        <a href={detail(String(row['id']))}>{column.text?.(row)}</a>
      {:else}
        {column.text?.(row)}
      {/if}
    {/snippet}
  </ListScreen>
{/snippet}
{#if running}
  {@const a = running}
  <Dialog bind:open title={commandLabel(a)}>
    {#if open}
      <CommandForm
        command={a.request}
        onsuccess={(c: Created | undefined) => {
          created(a, c);
        }}
      >
        {#snippet actions()}
          <Button
            variant="secondary"
            onclick={() => {
              open = false;
            }}
          >
            {t('ui.cancel')}
          </Button>
        {/snippet}
      </CommandForm>
    {/if}
  </Dialog>
{/if}

<style>
  .t-screen-actions {
    display: flex;
    justify-content: end;
    gap: var(--t-space-2);
    margin-bottom: var(--t-space-2);
  }
</style>
