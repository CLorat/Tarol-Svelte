import {
  comparePositions,
  readAll,
  type Ok,
  type Page,
  type QueryValue,
  type Result,
  type Rows,
  type TarolClient,
  type Violation,
} from '@clorat/tarol-client';
import type { PushClient } from '@clorat/tarol-client/push';
import { getTarol } from './context.js';
import { append } from './rows.js';

/** A read as the generated client describes it: a path and its query-string parameters. */
export interface ReadRequest {
  /** The path below the client's base URL. */
  readonly path: string;
  /** Filters, `sort`, `limit` and the other query-string parameters. */
  readonly query?: Readonly<Record<string, QueryValue>>;
  /**
   * The id of the stream the read shows (the generated client sets it for a view by id). A live topic then revalidates
   * the query only for messages with this `subject`.
   */
  readonly subject?: string;
  /** The aggregate type of `subject` (e.g. `Auction`), from the id's `x-tarol-id`. */
  readonly stream?: string;
}

/**
 * A live topic with its subject filter, for {@link QueryOptions.live}. A generated `topics.<name>` (`Topic` of
 * `@clorat/tarol-client/push`) is one.
 */
export interface LiveTopic {
  /** The topic, `<system>.<name>`. */
  readonly topic: string;
  /**
   * The aggregate type the topic's messages are about. When it differs from the request's `stream`, the subject filter
   * is off by default: the messages' subject is another stream's id.
   */
  readonly stream?: string;
  /**
   * Revalidate only for messages of this stream id. Default: the request's `subject`, when it has one. `null`: every
   * message of the topic (e.g. a topic published from another stream than the one the query shows).
   */
  readonly subject?: string | null;
}

/** Settings of {@link query} and {@link list}. */
export interface QueryOptions {
  /**
   * Push topics that make this query stale: it revalidates on their messages and after every push reconnect. A query
   * whose request names a `subject` (a view by id) skips messages of other streams; a burst of messages makes one read
   * in flight and at most one after it.
   */
  readonly live?: string | LiveTopic | readonly (string | LiveTopic)[];
  /** Revalidate when the window gets focus again. Default `true`. */
  readonly revalidateOnFocus?: boolean;
  /** Revalidate after every change this client commits (cheap: ETag 304, `Tarol-Read-After`). Default `true`. */
  readonly revalidateOnChange?: boolean;
  /** The client and push connection, when not taken from {@link setTarol}'s context. */
  readonly tarol?: { readonly client: TarolClient; readonly push?: PushClient };
}

/** The reactive state of a view or any single read. */
export interface Query<T> {
  /** The last value read, kept while revalidating. */
  readonly value: T | undefined;
  /**
   * `true` while a read is in flight, also each revalidation (focus, own change, push): use {@link Query.ready} to wait for
   * the first value, e.g. to create an edit form once. It is `true` from the moment the request changed.
   */
  readonly loading: boolean;
  /** `true` once a first value arrived; it never turns back to `false` (revalidations keep the value). */
  readonly ready: boolean;
  /** The violation of the last read, if it failed. */
  readonly violation: Violation | undefined;
  /** The request id of the last failed read (`Tarol-Request-Id`), for "Reference: …" next to the error. */
  readonly requestId: string | undefined;
  /** The aggregate version from the view's ETag. */
  readonly version: number | undefined;
  /** `true` when a list answered before catching up with this client's own write (`Tarol-Stale`). */
  readonly stale: boolean;
  /** Reads again now (a 304 keeps the value). */
  refresh(): Promise<void>;
  /**
   * Shows `update(value)` at once, before the backend answered (an optimistic change, SV-6). Returns the rollback: it
   * restores the previous value unless a newer read replaced it meanwhile, then reads again. Without a value, nothing is
   * shown and the rollback only reads again.
   */
  patch(update: (value: T) => T): () => void;
}

