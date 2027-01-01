<!--
  @component
  The default page of a list read: a ListScreen over the backend list, its columns, labels, sorts and filters from the row
  schema (`shapes`) and the model (columns that aren't `hidden`, references, copies, texts). A row's first column links to its detail;
  a reference column, or the copied name that follows it, links to the referenced detail. A filter of an enum or a boolean
  is a choice (a set filter sends the chosen value as its set). A list the model searches (`search`) has a box above it. The screen's creating actions open their form in a Dialog.
  A list with tabs (`tabs` of the read) shows "All" and each tab, whose fixed query values replace their filters. With
  `fixed` it is a list inside another page (a detail's related list): those values fixed and their columns left out (with
  the names copied through them), an `h2`, no actions, no tabs.
  Needs a ScreenApp.
-->
<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';
  import { list, type ReadRequest } from '@clorat/tarol-svelte';
  import type { Column } from './column.js';
  import ListScreen from './ListScreen.svelte';
  import type { ListFilter } from './ListScreen.svelte';
  import type { ChosenValue } from './list-rows.js';
  import { referenceNames } from './names.svelte.js';
  import ScreenActions from './ScreenActions.svelte';
  import { getScreenContext, overrideOf } from './screen-context.js';
  import {
    asQuery,
    enumValues,
    formatValue,
    humanize,
    referencedAggregates,
    sortOf,
    targetOf,
    text,
    userIds,
    withPlace,
    withReference,
    withUser,
    type ListTabModel,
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
    /** The names of the sheets that the page shows itself, by their ids: a place on one is called so. */
    sheets?: Readonly<Record<string, string>> | undefined;
    /** The tab it opens on (the route's `?tab=`); "All" for none or an unknown key. */
    tab?: string | undefined;
  }

  type Row = Readonly<Record<string, unknown>>;

  let { screen, read, fixed, title: heading, sheets, tab: opened }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  // one page per read: the props never change while it lives (ScreenApp keys it by route)
  // svelte-ignore state_referenced_locally
  const shape = ctx.api.shapes.reads[read.request] ?? { kind: 'list', params: {}, fields: {} };
  // svelte-ignore state_referenced_locally
  const model = ctx.app.reads[read.request];
  // svelte-ignore state_referenced_locally
  const build = (ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>)[read.request];
  // a hidden column is in the rows for the app's own cells: it isn't shown, and nothing is read to name it
  const listed = model?.columns ?? Object.keys(shape.fields).filter((k) => k !== 'id');
  const hidden = new Set(listed.flatMap((c) => (typeof c === 'object' && c.hidden ? [c.name] : [])));
  const shown = <T,>(of: Readonly<Record<string, T>> = {}): Record<string, T> =>
    Object.fromEntries(Object.entries(of).filter(([c]) => !hidden.has(c)));
  const references = model?.references ?? {};
  const copies = shown(model?.copies);
  const Agg = model?.aggregate ?? '';
  const label = (name: string): string =>
    text(
      ctx.texts,
      [`field.${Agg}.${name}`, ...(copies[name] ? [`field.${Agg}.${copies[name]}`] : [])],
      humanize(name),
    );
  // a member typed User is shown by the person's name (S-15)
  const users = (model?.users ?? []).filter((u) => !hidden.has(u));
  const places = model?.places ?? {};
  const shapeOf = (name: string) => {
    const s = shape.fields[name];
    const place = places[name];
    if (place !== undefined || s?.type === 'place')
      return withPlace(s, place === undefined ? undefined : ctx.app.plans?.places[place], sheets);
    return users.includes(name) ? withUser(s) : withReference(s, references[name]);
  };
  // a reference column that a copied name follows is shown by the name (the id says nothing to a person)
  const followed = new Set(Object.values(copies));
  // a list inside a page leaves out what the page fixes: the column, and the names copied through it (Tarol Atlas 19)
  const isFixed = (c: string): boolean => fixed !== undefined && (c in fixed || (copies[c] ?? '') in fixed);
  const visible = listed
    .map((c) => (typeof c === 'object' ? c.name : c))
    .filter((c) => !hidden.has(c) && !followed.has(c) && !isFixed(c));
  // the model's references, and those inside the records a column shows (a fixed child's asset type), read once by name
  // and what the places are on
  const inRecords = Object.fromEntries(
    visible.flatMap((c) => {
      const f = shapeOf(c);
      return f && (f.type === 'place' || f.type === 'record' || (f.type === 'list' && f.of?.type === 'record'))
        ? [[c, f] as const]
        : [];
    }),
  );
  const names = referenceNames(ctx, referencedAggregates(inRecords, shown(references)));
  const columns: Column<Row>[] = visible.map((name) => {
    const s = shapeOf(name);
    const sort = sortOf(shape, name);
    return {
      key: name,
      header: label(name),
      text: (row: Row) => formatValue(row[name], name in places ? shapeOf(name) : s, ctx.texts, t, names, ctx.format),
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
  // svelte-ignore state_referenced_locally
  let tab = $state(opened !== undefined && tabs.some((x) => x.key === opened) ? opened : '*');
  const tabQuery = $derived(tabs.find((x) => x.key === tab)?.query ?? {});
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
          label: formatValue(v, item?.type === 'boolean' ? item : (named ?? item), ctx.texts, t, undefined, ctx.format),
        })),
      },
    ];
  });
  /** The page of the thing whose plan a place is on, unless that is the page it is shown on. */
  const placeHref = (v: unknown, name: string): string | undefined => {
    const s = shapeOf(name);
    const at = name in places ? targetOf(v, s) : undefined;
    return at && !s?.sheets?.[(v as { sheet: string }).sheet] ? ctx.href(at.aggregate, at.id) : undefined;
  };
  // a value the page fixes is no filter to choose (ListScreen hides those a tab fixes)
  const filters = allFilters.filter(({ key }: { readonly key: string }) => !(fixed && key in fixed));
  let chosen = $state<Readonly<Record<string, ChosenValue>>>({});
  let sort = $state<string | undefined>();
  let search = $state('');
  const part = $derived(search.trim());
  const query = $derived.by(() => {
    const q: Record<string, unknown> = { count: true, ...asQuery(shape, tabQuery), ...asQuery(shape, fixed ?? {}) };
    for (const [k, v] of Object.entries(chosen)) {
      // the screen's filters take one value each (no `multiple`): a list sends it as its set
      const one = typeof v === 'string' ? v : (v?.[0] ?? null);
      if (one === null || k in q) continue;
      const f = shape.filters?.[k];
      q[k] = f?.type === 'list' ? [one] : f?.type === 'boolean' ? one === 'true' : one;
    }
    if (sort) q['sort'] = sort;
    if (part) q['q'] = part;
    return q;
  });
  const rowKey = (r: Row): string => String(r['id']);
  const rows = list<Row>(() => build?.(query) ?? null, { key: rowKey });
  // the names of the users the page shows, in one call (S-15)
  $effect(() => {
    if (users.length > 0) ctx.wantUsers?.(rows.items.flatMap((r) => users.flatMap((u) => userIds(r[u]))));
  });

  const title = $derived(
    heading ??
      text(
        ctx.texts,
        [`read.${read.request.charAt(0).toUpperCase()}${read.request.slice(1)}`, screen.title],
        humanize(read.request),
      ),
  );
