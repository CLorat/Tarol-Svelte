// The names of referenced records for a default page: one read of each aggregate's picker list per page, not per cell.
import { list, type List, type ReadRequest } from '@clorat/tarol-svelte';
import type { ScreenContext } from './screen-context.js';

/**
 * Reads the picker list (Tarol-Language's `pickers`) of each aggregate once, and returns the name of a record by its id,
 * or `undefined` while it loads or when the first page (200 rows) doesn't have it. A picker whose label is itself a
 * reference (`labelRef`, e.g. a quality event named by its goods) is named through that aggregate's picker, one step
 * deep. With `when` nothing is read before it says so. Call it while a component initialises.
 */
export function referenceNames(
  ctx: ScreenContext,
  aggregates: readonly string[],
  when: () => boolean = () => true,
): (aggregate: string, id: string) => string | undefined {
  const requests = ctx.api.requests as Readonly<Record<string, ((q: object) => ReadRequest) | undefined>>;
  const lists: Record<string, List<Readonly<Record<string, unknown>>>> = {};
  const via = aggregates.flatMap((a) => {
    const ref = ctx.app.pickers[a]?.labelRef;
    return ref ? [ref] : [];
  });
  for (const a of [...aggregates, ...via].filter((x, i, all) => all.indexOf(x) === i)) {
    const picker = ctx.app.pickers[a];
    const build = picker ? requests[picker.list] : undefined;
    if (build) lists[a] = list(() => (when() ? build({ limit: 200 }) : null));
  }
  const own = (aggregate: string, id: string): string | undefined => {
    const label = ctx.app.pickers[aggregate]?.label;
    const row = lists[aggregate]?.items.find((r) => r['id'] === id);
    const value = row && label ? row[label] : undefined;
    return typeof value === 'string' && value !== '' ? value : typeof value === 'number' ? String(value) : undefined;
  };
  return (aggregate, id) => {
    const value = own(aggregate, id);
    const ref = ctx.app.pickers[aggregate]?.labelRef;
    return value !== undefined && ref !== undefined ? own(ref, value) : value;
  };
}
