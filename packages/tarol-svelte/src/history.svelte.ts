import type { Page, Result, Violation } from '@clorat/tarol-client';
import { getTarol } from './context.js';
import { chunkTargets, mergePages, toChanges, type Change, type HistoryQuery, type HistoryRow } from './history.js';
import { track, type QueryOptions, type ReadRequest } from './query.svelte.js';

/** Settings of {@link (changeHistory:1)}: those of `query` and `list` (`live`, focus, own changes), and the paging. */
export interface ChangeHistoryOptions extends QueryOptions {
  /**
   * The bounds the server publishes for the audit read (Tarol-Net #164): tarol-codegen's `limits.tarolAudit`. Its
   * `target.maxItems` is the most targets one request takes, its `limit.maximum` caps {@link ChangeHistoryOptions.limit}.
   */
  readonly limits?: HistoryLimits;
  /** The most targets one request takes. Default `limits.target.maxItems`, else Tarol.Audit's `AuditQuery.MaxTargets`, 100. */
  readonly maxTargets?: number;
  /** Rows per request and page. Default 50, at most `limits.limit.maximum`. */
  readonly limit?: number;
  /** Keep `Read` and `Denied` rows, for an access log. Default `false`: a change history shows changes only. */
  readonly access?: boolean;
}

/** {@link ChangeHistoryOptions} for a server whose audit read takes several kinds. */
export interface ChangesOnlyOptions extends ChangeHistoryOptions {
  /**
   * Ask the server for changes only (`kind=Created&kind=Changed&kind=Removed`), so a page full of refused calls cannot hide
   * them. The server must take several kinds: then the generated audit query's `kind` is an array, else this does not
   * compile (a server that knows one kind takes the last and would leave changes out). Without it every kind is read, and
   * reads and refusals are left out here.
   */
  readonly changesOnly: true;
}

/** What a history with `changesOnly` sends: the generated `TarolAuditQuery` accepts it when the server takes several kinds. */
export type ChangesQuery = HistoryQuery & { readonly kind?: readonly ('Created' | 'Changed' | 'Removed')[] };

/** The bounds of the audit read's query values, as tarol-codegen's `limits.<read>` gives them. */
export interface HistoryLimits {
  /** The `target` array's bounds. */
  readonly target?: { readonly maxItems?: number };
  /** The page size's bounds. */
  readonly limit?: { readonly minimum?: number; readonly maximum?: number };
}

/** The reactive state of {@link (changeHistory:1)}; `QueryState` reads it like a list. */
export interface ChangeHistory<R extends HistoryRow = HistoryRow> {
  /** The changes loaded so far, newest first. */
  readonly items: readonly Change<R>[];
  /** There are older changes: {@link ChangeHistory.more} loads them. */
  readonly hasMore: boolean;
  /** A read is running, also a revalidation. Not while the history asks again by itself: see {@link ChangeHistory.stale}. */
  readonly loading: boolean;
  /** A first page arrived; it never turns back to `false`. */
  readonly ready: boolean;
  /** The violation of the last read, if it failed. */
  readonly violation: Violation | undefined;
  /** The request id of the last failed read. */
  readonly requestId: string | undefined;
  /**
   * A request answered before catching up with this client's own write: the newest changes may be missing. The history asks
   * again by itself, five times within about half a minute, and then leaves it at that.
   */
  readonly stale: boolean;
  /** Loads the next page of every target group that has one (keyset: each group's `next` as `after`). */
  more(): Promise<void>;
  /** Reads the first pages again and drops the later ones. */
  refresh(): Promise<void>;
}

interface Chunk<R> {
  readonly targets: readonly string[];
  readonly rows: readonly R[];
  readonly next: string | null;
}

/** How often a history that is behind asks again at most: after a second, then each time after twice as long. */
const catchUps = 5;

/** A group's first page read again, with the older rows that `more()` had added to the ones before it. */
function joined<R extends HistoryRow>(first: Chunk<R>, before: Chunk<R> | undefined): Chunk<R> {
  const last = first.next === null ? undefined : first.rows.at(-1);
  const i = last && before ? before.rows.findIndex((r) => r.id === last.id) : -1;
  return before && i >= 0 ? { ...before, rows: [...first.rows, ...before.rows.slice(i + 1)] } : first;
}

/**
 * The change history of some objects over Tarol.Audit's change log (`MapAudit`): pass the generated audit read
 * (`requests.tarolAudit`) and the objects' ids. Many ids are sent as an array and split into requests of
 * `maxTargets`; their pages are merged newest first, and `more()` follows each request's `next`. Rows become changes, one
 * per event. Call it during component initialisation; `targets` may read `$state` (a change reads again), `null` reads
 * nothing. It revalidates on the window's focus, this client's own changes and the `live` topics' messages about any of
 * the objects (or their streams), waiting for the message's position as `query` does. While the change log is behind this
 * client's own changes (`Tarol-Stale`), it asks again by itself a few times.
 *
 * @example
 * ```ts
 * const history = changeHistory(requests.tarolAudit, () => [system.id, ...componentIds], { live: topics.systemChanged });
 * ```
 */