</script>

{#if !fixed}
  <ScreenActions {screen} read={read.request} />
{/if}
<ListScreen
  {title}
  level={fixed ? 2 : 1}
  {columns}
  {filters}
  list={rows}
  {rowKey}
  {tabs}
  tabText={(x: ListTabModel) => text(ctx.texts, [x.label], humanize(x.key))}
  bind:tab
  searchIn={model?.search?.map(label)}
  bind:search
  bind:chosen
  bind:sort
>
  {#snippet cell(row: Row, column: Column<Row>)}
    {const custom = $derived(overrideOf(ctx.overrides.cells, read.request, column.key))}
    {const ref = $derived(references[column.key])}
    {const via = $derived(copies[column.key])}
    {const on = $derived(placeHref(row[column.key], column.key))}
    {#if custom}
      {@render custom(row, column)}
    {:else if ref && typeof row[column.key] === 'string' && ctx.href(ref, String(row[column.key]))}
      <a href={ctx.href(ref, String(row[column.key]))}>{column.text?.(row)}</a>
    {:else if via && references[via] && typeof row[via] === 'string' && ctx.href(references[via], row[via])}
      <a href={ctx.href(references[via], row[via])}>{column.text?.(row)}</a>
    {:else if on}
      <a href={on}>{column.text?.(row)}</a>
    {:else if column.key === visible[0] && detail(String(row['id']))}
      <a href={detail(String(row['id']))}>{column.text?.(row)}</a>
    {:else}
      {column.text?.(row)}
    {/if}
  {/snippet}
</ListScreen>

<style>
  a {
    color: var(--t-color-accent);
  }
</style>
