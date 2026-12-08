<!--
  @component
  A list page: the title with "n of m", a row of filters (each with an "All" entry), a search, the DataTable with
  sortable headers, and "Download CSV" of exactly the rows shown. Over `rows` in memory everything runs in the browser:
  the filters keep the rows having the chosen value, the search keeps the rows with the text in any column's `text`, the
  headers sort by `sortBy`. Over a `list` the backend does it: `chosen` (bindable) holds the filters' values for the
  list's query, the headers select the backend sort, and the CSV has the rows loaded so far. With `tabs` (the model's tabs
  of fixed filters) it shows "All" and a tab each; a tab hides the filters it fixes. Over `rows` a tab keeps the rows whose
  filter of the same key has its value (one of its values for a set); over a `list` the caller puts the selected tab's
  `query` into the list's query (`tab`, bindable). Needs a ThemeRoot (texts).
-->
<script module lang="ts">
  import type { List } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import type { Column, SortDirection } from './column.js';
  import type { ListTabModel } from './screens.js';

  /** A filter of a ListScreen: a choice of one value, or "All". */
  export interface ListFilter<T = unknown> {
    /** A stable key: the key of its value in `chosen`. */
    readonly key: string;
    /** The visible label (the app's own, translated). */
    readonly label: string;
    /** Over `rows`: the values a row has (several, e.g. its frameworks); the row is kept when one is the chosen value. */
    values?(row: T): readonly string[];
    /** The choices. Default: the distinct `values` of the rows, sorted by their text. Over a `list`: give them. */
    readonly options?: readonly { readonly value: string; readonly label: string }[];
    /** The text of a value for the default choices. Default: the value. */
    textOf?(value: string): string;
  }

  /** The props of ListScreen: the common ones and either `list` or `rows`. */
  export type ListScreenProps<T> = {
    /** The page's heading (`h1`, or `h2` with `level` 2). */
    title: string;
    /** The heading's level: 2 for a list inside another page (a detail's related list). Default 1. */
    level?: 1 | 2 | undefined;
    /** The columns: `text` is the cell, the search text and the CSV value; `sortBy` (rows) or `sort` (list) sorts. */
    columns: readonly Column<NoInfer<T>>[];
    /** The filters, in order. */
    filters?: readonly ListFilter<NoInfer<T>>[] | undefined;
    /** A stable key per row (usually the id). */
    rowKey: (row: T) => string;
    /** Renders one cell. Default: the column's `text`. */
    cell?: Snippet<[NoInfer<T>, Column<NoInfer<T>>]> | undefined;
    /** The chosen value per filter key, `null` for "All" (bindable). Over a `list`, its query reads them. */
    chosen?: Readonly<Record<string, string | null>> | undefined;
    /** The search text (bindable). Over `rows` only: a list has no text filter (use SearchBox). */
    search?: string | null | undefined;
    /** The sort (bindable), as DataTable's `sort`. */
    sort?: string | undefined;
    /** The sort direction over `rows` (bindable), as DataTable's `sortDirection`. */
    sortDirection?: SortDirection | undefined;
    /** The CSV file's name without `.csv`; without it there is no "Download CSV". */
    csv?: string | undefined;
    /**
     * Tabs of fixed filters (the manifest's `ListTabModel`s: `read.tabs`), after "All". Over `rows` a tab keeps the rows
     * whose filter of each key in its `query` has the value; over a `list` the caller's query reads the tab's `query`.
     */
    tabs?: readonly ListTabModel[] | undefined;
    /** The selected tab's key, `*` for "All" (bindable). */
    tab?: string | undefined;
    /** A tab's text. Default: its `label` from the messages, else its key in words. */
    tabText?: ((tab: ListTabModel) => string) | undefined;
  } & (
    | {
        /** Rows in memory: filtered, searched and sorted in the browser. */
        rows: readonly T[];
        list?: undefined;
      }
    | {
        /** The list from `list(...)`: its query reads `chosen` and `sort`. */
        list: List<T>;
        rows?: undefined;
      }
  );
</script>

