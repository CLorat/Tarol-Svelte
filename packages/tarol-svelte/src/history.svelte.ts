import type { Page, Result, Violation } from '@clorat/tarol-client';
import { getTarol } from './context.js';
import { track, type QueryOptions, type ReadRequest } from './query.svelte.js';

/**
 * A row of Tarol.Audit's change log as `MapAudit` answers it: the generated `AuditRow` is one. Only the members the history
 * reads are named, so a generated row with more fits.
 */
export interface HistoryRow {
  /** The row's id. */
  readonly id: string;
  /** When the store recorded the event (RFC 3339). */
  readonly at: string;
  /** `Created`, `Changed`, `Removed`, `Read` or `Denied`. */
  readonly kind: string;
  /** Who: `kind` (`User`, `Service` …), `id`, and the user a service acted for. */
  readonly actor: { readonly kind: string; readonly id: string; readonly onBehalfOf?: string | null | undefined };
  /** The aggregate's stream type (`software_system`). */
  readonly streamType: string;
  /** The object: the entity of an entity event, else the stream. */
  readonly target: string;
  /** The object's stream. */
  readonly stream: string;
  /** The stored event alias (`software_system.renamed`, an entity's `rental.damage.reported`). */
  readonly event?: string | null | undefined;
  /** The field (its JSON name); absent for an event without an audited member. */
  readonly field?: string | null | undefined;
  /** The field's value before, as JSON. */
  readonly before: unknown;
  /** The field's value after, as JSON. */
  readonly after: unknown;
  /**
   * The sides whose personal value the caller may not see (`before`, `after`), as the server marks them (Tarol-Svelte
   * BC-28, not sent yet: until then a withheld value arrives as `null`, and is shown as the server sends it).
   */
  readonly withheld?: readonly string[] | null | undefined;
}

/** One field an event set. */
export interface ChangedField {
  /** The field's JSON name (`ownerTeam`). */
  readonly field: string;
  /** Its value before (JSON; `null` for none). */
  readonly before: unknown;
  /** Its value after (JSON; `null` for none). */
  readonly after: unknown;
  /** The server withheld the personal value before (BC-28). */
  readonly beforeWithheld: boolean;
  /** The server withheld the personal value after (BC-28). */
  readonly afterWithheld: boolean;
}

/** One event as a person reads it: when, who, what, and the fields it set (none for a lifecycle step such as `retired`). */
export interface Change<R extends HistoryRow = HistoryRow> {
  /** A key unique in the history (`{#each … (c.key)}`). */
  readonly key: string;
  /** When the store recorded it (RFC 3339). */
  readonly at: string;
  /** Who, and on whose behalf. */
  readonly actor: R['actor'];
  /** The aggregate's stream type. */
  readonly streamType: string;
  /** The object the event is about. */
  readonly target: string;
  /** The object's stream. */
  readonly stream: string;
  /** The stored event alias, as the server sends it (`item.renamed`). */
  readonly event: string;
  /** The event's name without the stream type: `renamed`, an entity's `damage.reported`. */
  readonly name: string;
  /** The rows' kind: `Created`, `Changed`, `Removed` (`Read`, `Denied` only with {@link ChangeHistoryOptions.access}). */
  readonly kind: string;
  /** The event created the object (its first event). */
  readonly created: boolean;
  /** The event removed the object (`[AuditRemoved]`). */
  readonly removed: boolean;
  /** The fields it set, sorted by name; empty for a lifecycle step. */
  readonly fields: readonly ChangedField[];
  /** The rows it was grouped from. */
  readonly rows: readonly R[];
}

/** The query a history sends: the generated `TarolAuditQuery` accepts it. */
export interface HistoryQuery {
  /** The objects, at most the server's maximum per request (the loader splits). */
  readonly target: readonly string[];
  /** The page size. */
  readonly limit: number;
  /** The cursor of the previous page. */
  readonly after?: string;
}

