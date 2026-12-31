<!--
  @component
  A list page: the title with "n of m", a search and a row of filter chips, the DataTable with sortable headers, and
  "Download CSV" of exactly the rows shown. A chip is a filter's button: it shows the label, or "label: value" when a value
  is chosen, and opens a menu of "All" and the values (with the number of rows each keeps over `rows`, a field to narrow
  them above 8); a `multiple` filter's menu has a checkbox per value and stays open, a row with any of them is kept ("label:
  first +n"); on a narrow screen the menu is a sheet at the bottom. "Clear filters" follows the chips while one is set.
  Over `rows` in memory everything runs in the browser: the filters keep the rows having the chosen value, the search
  keeps the rows with the text in any column's `text`, the headers sort by `sortBy`. Over a `list` the backend does it:
  `chosen` (bindable) holds the filters' values for the list's query, the headers select the backend sort, and the CSV
  has the rows loaded so far; with `searchIn` it has the search too, and `search` (bindable) follows the typing once it pauses.
  A read that failed is said above the rows, which are then those of the read before.
  With `tabs` (the model's tabs of fixed filters) it shows "All" and a tab each; a tab hides
  the chips of the filters it fixes. Over `rows` a tab keeps the rows whose filter of the same key has its value (one of
  its values for a set); over a `list` the caller puts the selected tab's `query` into the list's query (`tab`,
  bindable). `query` replaces the search field (an app's ListQuery). The rule over `rows` is `listRows` (list-rows.ts).
  Needs a ThemeRoot (texts).
-->
<script module lang="ts">
  import type { List } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import type { Column, SortDirection } from './column.js';
  import type { ChosenValue } from './list-rows.js';
  import type { ListTabModel } from './screens.js';

  /** A filter of a ListScreen: a choice of one value (several with `multiple`), or "All". */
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
    /**
     * Several values can be chosen; a row with any of them is kept (OR within the filter, AND across filters), and its
     * value in `chosen` is an array. Over a `list` the list's query must read several values.
     */
    readonly multiple?: boolean | undefined;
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
    /**
     * The chosen value per filter key, `null` for "All", an array for a `multiple` filter (bindable). Over a `list`, its
     * query reads them.
     */
    chosen?: Readonly<Record<string, ChosenValue>> | undefined;
    /** The search text as it is typed (bindable). Over a `list` with `searchIn`, its query reads it: `q: search.trim() || undefined`. */
    search?: string | null | undefined;
    /**
     * Over a `list` whose query takes a part of a text (Tarol-Net's `[Contains]`): shows the search, whose placeholder names these
     * (the labels of what the backend looks in). Over `rows` the search is always there.
     */
    searchIn?: readonly string[] | undefined;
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
    /** Replaces the search field, e.g. with a ListQuery bound to the same `chosen` and `search`. */
    query?: Snippet | undefined;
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
  import { Button, getMessages, Tabs } from '@clorat/tarol-design';
  import FilterChoice from './FilterChoice.svelte';
  import FilterPanel from './FilterPanel.svelte';
  import { sortRows } from './column.js';
  import { chosenValues, filterChoices, rowChosen, rowMatches, tabRows, tabValues } from './list-rows.js';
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
    searchIn,
    sort = $bindable(),
    sortDirection = $bindable(),
    csv,
    tabs = [],
    tab = $bindable('*'),
    tabText,
    query,
    list,
    rows,
  }: ListScreenProps<T> = $props();
  const t = getMessages();
  const id = $props.id();

  // the selected tab's fixed values; a tab hides the chips of the filters it fixes
  const fixedByTab = $derived(tabValues(tabs, tab));
  const shownFilters = $derived(filters.filter((f) => !fixedByTab.some((x) => x.key === f.key)));
  const textOf = (x: ListTabModel): string =>
    tabText?.(x) ?? (t.has?.(x.label) === true ? t(x.label) : humanize(x.key));
  // over rows a tab keeps the rows its filters have a value of; over a list the backend did
  const all = $derived(list ? list.items : tabRows(rows ?? [], filters, tabs, tab));
  const matches = (r: T): boolean => rowMatches(r, columns, search);
  // a filter's values with the number of rows each keeps, given the search and the other filters (over rows only)
  const counted = (f: ListFilter): { value: string; label: string; count?: number }[] => {
    if (list || !f.values) return filterChoices(all, f);
    const base = all.filter((r) => matches(r) && rowChosen(r, shownFilters, chosen, f.key));
    return filterChoices(all, f).map((c) => ({
      ...c,
      count: base.filter((r) => f.values?.(r).includes(c.value)).length,
    }));
  };
  const active = $derived(shownFilters.filter((f) => chosenValues(chosen[f.key]).length > 0));
  const valueText = (f: ListFilter): string => {
    const [v = '', ...more] = chosenValues(chosen[f.key]);
    const first = f.options?.find((o) => o.value === v)?.label ?? f.textOf?.(v) ?? v;
    return more.length > 0 ? `${first} +${String(more.length)}` : first;
  };
  // over a list every text is a request: it is sent once the typing pauses
  let pause: ReturnType<typeof setTimeout> | undefined;
  const searched = (e: Event & { readonly currentTarget: HTMLInputElement }): void => {
    const { value } = e.currentTarget;
    clearTimeout(pause);
    if (list) pause = setTimeout(() => (search = value), 150);
    else search = value;
  };
  const setFilter = (key: string, v: ChosenValue): void => {
    chosen = { ...chosen, [key]: v };
  };
  const clearAll = (): void => {
    chosen = Object.fromEntries(Object.keys(chosen).map((k) => [k, null]));
  };
  // over rows: the rows with a chosen value of every filter and the search text in a column's text (listRows)
  const kept = $derived(list ? all : all.filter((r) => rowChosen(r, shownFilters, chosen) && matches(r)));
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

{#snippet choice(f: ListFilter, close: () => void)}
  <FilterChoice
    label={f.label}
    options={counted(f)}
    multiple={f.multiple === true}
    bind:value={
      () => chosenValues(chosen[f.key]),
      (v) => {
        setFilter(f.key, v.length === 0 ? null : f.multiple === true ? v : (v[0] ?? null));
      }
    }
    onchosen={close}
  />
{/snippet}

{#snippet chip(f: ListFilter)}
  {const on = $derived(chosenValues(chosen[f.key]).length > 0)}
  <FilterPanel
    title={f.label}
    triggerClass="t-list-chip"
    active={on}
    triggerLabel={on ? `${f.label}: ${valueText(f)}` : undefined}
  >
    {#snippet trigger()}
      {#if on}{f.label}: <strong>{valueText(f)}</strong>{:else}{f.label}{/if}
      <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
        <path d="M1 3l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.5" />
      </svg>
    {/snippet}
    {#snippet children(close: () => void)}
      {@render choice(f, close)}
    {/snippet}
  </FilterPanel>
{/snippet}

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
    {#if !list || shownFilters.length > 0 || searchIn}
      <div class="t-list-bar">
        {#if query}
          {@render query()}
        {:else if !list || searchIn}
          <input
            class="t-list-search"
            type="search"
            placeholder={t('ui.search') + (searchIn ? `: ${searchIn.join(', ')}` : '')}
            aria-label={t('ui.search')}
            maxlength={list ? 100 : undefined}
            value={search}
            oninput={searched}
          />
        {/if}
        {#if shownFilters.length > 0}
          <div class="t-list-chips">
            {#each shownFilters as f (f.key)}
              {@render chip(f)}
            {/each}
            {#if active.length > 0}
              <button type="button" class="t-list-clear" onclick={clearAll}>{t('ui.clearFilters')}</button>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
    {#if list?.violation}
      <!-- the rows below are those of the read before -->
      <p class="t-list-error" role="alert">
        {t(list.violation.kind === 'error' ? list.violation.code : 'error.generic')}
      </p>
    {/if}
    {#if shown.length === 0 && (!list || (list.ready && !list.loading && !list.violation))}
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
  .t-list-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    margin-block: var(--t-space-3);
  }
  .t-list-search {
    box-sizing: border-box;
    flex: 1 1 12rem;
    max-inline-size: 22rem;
    min-block-size: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
  }
  .t-list-search:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 1px;
  }
  .t-list-chips {
    display: flex;
    gap: var(--t-space-2);
    overflow-x: auto;
    scrollbar-width: none;
    flex: 0 1 auto;
    min-inline-size: 0;
    padding-block: 2px;
  }
  @media (max-width: 40rem) {
    .t-list-chips {
      flex-basis: 100%;
      order: 3;
    }
  }
  :global(.t-list-chip) {
    display: inline-flex;
    align-items: center;
    gap: var(--t-space-1);
    flex: none;
    min-block-size: 2.25rem;
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: 999px;
    background: var(--t-color-bg);
    white-space: nowrap;
  }
  :global(button.t-list-chip.t-fp-active) {
    border-color: var(--t-color-accent);
    background: var(--t-color-accent);
    color: var(--t-color-accent-fg);
  }
  :global(.t-list-chip:focus-visible),
  .t-list-clear:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 2px;
  }
  .t-list-clear {
    flex: none;
    white-space: nowrap;
    padding: 0 var(--t-space-2);
    min-block-size: 2.25rem;
    border: 0;
    background: none;
    color: var(--t-color-accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  .t-list-empty {
    color: var(--t-color-fg-muted);
  }
  .t-list-error {
    color: var(--t-color-danger);
  }
</style>
