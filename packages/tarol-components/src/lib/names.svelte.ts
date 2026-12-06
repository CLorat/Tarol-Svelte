// The names of referenced records for a default page: one read of each aggregate's picker list per page, not per cell.
import { list, type List, type ReadRequest } from '@clorat/tarol-svelte';
import type { ScreenContext } from './screen-context.js';

/**
 * Reads the picker list (Tarol-Language's `pickers`) of each aggregate once, and returns the name of a record by its id,
 * or `undefined` while it loads or when the first page (200 rows) doesn't have it. Call it while a component initialises.
 */
export function referenceNames(
  ctx: ScreenContext,
  aggregates: readonly string[],
): (aggregate: string, id: string) => string | undefined {
  const requests = ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>;
  const lists: Record<string, List<Readonly<Record<string, unknown>>>> = {};
  for (const a of aggregates) {
    const picker = ctx.app.pickers[a];
    const build = picker ? requests[picker.list] : undefined;
    if (build) lists[a] = list(() => build({ limit: 200 }));
  }
  return (aggregate, id) => {
    const label = ctx.app.pickers[aggregate]?.label;
    const row = lists[aggregate]?.items.find((r) => r['id'] === id);
    const value = row && label ? row[label] : undefined;
    return typeof value === 'string' && value !== '' ? value : typeof value === 'number' ? String(value) : undefined;
  };
}