/** Settings of {@link changeHistory}: those of `query` and `list` (`live`, focus, own changes), and the paging. */
export interface ChangeHistoryOptions extends QueryOptions {
  /**
   * The most targets one request takes: Tarol.Audit's `AuditQuery.MaxTargets`, 100. The server does not publish it yet
   * (Tarol-Svelte BC-27); once it does, pass the generated constant.
   */
  readonly maxTargets?: number;
  /** Rows per request and page (1 … 200). Default 50. */
  readonly limit?: number;
  /** Keep `Read` and `Denied` rows, for an access log. Default `false`: a change history shows changes only. */
  readonly access?: boolean;
}

/** The reactive state of {@link changeHistory}; `QueryState` reads it like a list. */
export interface ChangeHistory<R extends HistoryRow = HistoryRow> {
  /** The changes loaded so far, newest first. */
  readonly items: readonly Change<R>[];
  /** There are older changes: {@link ChangeHistory.more} loads them. */
  readonly hasMore: boolean;
  /** A read is running, also a revalidation. */
  readonly loading: boolean;
  /** A first page arrived; it never turns back to `false`. */
  readonly ready: boolean;
  /** The violation of the last read, if it failed. */
  readonly violation: Violation | undefined;
  /** The request id of the last failed read. */
  readonly requestId: string | undefined;
  /** A request answered before catching up with this client's own write. */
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

/** Splits targets into requests of at most `size` (in order, duplicates dropped). */
export function chunkTargets(targets: readonly string[], size: number): string[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`tarol-svelte: maxTargets ${String(size)}`);
  const unique = [...new Set(targets)];
  const out: string[][] = [];
  for (let i = 0; i < unique.length; i += size) out.push(unique.slice(i, i + size));
  return out;
}

// the recorded time as [ms, 1/10 000 ms] (the server writes up to 7 fraction digits; Date.parse keeps 3)
const time = (at: string): [number, number] => {
  const fraction = /\.(\d+)/.exec(at)?.[1] ?? '';
  return [Date.parse(at.replace(/(\.\d{3})\d+/, '$1')), Number(fraction.padEnd(7, '0').slice(3, 7))];
};

