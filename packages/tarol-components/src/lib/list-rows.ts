// ListScreen's rule for the rows it keeps over `rows` in memory, exported so that an app can keep the same rows elsewhere
// (Tarol Atlas's "Show on map", suggestion 25) and so that ListQuery names the same choices. Pure; ListScreen uses it.
import type { Column } from './column.js';
import type { ListTabModel } from './screens.js';

/** A filter as the rule reads it (ListScreen's `ListFilter`). */
export interface RowFilter<T> {
  /** The key of its value in `chosen`. */
  readonly key: string;
  /** The values a row has; the row is kept when one of them is chosen. Without it the filter keeps every row. */
  values?(row: T): readonly string[];
  /** The choices, when they are not the rows' values. */
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  /** A value's text (default: the value). */
  textOf?(value: string): string;
}

/** A filter's chosen value(s): one value, several (a `multiple` filter: a row with any of them), or `null` for "All". */
export type ChosenValue = string | readonly string[] | null;

/** What a person chose on a list: the bindable `chosen`, `search` and `tab` of ListScreen. */
export interface RowState {
  /** The chosen value(s) per filter key. */
  readonly chosen?: Readonly<Record<string, ChosenValue | undefined>> | undefined;
  /** The search text, matched case-insensitively against the columns' `text`. */
  readonly search?: string | null | undefined;
  /** The selected tab's key, `*` (or absent) for "All". */
  readonly tab?: string | undefined;
}

/** The values of a filter's choice as a list: `[]` for "All". */
export function chosenValues(v: ChosenValue | undefined): readonly string[] {
  return v == null ? [] : typeof v === 'string' ? [v] : v;
}

/** The selected tab's fixed values per filter key, each a set of texts. */
export function tabValues(tabs: readonly ListTabModel[], tab: string | undefined): { key: string; values: string[] }[] {
  return Object.entries(tabs.find((x) => x.key === tab)?.query ?? {}).map(([key, v]) => ({
    key,
    values: (Array.isArray(v) ? (v as unknown[]) : [v]).map(String),
  }));
}

/** The rows a tab keeps: those whose filter of each key the tab fixes has one of its values. */
export function tabRows<T>(
  rows: readonly T[],
  filters: readonly RowFilter<T>[],
  tabs: readonly ListTabModel[],
  tab: string | undefined,
): T[] {
  const fixed = tabValues(tabs, tab);
  return rows.filter((r) =>
    fixed.every(({ key, values }) => {
      const f = filters.find((x) => x.key === key);
      return !f?.values || f.values(r).some((v) => values.includes(v));
    }),
  );
}

/** Whether a row has the search text (case-insensitive) in a column's `text`. */
export function rowMatches<T>(row: T, columns: readonly Column<T>[], search: string | null | undefined): boolean {
  const needle = (search ?? '').trim().toLocaleLowerCase();
  return needle === '' || columns.some((c) => c.text?.(row).toLocaleLowerCase().includes(needle));
}

/** Whether a row has one of the chosen values of every filter but `except` (a filter the tab fixes is the tab's). */
export function rowChosen<T>(
  row: T,
  filters: readonly RowFilter<T>[],
  chosen: RowState['chosen'],
  except?: string,
): boolean {
  return filters.every((f) => {
    const want = chosenValues(chosen?.[f.key]);
    return f.key === except || want.length === 0 || !f.values || f.values(row).some((v) => want.includes(v));
  });
}

/**
 * The rows ListScreen shows over `rows`, unsorted: the selected tab's, then those with one of the chosen values of every
 * filter the tab doesn't fix (OR within a filter, AND across), then those with the search text in a column's `text`.
 */
export function listRows<T>(
  rows: readonly T[],
  columns: readonly Column<T>[],
  filters: readonly RowFilter<T>[],
  state: RowState,
  tabs: readonly ListTabModel[] = [],
): T[] {
  const fixed = new Set(tabValues(tabs, state.tab).map((x) => x.key));
  const open = filters.filter((f) => !fixed.has(f.key));
  return tabRows(rows, filters, tabs, state.tab).filter(
    (r) => rowChosen(r, open, state.chosen) && rowMatches(r, columns, state.search),
  );
}

/** A filter's choices: its `options`, else the rows' distinct values by their text. */
export function filterChoices<T>(rows: readonly T[], f: RowFilter<T>): { value: string; label: string }[] {
  return f.options
    ? [...f.options]
    : [...new Set(rows.flatMap((r) => f.values?.(r) ?? []))]
        .map((value) => ({ value, label: f.textOf?.(value) ?? value }))
        .sort((a, b) => a.label.localeCompare(b.label));
}