<script lang="ts" generics="T">
  import { Button, getMessages, Select, Tabs, TextField } from '@clorat/tarol-design';
  import { sortRows } from './column.js';
  import { toCsv } from './csv.js';
  import DataTable from './DataTable.svelte';
  import { humanize } from './screens.js';

  let {
    title,
    level = 1,
    columns,
    filters = [],
    rowKey,
    cell,
    chosen = $bindable({}),
    search = $bindable(''),
    sort = $bindable(),
    sortDirection = $bindable(),
    csv,
    tabs = [],
    tab = $bindable('*'),
    tabText,
    list,
    rows,
  }: ListScreenProps<T> = $props();
  const t = getMessages();
  const id = $props.id();

  // the selected tab's fixed values, each a set of texts (a filter's values are texts)
  const fixedByTab = $derived(
    Object.entries(tabs.find((x) => x.key === tab)?.query ?? {}).map(([key, v]) => ({
      key,
      values: (Array.isArray(v) ? (v as unknown[]) : [v]).map(String),
    })),
  );
  const shownFilters = $derived(filters.filter((f) => !fixedByTab.some((x) => x.key === f.key)));
  const textOf = (x: ListTabModel): string =>
    tabText?.(x) ?? (t.has?.(x.label) === true ? t(x.label) : humanize(x.key));
  // over rows a tab keeps the rows its filters have a value of; over a list the backend did
  const all = $derived(
    list
      ? list.items
      : (rows ?? []).filter((r) =>
          fixedByTab.every(({ key, values }) => {
            const f = filters.find((x) => x.key === key);
            return !f?.values || f.values(r).some((v) => values.includes(v));
          }),
        ),
  );
  const choices = (f: (typeof filters)[number]): readonly { value: string; label: string }[] =>
    f.options ??
    [...new Set(all.flatMap((r) => f.values?.(r) ?? []))]
      .map((value) => ({ value, label: f.textOf?.(value) ?? value }))
      .sort((a, b) => a.label.localeCompare(b.label));
  const needle = $derived((search ?? '').trim().toLocaleLowerCase());
  // over rows: the rows that have every chosen value and contain the search text in a column's text
  const kept = $derived(
    list
      ? all
      : all.filter(
          (r) =>
            shownFilters.every((f) => {
              const want = chosen[f.key];
              return want == null || !f.values || f.values(r).includes(want);
            }) &&
            (needle === '' || columns.some((c) => c.text?.(r).toLocaleLowerCase().includes(needle))),
        ),
  );
  // the rows in the table's order, for the CSV (DataTable sorts the same way)
  const shown = $derived.by(() => {
    if (list) return kept;
    const column = columns.find((c) => c.sortBy && c.key === sort);
    return sortRows(kept, column, sortDirection ?? column?.sortFirst ?? 'ascending');
  });
  const total = $derived(list ? list.total : all.length);
  const source = $derived(list ? { list } : { rows: kept });

  function download(): void {
    // a byte order mark, so spreadsheet programs read the file as UTF-8
    const blob = new Blob(['﻿', toCsv(columns, shown)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${csv ?? ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

{#if tabs.length > 0}
  <Tabs
    tabs={[{ id: '*', label: t('ui.allRows') }, ...tabs.map((x) => ({ id: x.key, label: textOf(x) }))]}
    bind:selected={tab}
    label={title}
  >
    {@render body()}
  </Tabs>
{:else}
  {@render body()}
{/if}

{#snippet body()}
  <section class="t-list" aria-labelledby="{id}-title" aria-busy={list?.loading === true || undefined}>
    <header class="t-list-header">
      <svelte:element this={level === 2 ? 'h2' : 'h1'} id="{id}-title" class="t-list-title">{title}</svelte:element>
      <p class="t-list-count" aria-live="polite">
        {total === undefined
          ? t('ui.countLoaded', { shown: shown.length })
          : t('ui.count', { shown: shown.length, total })}
      </p>
      {#if csv !== undefined}
        <Button variant="secondary" onclick={download}>{t('ui.csv')}</Button>
      {/if}
    </header>
    {#if !list || shownFilters.length > 0}
      <div class="t-list-filters">
        {#if !list}
          <TextField label={t('ui.search')} type="search" bind:value={search} />
        {/if}
        {#each shownFilters as f (f.key)}
          <Select
            label={f.label}
            options={choices(f)}
            anyLabel={t('ui.any')}
            bind:value={() => chosen[f.key] ?? null, (v) => (chosen = { ...chosen, [f.key]: v })}
          />
        {/each}
      </div>
    {/if}
    {#if shown.length === 0 && (!list || (list.ready && !list.loading))}
      <p class="t-list-empty">{t('ui.noResults')}</p>
    {:else}
      <DataTable {...source} {columns} {cell} {rowKey} caption={title} bind:sort bind:sortDirection />
    {/if}
  </section>
{/snippet}

<style>
  .t-list-header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--t-space-4);
  }
  .t-list-title {
    margin: 0;
    font-size: var(--t-text-xl);
  }
  h2.t-list-title {
    font-size: var(--t-text-lg);
  }
  .t-list-count {
    margin: 0;
    margin-inline-end: auto;
    color: var(--t-color-fg-muted);
  }
  .t-list-filters {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: var(--t-space-3);
    margin-block: var(--t-space-4);
  }
  .t-list-empty {
    color: var(--t-color-fg-muted);
  }
</style>