/** Orders rows as the server does: newest first, then by id descending. */
export function compareRows(a: HistoryRow, b: HistoryRow): number {
  const [am, af] = time(a.at);
  const [bm, bf] = time(b.at);
  return bm - am || bf - af || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

/**
 * The rows of several target groups merged newest first, cut where a group that has more pages could still have newer rows:
 * the oldest row shown is newer than the last row of every group with a `next` (so an event is never shown half).
 */
export function mergePages<R extends HistoryRow>(chunks: readonly { rows: readonly R[]; next: string | null }[]): R[] {
  const rows = chunks.flatMap((c) => c.rows).sort(compareRows);
  let frontier: [number, number] | undefined;
  for (const c of chunks) {
    const last = c.rows[c.rows.length - 1];
    if (c.next === null || !last) continue;
    const t = time(last.at);
    if (!frontier || t[0] > frontier[0] || (t[0] === frontier[0] && t[1] > frontier[1])) frontier = t;
  }
  if (!frontier) return rows;
  const [fm, ff] = frontier;
  return rows.filter((r) => {
    const [m, f] = time(r.at);
    return m > fm || (m === fm && f > ff);
  });
}

/**
 * Groups rows into changes, one per event (the rows of an event share its time, target and alias), newest first. `Read`
 * and `Denied` rows are left out unless `access` is set.
 */
export function toChanges<R extends HistoryRow>(rows: readonly R[], access = false): Change<R>[] {
  const groups = new Map<string, R[]>();
  for (const r of rows) {
    if (!access && (r.kind === 'Read' || r.kind === 'Denied')) continue;
    const key = `${r.at}|${r.target}|${r.event ?? ''}|${r.kind === 'Read' || r.kind === 'Denied' ? r.id : ''}`;
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  const out: { change: Change<R>; first: R }[] = [];
  for (const [key, group] of groups) {
    const first = group[0];
    if (!first) continue;
    const event = first.event ?? '';
    const prefix = `${first.streamType}.`;
    const dot = event.indexOf('.');
    const name = event.startsWith(prefix) ? event.slice(prefix.length) : dot > 0 ? event.slice(dot + 1) : event;
    const fields = group
      .flatMap((r): ChangedField[] =>
        r.field == null
          ? []
          : [
              {
                field: r.field,
                before: r.before ?? null,
                after: r.after ?? null,
                beforeWithheld: r.withheld?.includes('before') ?? false,
                afterWithheld: r.withheld?.includes('after') ?? false,
              },
            ],
      )
      .sort((a, b) => (a.field < b.field ? -1 : a.field > b.field ? 1 : 0));
    out.push({
      first,
      change: {
        key,
        at: first.at,
        actor: first.actor,
        streamType: first.streamType,
        target: first.target,
        stream: first.stream,
        event,
        name,
        kind: first.kind,
        created: group.some((r) => r.kind === 'Created'),
        removed: group.some((r) => r.kind === 'Removed'),
        fields,
        rows: group,
      },
    });
  }
  return out
    .sort((a, b) => compareRows(a.first, b.first) || (a.first.target < b.first.target ? -1 : 1))
    .map((x) => x.change);
}

/**
 * The change history of some objects over Tarol.Audit's change log (`MapAudit`): pass the generated audit read
 * (`requests.tarolAudit`) and the objects' ids. Many ids are sent as an array and split into requests of
 * `maxTargets`; their pages are merged newest first, and `more()` follows each request's `next`. Rows become changes, one
 * per event. Call it during component initialisation; `targets` may read `$state` (a change reads again), `null` reads
 * nothing. It revalidates on the window's focus, this client's own changes and the `live` topics' messages about any of
 * the objects (or their streams), waiting for the message's position as `query` does.
 *
 * @example
 * ```ts
 * const history = changeHistory(requests.tarolAudit, () => [system.id, ...componentIds], { live: topics.systemChanged });
 * ```
 */
export function changeHistory<R extends HistoryRow = HistoryRow>(
  read: (query: HistoryQuery) => ReadRequest,
  targets: () => readonly string[] | null,
  options: ChangeHistoryOptions = {},
): ChangeHistory<R> {
  const tarol = options.tarol ?? getTarol();
  const limit = options.limit ?? 50;
  const size = options.maxTargets ?? 100;
  let chunks = $state.raw<readonly Chunk<R>[]>([]);
  let loading = $state(false);
  let ready = $state(false);
  let violation = $state<Violation | undefined>();
  let requestId = $state<string | undefined>();
  let stale = $state(false);
  let generation = 0;

  const page = (ids: readonly string[], signal: AbortSignal, after?: string, readAfter?: string) => {
    const r = read(after === undefined ? { target: ids, limit } : { target: ids, limit, after });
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
      const known = new Set(ids);
      return {
        load: (signal, readAfter) => first(groups, signal, readAfter),
        // a message about one of the objects, or about the stream of a row already shown (an entity's aggregate)
        accepts: (subject) => known.has(subject) || chunks.some((c) => c.rows.some((r) => r.stream === subject)),
      };
    },
    options,
    (r) => {
      generation++;
      if (r.ok) {
        chunks = r.value;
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
        const pages = await Promise.all(before.map((c) => (c.next === null ? null : page(c.targets, signal, c.next))));
        if (at !== generation) return; // a newer first read replaced the pages meanwhile
        const failed = pages.find((p) => p !== null && !p.ok);
        if (failed && !failed.ok) {
          violation = failed.violation;
          requestId = failed.requestId;
          return;
        }
        chunks = before.map((c, i) => {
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
