import type { Facets, Page, ReadOptions, TarolClient } from './client.js';
import type { Result } from './result.js';

/** Options of {@link readAll}. */
export interface ReadAllOptions extends ReadOptions {
  /**
   * The most rows to read, default **5000**. A list with more rows is cut there and answered with `complete: false`;
   * show that, or filter the list, rather than computing on it as if it were whole.
   */
  readonly max?: number;
}

/**
 * Every row of a list, as {@link readAll} answers it: a {@link Page} without the cursor. `total` and `facets` are the
 * first page's (they describe the whole list).
 */
export interface Rows<T, F extends object = Facets> extends Omit<Page<T, F>, 'next'> {
  /**
   * `true` when `items` holds every row of the list. `false` when the read stopped at {@link ReadAllOptions.max} (or the
   * backend answered an empty page with a cursor): `items` is then only the first rows in the sort order.
   */
  readonly complete: boolean;
}

/**
 * Reads a whole list: the first page, then each following one by its `next` cursor, until the last page or `max` rows.
 * For what needs every row (a graph, a join in the browser, an export); a table a person scrolls reads page by page.
 *
 * A page that fails ends the read with that failure: never a part of the list as if it were whole. Without a `limit`
 * in the query the pages are 200 rows, Tarol-Net's largest. `count` and `facets` are asked with the first page only.
 * The pages are read one after another, not in one snapshot: sort by something that does not change (the default
 * order, an id), or a row that moves meanwhile can be read twice or not at all.
 */
export async function readAll<T, F extends object = Facets>(
  client: Pick<TarolClient, 'read'>,
  path: string,
  options: ReadAllOptions = {},
): Promise<Result<Rows<T, F>>> {
  const { max = 5000, query, ...rest } = options;
  // the later pages: without the count and the facets, which the first page answered for the whole list
  const whole = { limit: 200, ...query };
  const paging = { ...whole, count: undefined, facets: undefined };
  let first: Omit<Page<T, F>, 'next'> | undefined;
  let items: readonly T[] = [];
  let after: string | null = null;
  let stale = false;
  let notModified = true;
  do {
    const page: Result<Page<T, F>> = await client.read<Page<T, F>>(path, {
      ...rest,
      query: first ? { ...paging, after } : whole,
    });
    if (!page.ok) return page;
    const { next, ...head }: Page<T, F> = page.value;
    first ??= head;
    items = first === head ? head.items : [...items, ...head.items];
    stale ||= page.stale;
    notModified &&= page.notModified;
    // an empty page with a cursor would never end: stop, and say the list is not whole
    after = head.items.length > 0 || next === null ? next : '';
  } while (after && items.length < max);
  const complete = after === null && items.length <= max;
  return {
    ok: true,
    value: { ...first, items: items.length > max ? items.slice(0, max) : items, complete },
    status: 200,
    replayed: false,
    stale,
    notModified,
  };
}