/** The reactive state of a keyset-paged list. */
export interface List<T> {
  /** The rows of every page loaded so far. */
  readonly items: readonly T[];
  /** The number of all matching rows, when the request asked for it (`count: true`). */
  readonly total: number | undefined;
  /** `true` when there is a next page. */
  readonly hasMore: boolean;
  /**
   * `true` while a page is being read, also each revalidation, and from the moment the request changed: `items` are then the
   * answer to the request before.
   */
  readonly loading: boolean;
  /** `true` once a first page arrived; it never turns back to `false`. */
  readonly ready: boolean;
  /** The violation of the last read, if it failed. */
  readonly violation: Violation | undefined;
  /** The request id of the last failed read (`Tarol-Request-Id`), for "Reference: …" next to the error. */
  readonly requestId: string | undefined;
  /** `true` when a page read answered before catching up with this client's own write. */
  readonly stale: boolean;
  /** Loads the next page (keyset: the previous page's `next` as `after`). */
  more(): Promise<void>;
  /** Shows `update(items)` at once (an optimistic change); returns the rollback, as {@link Query.patch}. */
  patch(update: (items: readonly T[]) => readonly T[]): () => void;
  /**
   * Reads the pages loaded so far again, as every revalidation does: the first page, then each page `more()` added by
   * the cursor before it (a page that did not change is a 304). At most 20 pages; a longer list is cut there and
   * `hasMore` says so.
   */
  refresh(): Promise<void>;
}

/** Settings of {@link list}. */
export interface ListOptions<T> extends QueryOptions {
  /**
   * What identifies a row, usually its id: the `rowKey` of a DataTable. A row whose sort value somebody changed between
   * two pages comes with both of them; with a key the list shows it once, in its first place with its newer value.
   */
  readonly key?: (row: T) => string;
}

/** Settings of {@link all}. */
export interface AllOptions extends QueryOptions {
  /** The most rows to read, default 5000 (`readAll` of `@clorat/tarol-client`). A longer list is {@link All.truncated}. */
  readonly max?: number;
}

/** The reactive state of a list read whole: every page, followed to the end. */
export interface All<T> {
  /** The rows read: every row of the list once {@link All.complete}, the first `max` when {@link All.truncated}. */
  readonly items: readonly T[];
  /** The number of all matching rows, when the request asked for it (`count: true`). */
  readonly total: number | undefined;
  /** `true` once every row of the list is in `items`. `false` before the first answer and when the list was cut. */
  readonly complete: boolean;
  /**
   * `true` when the list has more rows than `max`: `items` is only its beginning. Say so on the page; a sum, a graph or
   * a join over `items` is then not the whole answer.
   */
  readonly truncated: boolean;
  /** `true` while the pages are being read, also each revalidation, and from the moment the request changed. */
  readonly loading: boolean;
  /** `true` once a first answer arrived; it never turns back to `false`. */
  readonly ready: boolean;
  /** The violation of the last read, if a page of it failed. The rows of the last good read stay. */
  readonly violation: Violation | undefined;
  /** The request id of the last failed read (`Tarol-Request-Id`), for "Reference: …" next to the error. */
  readonly requestId: string | undefined;
  /** `true` when a page answered before catching up with this client's own write. */
  readonly stale: boolean;
  /** Reads every page again now (a page that did not change is a 304). */
  refresh(): Promise<void>;
}

/** What {@link track} reads (internal). */
export interface Source<T> {
  load(signal: AbortSignal, readAfter?: string): Promise<Result<T>>;
  readonly subject?: string | undefined;
  readonly stream?: string | undefined;
  /** `true` when the value read already has this stream revision (a pushed message it need not read again for). */
  known?(revision: number): boolean;
  /**
   * For a read of several streams (a change history): whether a pushed message's subject is one of them. A topic without
   * its own `subject` setting then revalidates only for those.
   */
  accepts?(subject: string): boolean;
  /** After how many milliseconds an answer that is not the last word is asked again; `times`: how often it was already. */
  again?(r: Ok<T>, times: number): number | undefined;
}

/** A read that follows its client's changes, and the last time it did. */
interface Follower {
  readonly run: () => Promise<void>;
  last: Promise<unknown>;
}
// created on first use
let followers: WeakMap<TarolClient, Follower[]> | undefined;

const follow = (f: Follower): Promise<unknown> => (f.last = Promise.allSettled([f.run()]));

/**
 * Resolves when the reads that this client's own changes started so far have answered (or failed), so a form can wait for
 * them (TS-14); with `again` it starts them, for a change that was refused.
 */
export function revalidated(client: TarolClient, again = false): Promise<unknown> {
  return Promise.all((followers?.get(client) ?? []).map((f) => (again ? follow(f) : f.last)));
}

