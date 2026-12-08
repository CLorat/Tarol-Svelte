// The names of users (S-15): Tarol-Net's `GET /users`, asked for once per page and kept for the app.
import type { TarolClient } from '@clorat/tarol-client';
import { SvelteMap } from 'svelte/reactivity';

/**
 * Reads the names of users (ScreenApp's `users`, S-15): the ids asked for in one turn of the event loop (a page's rows)
 * go to `resolve` in one call; an id is asked for once per app. A failed call leaves its ids unnamed (shown as ids).
 */
export function userNames(resolve: UserResolver): {
  readonly name: (id: string) => string | undefined;
  readonly want: (ids: readonly string[]) => void;
  readonly stop: () => void;
} {
  const known = new SvelteMap<string, string>();
  const asked = new Set<string>();
  const stop = new AbortController();
  let batch: string[] = [];
  const flush = (): void => {
    const ids = batch;
    batch = [];
    resolve(ids, stop.signal).then(
      (names) => {
        for (const id of ids) {
          const n = names.get(id);
          if (n) known.set(id, n);
        }
      },
      () => undefined,
    );
  };
  return {
    name: (id) => known.get(id),
    want: (ids) => {
      if (stop.signal.aborted) return;
      const empty = batch.length === 0;
      for (const id of ids) {
        if (asked.has(id)) continue;
        asked.add(id);
        batch.push(id);
      }
      if (empty && batch.length > 0) queueMicrotask(flush);
    },
    stop: () => {
      stop.abort();
    },
  };
}

/**
 * Names users by id: the names of those it knows (a map from id to name); the others are shown by their id. ScreenApp
 * calls it once per page with the ids that page shows. `usersFrom(client)` reads Tarol-Net's `GET /users`.
 */
export type UserResolver = (ids: readonly string[], signal: AbortSignal) => Promise<ReadonlyMap<string, string>>;

/**
 * A `UserResolver` over Tarol-Net's `GET /users?id=…&id=…` (`{ items: [{ id, name }] }`, names from the identity provider's
 * claims), 50 ids per read. An id the backend doesn't name, or a refused read, stays unnamed.
 */
export function usersFrom(client: TarolClient, path = '/users'): UserResolver {
  return async (ids, signal) => {
    const out = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 50) {
      const r = await client.read<{ readonly items: readonly { readonly id: string; readonly name: string }[] }>(path, {
        query: { id: ids.slice(i, i + 50) },
        signal,
      });
      if (r.ok) for (const u of r.value.items) out.set(u.id, u.name);
    }
    return out;
  };
}
