/** The direction of a sort. */
export type SortDirection = 'ascending' | 'descending';

/**
 * A column of a DataTable over rows of type `T`. A table over a `list` sorts by `sort` (the backend's); a table over
 * `rows` sorts by `sortBy` (in the browser). `text` is the cell when there is no `cell` snippet, the CSV value and what
 * a ListScreen searches. The row functions are method signatures, so a `Column<Row>` is also a `Column` (`unknown`).
 */
export interface Column<T = unknown> {
  /** A stable key; passed back to the cell snippet. */
  readonly key: string;
  /** The header text (the app's own, already translated). */
  readonly header: string;
  /**
   * The backend sort this header selects in a table over a `list`: the `sort` enum member name of the list's query, and
   * its direction (Tarol's `[Descending]` sets the direction per member). `reverse` is the value that sorts the other way,
   * when the list has one: a second click on the header then turns the sort around.
   */
  readonly sort?: { readonly value: string; readonly direction: SortDirection; readonly reverse?: string | undefined };
  /**
   * The sort key of a row in a table over `rows`: numbers sort as numbers, text by the locale with numbers in it
   * (`a2` before `a10`), ignoring case. Ignored in a table over a `list` (the backend sorts).
   */
  sortBy?(row: T): string | number;
  /** The direction of the first click on this header in a table over `rows`; a second click reverses. Default ascending. */
  readonly sortFirst?: SortDirection;
  /** The row's text in this column: the cell without a `cell` snippet, the CSV value, the search text. */
  text?(row: T): string;
  /** `end` for numbers. */
  readonly align?: 'start' | 'end';
  /** A CSS width. */
  readonly width?: string;
  /** The cell's text may wrap (a list of names); other cells stay on one line. */
  readonly wrap?: boolean;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** The rows sorted by the column's `sortBy` (stable: ties keep their input order in both directions). */
export function sortRows<T>(rows: readonly T[], column: Column<T> | undefined, direction: SortDirection): readonly T[] {
  if (!column?.sortBy) return rows;
  const sign = direction === 'descending' ? -1 : 1;
  return rows
    .map((row, i) => ({ row, i, k: column.sortBy?.(row) ?? '' }))
    .sort((a, b) => {
      const d =
        typeof a.k === 'number' && typeof b.k === 'number' ? a.k - b.k : collator.compare(String(a.k), String(b.k));
      return d !== 0 ? sign * d : a.i - b.i;
    })
    .map((x) => x.row);
}
