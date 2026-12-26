<!--
  @component
  A screen's figures (a start page): each the number of rows of a list with fixed query values, counted by the backend
  (`count`), and with `by` the rows per value of one of its filters (`facets`, Tarol-Net queries.md §28), the most frequent
  first. No row is read, so a figure stays right past a list's 200 rows. A figure links to its list, on its tab when it
  names one (`#/sites?tab=open`); a value is named as the list names it (an enum's text, a referenced record's name).
  Needs a ScreenApp.
-->
<script lang="ts">
  import type { Page } from '@clorat/tarol-client';
  import { getMessages } from '@clorat/tarol-design';
  import { query, type ReadRequest } from '@clorat/tarol-svelte';
  import { referenceNames } from './names.svelte.js';
  import { getScreenContext } from './screen-context.js';
  import { figureQuery, formatValue, humanize, listRoute, text, type FieldShape, type FigureModel } from './screens.js';

  interface Props {
    /** The figures, in the model's order. */
    figures: readonly FigureModel[];
    /** The section's accessible name (ScreenApp gives the screen's title). */
    label: string;
  }

  let { figures, label }: Props = $props();
  const t = getMessages();
  const ctx = getScreenContext();
  const requests = ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>;

  // the shape of a figure's values: its filter's (an item of a set filter), an id of the aggregate the column refers to;
  // an enum is named by the row field's enum, as ScreenList names a filter's values (a query's inline enum has no name)
  const shapeOf = (f: FigureModel): FieldShape | undefined => {
    if (!f.by) return undefined;
    const read = ctx.api.shapes.reads[f.request];
    const filter = read?.filters?.[f.by];
    const item = filter?.type === 'list' ? filter.of : filter;
    const refers = ctx.app.reads[f.request]?.references?.[f.by];
    if (refers) return { type: 'id', id: refers };
    const field = read?.fields[f.by];
    const named = field?.type === 'list' ? field.of : field;
    return item?.type === 'enum' && !item.enum && named?.type === 'enum' && named.enum ? named : item;
  };
  // one read per figure, made once: ScreenApp keys the page by its route
  // svelte-ignore state_referenced_locally
  const items = figures.map((f) => ({
    f,
    shape: shapeOf(f),
    read: query<Page<unknown>>(() => requests[f.request]?.(figureQuery(f)) ?? null),
  }));
  const name = referenceNames(
    ctx,
    items.flatMap((x) => (x.shape?.type === 'id' && x.shape.id ? [x.shape.id] : [])),
  );
  const count = (n: number): string => formatValue(n, { type: 'integer' }, ctx.texts, t, undefined, ctx.format);
</script>

<section class="t-figures" aria-label={label}>
  <ul>
    {#each items as { f, shape, read } (f.key)}
      {const route = $derived(listRoute(ctx.app.screens, f.request, f.tab))}
      {const total = $derived(read.value?.total)}
      {const values = $derived(f.by ? (read.value?.facets?.[f.by] ?? []) : [])}
      {const title = $derived(text(ctx.texts, [f.label], humanize(f.key)))}
      <li class="t-figure" aria-busy={!read.ready}>
        <svelte:element this={route ? 'a' : 'span'} class="t-figure-head" href={route ? ctx.link(route) : undefined}>
          <span class="t-figure-value">{total === undefined ? '…' : count(total)}</span>
          <span class="t-figure-label">{title}</span>
        </svelte:element>
        {#if read.violation}
          <p class="t-figure-error" role="alert">
            {t(read.violation.kind === 'error' ? read.violation.code : 'error.generic')}
          </p>
        {:else if values.length > 0}
          <ul class="t-figure-by" aria-label={title}>
            {#each values as v (String(v.value))}
              <li>
                <span>
                  {v.value === null ? t('ui.figureNone') : formatValue(v.value, shape, ctx.texts, t, name, ctx.format)}
                </span>
                <span class="t-figure-count">{count(v.count)}</span>
              </li>
            {/each}
            {#if f.by && read.value?.facetsCapped?.includes(f.by)}
              <li class="t-figure-more">{t('ui.figureMore')}</li>
            {/if}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  .t-figures > ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--t-space-4);
    margin: 0 0 var(--t-space-6);
    padding: 0;
    list-style: none;
  }
  .t-figure {
    padding: var(--t-space-4);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
  }
  .t-figure-head {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
    color: inherit;
    text-decoration: none;
  }
  .t-figure-value {
    font-size: var(--t-text-xl);
    font-weight: var(--t-weight-bold);
    font-variant-numeric: tabular-nums;
  }
  .t-figure-label {
    color: var(--t-color-accent);
    text-decoration: underline;
  }
  .t-figure-by {
    margin: var(--t-space-3) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--t-text-sm);
  }
  .t-figure-by li {
    display: flex;
    justify-content: space-between;
    gap: var(--t-space-2);
    padding: var(--t-space-1) 0;
    border-top: 1px solid var(--t-color-border);
  }
  .t-figure-count {
    font-variant-numeric: tabular-nums;
  }
  .t-figure-more,
  .t-figure-error {
    color: var(--t-color-fg-muted);
  }
</style>