export function changeHistory<R extends HistoryRow = HistoryRow>(
  read: (query: HistoryQuery) => ReadRequest,
  targets: () => readonly string[] | null,
  options?: ChangeHistoryOptions & { readonly changesOnly?: false },
): ChangeHistory<R>;
/** With {@link ChangesOnlyOptions.changesOnly}: `read` must take several kinds. */
export function changeHistory<R extends HistoryRow = HistoryRow>(
  read: (query: ChangesQuery) => ReadRequest,
  targets: () => readonly string[] | null,
  options: ChangesOnlyOptions,
): ChangeHistory<R>;
export function changeHistory<R extends HistoryRow = HistoryRow>(
  read: (query: ChangesQuery) => ReadRequest,
  targets: () => readonly string[] | null,
  options: ChangeHistoryOptions & { readonly changesOnly?: boolean } = {},
): ChangeHistory<R> {
  const tarol = options.tarol ?? getTarol();
  const bounds = options.limits?.limit;
  const limit = Math.max(bounds?.minimum ?? 1, Math.min(options.limit ?? 50, bounds?.maximum ?? Infinity));
  const size = options.maxTargets ?? options.limits?.target?.maxItems ?? 100;
  const kinds: Pick<ChangesQuery, 'kind'> = options.changesOnly ? { kind: ['Created', 'Changed', 'Removed'] } : {};
  let chunks = $state.raw<readonly Chunk<R>[]>([]);
  let loading = $state(false);
  let ready = $state(false);
  let violation = $state<Violation | undefined>();
  let requestId = $state<string | undefined>();
  let stale = $state(false);
  let generation = 0;

  const page = (ids: readonly string[], signal: AbortSignal, after?: string, readAfter?: string) => {
    const r = read({ target: ids, limit, ...kinds, ...(after === undefined ? {} : { after }) });
    return tarol.client.read<Page<R>>(r.path, { ...(r.query ? { query: r.query } : {}), signal, readAfter });
  };

  // every chunk's first page, in parallel; the first failure is the answer
  const first = async (groups: string[][], signal: AbortSignal, readAfter?: string): Promise<Result<Chunk<R>[]>> => {
    const pages = await Promise.all(groups.map((g) => page(g, signal, undefined, readAfter)));
    const out: Chunk<R>[] = [];
    let anyStale = false;
    for (const [i, p] of pages.entries()) {
      if (!p.ok) return p;
      anyStale ||= p.stale;
      out.push({ targets: groups[i] ?? [], rows: p.value.items, next: p.value.next });
    }
    return { ok: true, value: out, status: 200, replayed: false, stale: anyStale, notModified: false };
  };

  const refresh = track<Chunk<R>[]>(
    tarol,
    () => {
      const ids = targets();
      if (ids === null) return null;
      const groups = chunkTargets(ids, size);
      return {
        again: (r, times) => (r.stale && times < catchUps ? 1000 * 2 ** times : undefined),
        load: (signal, readAfter) => first(groups, signal, readAfter),
        // a message about one of the objects, or about the stream of a row already shown (an entity's aggregate)
        accepts: (subject) => ids.includes(subject) || chunks.some((c) => c.rows.some((r) => r.stream === subject)),
      };
    },
    options,
    (r, again) => {
      // asked again by itself: the older pages somebody loaded meanwhile stay
      const pages = r.ok && again ? r.value.map((c, i) => joined(c, chunks[i])) : undefined;
      if (!pages?.every((c, i) => c.next === chunks[i]?.next)) generation++;
      if (r.ok) {
        chunks = pages ?? r.value;
        ready = true;
        stale = r.stale;
        violation = undefined;
        requestId = undefined;
      } else {
        violation = r.violation;
        requestId = r.requestId;
      }
    },
    (v) => (loading = v),
  );

  const items = $derived(toChanges(mergePages(chunks), options.access === true));

  return {
    get items() {
      return items;
    },
    get hasMore() {
      return chunks.some((c) => c.next !== null);
    },
    get loading() {
      return loading;
    },
    get ready() {
      return ready;
    },
    get violation() {
      return violation;
    },
    get requestId() {
      return requestId;
    },
    get stale() {
      return stale;
    },
    refresh,
    async more() {
      const before = chunks;
      if (loading || !before.some((c) => c.next !== null)) return;
      const at = generation;
      loading = true;
      try {
        const signal = new AbortController().signal;
        const pages = await Promise.all(
          before.map((c) => (c.next === null ? Promise.resolve(null) : page(c.targets, signal, c.next))),
        );
        if (at !== generation) return; // a newer first read replaced the pages meanwhile
        for (const p of pages)
          if (p?.ok === false) {
            violation = p.violation;
            requestId = p.requestId;
            return;
          }
        chunks = chunks.map((c, i) => {
          const p = pages[i];
          return p?.ok ? { targets: c.targets, rows: [...c.rows, ...p.value.items], next: p.value.next } : c;
        });
        violation = undefined;
        requestId = undefined;
      } finally {
        loading = false;
      }
    },
  };
}