/** How long after "the list is being built" a read asks again, in milliseconds. */
const buildingAgain = 5000;

/** What {@link track} gives its rune (internal). */
interface Tracked {
  /** A read or a next page is running, or the question changed and its read is about to start. */
  readonly loading: boolean;
  readonly refresh: () => Promise<void>;
  /** Runs `page`, which reads a next page, unless something is loading; it is loading itself until its question changes. */
  readonly more: (page: () => Promise<void>) => Promise<void>;
}

/**
 * Runs the shared loop: re-read on argument change, focus, own change and push topic, and while the server builds the list;
 * abort the previous read.
 */
export function track<T>(
  tarol: { readonly client: TarolClient; readonly push?: PushClient },
  source: () => Source<T> | null,
  options: QueryOptions,
  apply: (r: Result<T>, again: boolean) => void,
): Tracked {
  let loading = $state(false);
  // the read starts in an effect, a moment after the question changed: what is shown in between is not its answer
  const wanted = $derived(source()); // reads the caller's $state
  let asked: Source<T> | null = null;
  let current: Source<T> | null = null;
  let controller: AbortController | undefined;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  /** The question whose next page is being read. */
  let paging = $state.raw<Source<T> | null>(null);
  // the latest position of a pushed message that no answer has reached yet: whatever reads next has to wait for it too
  let after: string | undefined;

  const run = async (times = 0): Promise<void> => {
    const s = current;
    if (!s) return;
    controller?.abort();
    clearTimeout(waiting);
    const c = (controller = new AbortController());
    const position = after;
    // asked again by itself: what is shown stays as it is until there is something new
    if (!times) loading = true;
    try {
      const r = await s.load(c.signal, position);
      if (c.signal.aborted) return;
      // only a read that asks again keeps a position the server didn't reach: it could be one of another system's feed
      if (r.ok && after === position && !(r.stale && s.again)) after = undefined;
      apply(r, times > 0);
      // building: the client has waited already, a few times. Whoever looks at the page need not load it again
      const ms = r.ok
        ? s.again?.(r, times)
        : r.violation.kind === 'error' && r.violation.code === 'Projection.Building' && buildingAgain;
      if (ms) waiting = setTimeout(() => void run(r.ok ? times + 1 : 0), ms);
    } catch (error) {
      if (!c.signal.aborted) throw error;
    } finally {
      if (controller === c) loading = false;
    }
  };

  // pushed messages: one read in flight and at most one queued after it, never one read per message of a burst; the
  // queued read waits for the latest position of the messages it stands for (Tarol-Read-After, BC-23)
  let messages = 0;
  const coalesced = async (position?: string): Promise<void> => {
    if (position && !(after && comparePositions(position, after) < 0)) after = position;
    if (messages++) return;
    try {
      do {
        messages = 1;
        await run();
      } while (messages > 1);
    } finally {
      messages = 0;
    }
  };

  $effect(() => {
    current = asked = wanted; // a filter change re-runs this effect
    void run();
    return () => {
      current = null; // nothing is read for a page that is gone
      controller?.abort();
      clearTimeout(waiting);
    };
  });

  $effect(() => {
    const offs: (() => void)[] = [];
    if (options.revalidateOnChange !== false) {
      const map = (followers ??= new WeakMap());
      const reads = map.get(tarol.client) ?? [];
      map.set(tarol.client, reads);
      const own: Follower = { run, last: Promise.resolve() };
      reads.push(own);
      offs.push(
        tarol.client.onChange(() => void follow(own)),
        () => reads.splice(reads.indexOf(own), 1),
      );
    }
    if (options.revalidateOnFocus !== false) {
      const onFocus = (): void => void run();
      const onVisible = (): void => {
        if (document.visibilityState === 'visible') void run();
      };
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onVisible);
      offs.push(() => {
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisible);
      });
    }
    const topics: readonly (string | LiveTopic)[] = [options.live ?? []].flat();
    if (tarol.push && topics.length > 0) {
      for (const t of topics) {
        const spec: LiveTopic = typeof t === 'string' ? { topic: t } : t;
        offs.push(
          tarol.push.subscribe(spec.topic, (m) => {
            const other = spec.stream !== undefined && current?.stream !== undefined && spec.stream !== current.stream;
            const subject = spec.subject === undefined ? (other ? null : current?.subject) : spec.subject;
            if (subject != null && m.subject !== subject) return;
            if (spec.subject === undefined && m.subject != null && current?.accepts && !current.accepts(m.subject))
              return;
            // the cache already has this revision (e.g. this client's own change): nothing to read (BC-23)
            if (subject != null && m.revision != null && current?.known?.(m.revision)) return;
            void coalesced(m.position ?? undefined);
          }),
        );
      }
      offs.push(tarol.push.onReconnect(() => void coalesced()));
    }
    return () => {
      for (const off of offs) off();
    };
  });

  const tracked: Tracked = {
    refresh: () => run(),
    get loading() {
      return loading || (wanted !== null && (wanted !== asked || wanted === paging));
    },
    async more(page) {
      if (tracked.loading) return;
      const s = (paging = asked);
      try {
        await page();
      } finally {
        if (paging === s) paging = null;
      }
    },
  };
  return tracked;
}

