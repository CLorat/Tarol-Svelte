<!--
  @component
  A table over a keyset `list(...)`: column headers that switch the backend sort, a "load more" button for the next page,
  and virtual scrolling above `virtualizeAbove` rows (only the visible rows are in the DOM). Or over `rows` in memory
  (rows the app computed: a join, a count): the headers sort in the browser by the column's `sortBy`, a second click
  reverses. Cells are a snippet, so any formatting or component fits; without one a cell is the column's `text`. It is a WAI-ARIA data grid: one tab stop; arrow keys move between cells, Home/End to the
  row's ends, Ctrl+Home/End to the first and last cell, Page Up/Down by 10 rows (scrolling virtual rows into the DOM). A
  cell with one widget (a link, a button, the sort button) focuses that widget instead of the cell.
-->
<script module lang="ts">
  import type { List } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import type { Column, SortDirection } from './column.js';

  /** The props of DataTable: the common ones and either `list` or `rows`. */
  export type DataTableProps<T> = {
    /** The columns, in order. (`NoInfer`: a `Column[]` of an app, i.e. `Column<unknown>`, does not widen `T`.) */
    columns: readonly Column<NoInfer<T>>[];
    /** Renders one cell. Default: the column's `text` of the row. */
    cell?: Snippet<[NoInfer<T>, Column<NoInfer<T>>]> | undefined;
    /** A stable key per row (usually the id). */
    rowKey: (row: T) => string;
    /** The table's accessible name (the app's own text). */
    caption: string;
    /**
     * The sort in use (bindable). Over a `list`: the backend sort value, which the list's request should read. Over
     * `rows`: the key of the sorted column (none: the rows' own order).
     */
    sort?: string | undefined;
    /** The direction of the sort over `rows` (bindable); default the column's `sortFirst`. Unused over a `list`. */
    sortDirection?: SortDirection | undefined;
    /** Render only visible rows when there are more than this. Default 200 (docs/migration/design.md). */
    virtualizeAbove?: number | undefined;
    /**
     * Shows only the rows it keeps (a client-side narrowing the backend's equality filters cannot express, e.g. a time
     * range); paging, `hasMore` and `more()` stay the list's. Default: every row.
     */
    filter?: ((row: T) => boolean) | undefined;
    /** The fixed row height in px used for virtual scrolling. Default 40. */
    rowHeight?: number | undefined;
    /** The height of the scroll area when virtualized. Default `70vh`. */
    maxHeight?: string | undefined;
  } & (
    | {
        /** The list from `list(...)`: backend sort, paging with "load more". */
        list: List<T>;
        rows?: undefined;
      }
    | {
        /** Rows in memory, sorted in the browser by the columns' `sortBy`; no paging. */
        rows: readonly T[];
        list?: undefined;
      }
  );

  const focusable = 'a[href], button, input, select, textarea, [tabindex]:not(td):not(th)';
</script>