/**
 * A reactive read of a view (or any single resource). Call it during component initialisation. `request` may read
 * `$state`; when it changes, the query reads again. Return `null` to read nothing (e.g. no id selected yet). While the server
 * builds the list (`Projection.Building`) it asks again every 5 seconds, as {@link list} and {@link all} do.
 */
export function query<T>(request: () => ReadRequest | null, options: QueryOptions = {}): Query<T> {
  const tarol = options.tarol ?? getTarol();
  let value = $state<T | undefined>();
  let ready = $state(false);
  let violation = $state<Violation | undefined>();
  let requestId = $state<string | undefined>();
  let version = $state<number | undefined>();
  let stale = $state(false);

  const read = track<T>(
    tarol,
    () => {
      const r = $state.snapshot(request());
      return r
        ? {
            subject: r.subject,
            stream: r.stream,
            known: (revision) => version !== undefined && revision <= version,
            load: (signal, readAfter) =>
              tarol.client.read<T>(r.path, { ...(r.query ? { query: r.query } : {}), signal, readAfter }),
          }
        : null;
    },
    options,
    (r) => {
      if (r.ok) {
        value = r.value;
        ready = true;
        version = r.version;
        stale = r.stale;
        violation = undefined;
        requestId = undefined;
      } else {
        violation = r.violation;
        requestId = r.requestId;
      }
    },
  );

  return {
    get value() {
      return value;
    },
    get loading() {
      return read.loading;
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
    get version() {
      return version;
    },
    get stale() {
      return stale;
    },
    refresh: read.refresh,
    patch(update) {
      const before = value;
      if (before === undefined) return () => void read.refresh();
      const shown = (value = update(before));
      return () => {
        // a read that arrived meanwhile is newer than both: keep it
        if (value === shown) value = before;
        void read.refresh();
      };
    },
  };
}

/** The most pages a revalidation of a {@link list} reads again; the pages after them are dropped. */
const revalidatedPages = 20;

/**
 * A reactive keyset-paged list. `request` may read `$state` (filters, sort); a change reads the first page again.
 * `more()` appends the next page. A revalidation (focus, an own change, a pushed message, `refresh()`) reads the pages
 * loaded so far again, so the rows a person loaded stay. Pass `key` when the rows can change while a person pages.
 */
export function list<T>(request: () => ReadRequest | null, options: ListOptions<T> = {}): List<T> {
  const tarol = options.tarol ?? getTarol();
  let items = $state.raw<readonly T[]>([]);
  let next = $state<string | null>(null);
  let total = $state<number | undefined>();
  let ready = $state(false);
  let violation = $state<Violation | undefined>();
  let requestId = $state<string | undefined>();
  let stale = $state(false);
  let last: ReadRequest | null = null;
  // the pages in `items` (the first and one per more()), and the pages the last revalidation read
  let pages = 1;
  let got = 1;

  const page = (r: ReadRequest, signal: AbortSignal, after?: string, readAfter?: string) =>
    tarol.client.read<Page<T>>(r.path, {
      query: after === undefined ? { ...r.query } : { ...r.query, after },
      signal,
      readAfter,
    });

  const read = track<Page<T>>(
    tarol,
    () => {
      const r = (last = $state.snapshot(request()));
      if (!r) return null;
      let started = false;
      return {
        subject: r.subject,
        load: async (signal, readAfter) => {
          if (!started) pages = 1; // another request (a filter, a sort): its first page only
          started = true;
          const first = await page(r, signal, undefined, readAfter);
          if (!first.ok) return first;
          let { items: rows, next: cursor } = first.value;
          let anyStale = first.stale;
          // the pages more() added too (SVC-4): a page's ETag covers only its own rows, so each is asked, and one that
          // did not change is a 304. `pages` is read each time: a more() that answered meanwhile counts
          let n = 1;
          for (; n < Math.min(pages, revalidatedPages) && cursor !== null; n++) {
            const more = await page(r, signal, cursor, readAfter);
            if (!more.ok) return more;
            rows = append(rows, more.value.items, options.key);
            cursor = more.value.next;
            anyStale ||= more.stale;
          }
          if (!signal.aborted) got = n; // a read given up must not count for the one that replaced it
          return n === 1 ? first : { ...first, value: { ...first.value, items: rows, next: cursor }, stale: anyStale };
        },
      };
    },
    options,
    (r) => {
      if (r.ok) {
        items = r.value.items;
        pages = got;
        ready = true;
        next = r.value.next;
        total = r.value.total;
        stale = r.stale;
        violation = undefined;
        requestId = undefined;
      } else {
        violation = r.violation;
        requestId = r.requestId;
      }
    },
  );

  return {
    get items() {
      return items;
    },
    get total() {
      return total;
    },
    get hasMore() {
      return next !== null;
    },
    get loading() {
      return read.loading;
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
    refresh: read.refresh,
    patch(update) {
      const before = items;
      const shown = (items = update(before));
      return () => {
        if (items === shown) items = before;
        void read.refresh();
      };
    },
    async more() {
      const r = last;
      const after = next;
      if (!r || after === null) return;
      await read.more(async () => {
        const added = await page(r, new AbortController().signal, after);
        // the filters changed meanwhile, or a revalidation found another page after the ones shown
        if (r !== last || next !== after) return;
        if (added.ok) {
          pages++;
          items = append(items, added.value.items, options.key);
          next = added.value.next;
          total = added.value.total ?? total; // the newer count, with rows added since the first page
          violation = undefined;
          requestId = undefined;
        } else {
          violation = added.violation;
          requestId = added.requestId;
        }
      });
    },
  };
}

/**
 * A reactive read of a whole list, for what needs every row (a graph, a join or a sum in the browser): it follows the
 * pages to the end, at most `max` rows, and says with `complete` / `truncated` whether that was all. `request` may read
 * `$state`; a change reads again from the first page. A table a person scrolls uses {@link list}.
 */
export function all<T>(request: () => ReadRequest | null, options: AllOptions = {}): All<T> {
  const tarol = options.tarol ?? getTarol();
  let items = $state.raw<readonly T[]>([]);
  let total = $state<number | undefined>();
  let complete = $state(false);
  let ready = $state(false);
  let violation = $state<Violation | undefined>();
  let requestId = $state<string | undefined>();
  let stale = $state(false);

  const read = track<Rows<T>>(
    tarol,
    () => {
      const r = $state.snapshot(request());
      return r
        ? {
            subject: r.subject,
            load: (signal, readAfter) =>
              readAll<T>(tarol.client, r.path, {
                ...(r.query ? { query: r.query } : {}),
                ...(options.max === undefined ? {} : { max: options.max }),
                signal,
                readAfter,
              }),
          }
        : null;
    },
    options,
    (r) => {
      if (r.ok) {
        // every page a 304, with the very rows shown: keep the array so nothing derived from it runs again. A 304 alone says
        // less: the client may know the page from another request, or from a read that was given up before its last page
        const rows = r.value.items;
        if (!r.notModified || rows.length !== items.length || rows.some((x, i) => x !== items[i])) items = rows;
        total = r.value.total;
        complete = r.value.complete;
        ready = true;
        stale = r.stale;
        violation = undefined;
        requestId = undefined;
      } else {
        violation = r.violation;
        requestId = r.requestId;
      }
    },
  );

  return {
    get items() {
      return items;
    },
    get total() {
      return total;
    },
    get complete() {
      return complete;
    },
    get truncated() {
      return ready && !complete;
    },
    get loading() {
      return read.loading;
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
    refresh: read.refresh,
  };
}