<script lang="ts" generics="T">
  import { Button, getMessages } from '@clorat/tarol-design';
  import { tick, untrack } from 'svelte';
  import { sortRows } from './column.js';

  let {
    list,
    rows: given,
    filter,
    columns,
    cell,
    rowKey,
    caption,
    sort = $bindable(),
    sortDirection = $bindable(),
    virtualizeAbove = 200,
    rowHeight = 40,
    maxHeight = '70vh',
  }: DataTableProps<T> = $props();
  const source = $derived(list ? list.items : (given ?? []));
  const kept = $derived(filter ? source.filter(filter) : source);
  // over rows: the sorted column and its direction (a list is sorted by the backend)
  const sorted = $derived(list ? undefined : columns.find((c) => c.sortBy && c.key === sort));
  const direction = $derived<SortDirection>(sortDirection ?? sorted?.sortFirst ?? 'ascending');
  const rows = $derived(sortRows(kept, sorted, direction));
  // a header's sort state: undefined (not sortable), or whether it is the sort in use and its direction
  const sortOf = (c: (typeof columns)[number]): { on: boolean; direction: SortDirection } | undefined =>
    list
      ? c.sort && {
          on: !!sort && (sort === c.sort.value || sort === c.sort.reverse),
          // the other way when the sort in use is the column's reverse one
          direction:
            (c.sort.direction === 'ascending') === (!!sort && sort === c.sort.reverse) ? 'descending' : 'ascending',
        }
      : c.sortBy && { on: sort === c.key, direction: sort === c.key ? direction : (c.sortFirst ?? 'ascending') };
  function sortBy(c: (typeof columns)[number]): void {
    if (list) sort = sort === c.sort?.value ? (c.sort?.reverse ?? sort) : c.sort?.value;
    else if (sort === c.key) sortDirection = direction === 'ascending' ? 'descending' : 'ascending';
    else {
      sort = c.key;
      sortDirection = c.sortFirst ?? 'ascending';
    }
  }

  const t = getMessages();
  let scrollTop = $state(0);
  let viewport = $state(0);
  const virtual = $derived(rows.length > virtualizeAbove);
  const overscan = 10;
  const first = $derived(virtual ? Math.max(0, Math.floor(scrollTop / rowHeight) - overscan) : 0);
  const last = $derived(
    virtual ? Math.min(rows.length, Math.ceil((scrollTop + viewport) / rowHeight) + overscan) : rows.length,
  );
  const visible = $derived(rows.slice(first, last));

  // the active cell: row 0 is the header, rows 1… the data rows (aria-rowindex - 1)
  let active = $state({ row: 0, col: 0 });
  let table = $state<HTMLTableElement>();
  let scroller = $state<HTMLDivElement>();

  // the active row's key: a live update may move or re-sort rows under the keyboard user (frontend-ease.md §B, 5c)
  let activeKey: unknown;
  const keyAt = (row: number): unknown => {
    const item = rows[row - 1];
    return row > 0 && item !== undefined ? rowKey(item) : undefined;
  };
  let focusWithin = false;
  $effect.pre(() => {
    // before every new set of rows is rendered (reading the rows tracks them)
    focusWithin = rows.length > 0 && !!table?.contains(table.ownerDocument.activeElement);
  });
  $effect(() => {
    const items = rows; // runs after every new set of rows; the active cell is read, not tracked
    untrack(() => {
      if (activeKey === undefined || active.row === 0) return;
      const index = items.findIndex((r) => rowKey(r) === activeKey);
      const row = index < 0 ? Math.min(active.row, items.length) : index + 1;
      // moving a focused row's node blurs it: put focus back on the same row (or the same place when it is gone)
      if (focusWithin && !table?.contains(table.ownerDocument.activeElement)) void move(row, active.col);
      else if (row !== active.row) active = { row, col: active.col };
    });
  });

  const cellAt = (row: number, col: number): HTMLElement | undefined =>
    table?.querySelector<HTMLTableRowElement>(`tr[aria-rowindex="${String(row + 1)}"]`)?.cells[col];

  // one tab stop: only the active cell (or its widget) is in the tab order
  $effect(() => {
    const { row, col } = active;
    // reading the rendered rows and columns reruns this when they change
    if (!table || visible.length + columns.length === 0) return;
    for (const cell of table.querySelectorAll<HTMLElement>('th, td')) {
      const on = cell === cellAt(row, col);
      const widgets = cell.querySelectorAll<HTMLElement>(focusable);
      for (const w of widgets) w.tabIndex = on ? 0 : -1;
      cell.tabIndex = on && widgets.length === 0 ? 0 : -1;
    }
  });

  async function move(row: number, col: number): Promise<void> {
    const count = rows.length;
    active = { row: Math.max(0, Math.min(count, row)), col: Math.max(0, Math.min(columns.length - 1, col)) };
    activeKey = keyAt(active.row);
    if (virtual && scroller && active.row > 0) {
      // bring the row into the rendered window before focusing it
      const top = (active.row - 1) * rowHeight;
      const header = rowHeight;
      if (top < scroller.scrollTop) scroller.scrollTop = top;
      else if (top + rowHeight > scroller.scrollTop + viewport - header)
        scroller.scrollTop = top + 2 * rowHeight - viewport;
      scrollTop = scroller.scrollTop;
    }
    await tick();
    const cell = cellAt(active.row, active.col);
    (cell?.querySelector<HTMLElement>(focusable) ?? cell)?.focus();
  }

  function keydown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement;
    // keys typed into a field inside a cell belong to the field
    if (target.matches('input, select, textarea')) return;
    const cell = target.closest('td, th');
    const row = Number(cell?.parentElement?.getAttribute('aria-rowindex') ?? 1) - 1;
    const col = (cell as HTMLTableCellElement | null)?.cellIndex ?? 0;
    const end = columns.length - 1;
    const map: Record<string, [number, number] | undefined> = {
      ArrowDown: [row + 1, col],
      ArrowUp: [row - 1, col],
      ArrowRight: [row, col + 1],
      ArrowLeft: [row, col - 1],
      Home: e.ctrlKey ? [0, 0] : [row, 0],
      End: e.ctrlKey ? [rows.length, end] : [row, end],
      PageDown: [row + 10, col],
      PageUp: [row - 10, col],
    };
    const to = map[e.key];
    if (!to) return;
    e.preventDefault();
    void move(to[0], to[1]);
  }
</script>

<div
  bind:this={scroller}
  class="t-table-scroll"
  style:max-height={virtual ? maxHeight : undefined}
  style:overflow-y={virtual ? 'auto' : undefined}
  bind:clientHeight={viewport}
  onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}
>
  <table
    bind:this={table}
    class="t-table"
    role="grid"
    aria-rowcount={rows.length + 1}
    aria-busy={list?.loading === true || undefined}
    onkeydown={keydown}
    onfocusin={(e) => {
      const cell = (e.target as HTMLElement).closest<HTMLTableCellElement>('td, th');
      const row = Number(cell?.parentElement?.getAttribute('aria-rowindex') ?? 0) - 1;
      if (cell && row >= 0) {
        active = { row, col: cell.cellIndex };
        activeKey = keyAt(row);
      }
    }}
  >
    <caption class="t-visually-hidden">{caption}</caption>
    <thead>
      <tr aria-rowindex="1">
        {#each columns as c (c.key)}
          {const s = $derived(sortOf(c))}
          <th
            scope="col"
            style:width={c.width}
            style:text-align={c.align === 'end' ? 'end' : undefined}
            aria-sort={s?.on ? s.direction : undefined}
          >
            {#if s}
              <button
                type="button"
                class="t-sort"
                aria-pressed={s.on}
                onclick={() => {
                  sortBy(c);
                }}
              >
                {c.header}
                {#if s.on}
                  <span class="t-visually-hidden">
                    ({t(s.direction === 'descending' ? 'ui.sortDescending' : 'ui.sortAscending')})
                  </span>
                  <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
                    <path
                      d={s.direction === 'descending' ? 'M1 3l4 4 4-4' : 'M1 7l4-4 4 4'}
                      stroke="currentColor"
                      fill="none"
                      stroke-width="1.5"
                    />
                  </svg>
                {/if}
              </button>
            {:else}
              {c.header}
            {/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#if first > 0}<tr aria-hidden="true" style:height="{first * rowHeight}px"></tr>{/if}
      {#each visible as row, i (rowKey(row))}
        <tr aria-rowindex={first + i + 2} style:height={virtual ? `${String(rowHeight)}px` : undefined}>
          {#each columns as c (c.key)}
            <td class={{ 't-wrap': c.wrap }} style:text-align={c.align === 'end' ? 'end' : undefined}>
              {#if cell}{@render cell(row, c)}{:else}{c.text?.(row)}{/if}
            </td>
          {/each}
        </tr>
      {/each}
      {#if last < rows.length}<tr aria-hidden="true" style:height="{(rows.length - last) * rowHeight}px"></tr>{/if}
    </tbody>
  </table>
</div>
{#if list?.hasMore}
  <div class="t-table-more">
    <Button variant="secondary" loading={list.loading} onclick={() => list.more()}>{t('ui.more')}</Button>
  </div>
{/if}

<style>
  .t-table-scroll {
    overflow-x: auto;
  }
  .t-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--t-text-sm);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: var(--t-space-2) var(--t-space-3);
    border-bottom: 1px solid var(--t-color-border);
    text-align: start;
    white-space: nowrap;
  }
  td.t-wrap {
    white-space: normal;
  }
  th {
    position: sticky;
    top: 0;
    background: var(--t-color-bg);
    color: var(--t-color-fg-muted);
    font-weight: var(--t-weight-medium);
  }
  .t-sort {
    display: inline-flex;
    align-items: center;
    gap: var(--t-space-1);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .t-sort[aria-pressed='true'] {
    color: var(--t-color-fg);
  }
  td:focus-visible,
  th:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  .t-table-more {
    display: flex;
    justify-content: center;
    padding: var(--t-space-3);
  }
  .t-visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
