import { fileOr } from './files.js';
import { comparePositions, isPosition } from './position.js';
import {
  challengeOf,
  fallbackCode,
  toViolation,
  type Failed,
  type Ok,
  type Result,
  type SignInChallenge,
} from './result.js';

/**
 * The port through which the client gets credentials (philosophy P5: auth is handled once). `@clorat/tarol-oidc`
 * implements it; tests pass a fixed token.
 */
export interface TokenProvider {
  /**
   * The current access token, or `null` when signed out. Called for every request. When it throws or rejects (it could not
   * reach the identity provider), nothing is sent and the client answers `Network`; `offlineReads` still answers a kept read.
   */
  token(): Promise<string | null> | string | null;
  /** The tenant the token belongs to; part of every cache key so two tenants never share an entry. */
  tenant(): string | null;
  /**
   * Tries to get a new token after a 401; `true` when the request should be repeated once, `false` when the session is
   * over (the 401 is the answer). When it throws or rejects, the client answers `Network`.
   */
  refresh?(): Promise<boolean>;
  /**
   * Lets the person sign in again for a change that needs it (Tarol-Net `FreshSignIn`, a violation's `signIn`). It may leave
   * the page, as `@clorat/tarol-oidc`'s does: the person sends the change again when they are back.
   */
  readonly signInAgain?: (challenge: SignInChallenge) => Promise<void>;
}

/** Settings of {@link createClient}. */
export interface ClientOptions {
  /** The backend's base URL, e.g. `/api` (same origin) or `https://api.example.com`. */
  readonly baseUrl: string;
  /** Supplies the access token and tenant; without it requests are anonymous. */
  readonly tokens?: TokenProvider;
  /** Defaults to `globalThis.fetch`, taken at call time. */
  readonly fetch?: typeof fetch;
  /** Entries kept by the ETag cache (least recently used are dropped). Default 200. */
  readonly cacheSize?: number;
  /** Repeats after a network failure, with the same idempotency key and body bytes. Default 2. */
  readonly retries?: number;
  /** Waits between repeats; tests inject a fake. Defaults to `setTimeout`. */
  readonly sleep?: (ms: number) => Promise<void>;
  /**
   * The longest one attempt of a request may take, in milliseconds, from sending it to the end of its answer's body. After
   * that the attempt is aborted and counts as a network failure: repeated like one (a change with the same idempotency
   * key), then `Network`. `0` waits as long as the browser does. Default 30000.
   */
  readonly timeout?: number;
  /**
   * {@link ClientOptions.timeout} of the requests that carry or answer files (a change with `files`, an operation with
   * `file`): they take longer on a slow connection. Default 300000 (5 minutes).
   */
  readonly fileTimeout?: number;
}

/**
 * A change (a write) as the generated client describes it. `T` is the value a successful change returns: the generated
 * request of a creation is a `ChangeRequest<Created<…>>`, so `client.change(…)` and `changeForm(…)` infer it (type only,
 * nothing of it exists at run time).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- T is only carried for inference (TS-11)
export interface ChangeRequest<T = undefined> {
  /** The HTTP method the backend entry declares. */
  readonly method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** The path below the base URL, with route values already encoded. */
  readonly path: string;
  /** The JSON body; omitted for a change without one. */
  readonly body?: unknown;
  /**
   * The files of a change that takes files (Tarol-Net `[File] FileRef` members), by their member's JSON name. With it the
   * change is sent as `multipart/form-data`: the part `input` holds `body` as JSON, every file that is not `null` or
   * `undefined` its own part. Set it (even to `{}`) for every change that takes files: the backend answers 415 to JSON.
   */
  readonly files?: Readonly<Record<string, Blob | null | undefined>>;
}

/** Per-call settings of a change. */
export interface ChangeOptions {
  /** The idempotency key of this user intent; pass the same key to retry the same intent. Default: a new UUID. */
  readonly key?: string;
  /** Sends `If-Match: "<version>"`; a stale version is answered with 409 `Stream.VersionConflict`. */
  readonly expectedVersion?: number;
  /** Aborts the request; an aborted call throws, as `fetch` does. */
  readonly signal?: AbortSignal;
  /** This call's {@link ClientOptions.timeout} in milliseconds; `0` for none. */
  readonly timeout?: number;
  /**
   * Extra request headers, e.g. the outbox's `tarol-device`. They never replace the client's own (`idempotency-key`,
   * `if-match`, `content-type`, `accept`, `authorization`, `traceparent`, `tarol-read-after`): those are dropped.
   */
  readonly headers?: Readonly<Record<string, string>>;
  /**
   * Asked before every attempt, after its token was taken: when it answers `false` the request is not sent and the call
   * answers `Network` (status 0). The outbox stops a change with it when another person signed in meanwhile.
   */
  readonly when?: () => boolean;
}

/**
 * A query-string value; `undefined` and `null` are left out. An array repeats the key once per element, in order
 * (`{ tags: ['a', 'b'] }` is `?tags=a&tags=b`, as Tarol-Net reads a set filter); an empty array sends nothing.
 */
export type QueryValue = string | number | boolean | readonly (string | number | boolean)[] | null | undefined;

/** Per-call settings of a read. */
export interface ReadOptions {
  /** Filters, `sort`, `limit`, `after`, `count`: the list's query-string parameters. */
  readonly query?: Readonly<Record<string, QueryValue>>;
  /** Aborts the request; an aborted call throws, as `fetch` does. */
  readonly signal?: AbortSignal;
  /** This call's {@link ClientOptions.timeout} in milliseconds; `0` for none. */
  readonly timeout?: number;
  /**
   * Read after this `Tarol-Position` too (a pushed message's `position`), not only after this client's own changes: the
   * later of the two is sent as `Tarol-Read-After`. A value that is not a position is ignored.
   */
  readonly readAfter?: string | undefined;
}

/**
 * A request of an operation (Tarol-Net `IOperation`, `x-tarol-kind: operation`): it calls another system or makes a
 * document. It commits nothing by itself, so it has no idempotency key and `T` is just its answer.
 */
export interface OperationRequest<T = undefined> {
  /** The HTTP method the backend entry declares. */
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** The path below the base URL, with route values already encoded. */
  readonly path: string;
  /** The query-string parameters of a GET. */
  readonly query?: Readonly<Record<string, QueryValue>>;
  /** The JSON body; omitted for an operation without one. */
  readonly body?: unknown;
  /** The answer is a file: `T` is `FileAnswer`. */
  readonly file?: true;
  /** Never set; it carries the answer's type. */
  readonly answers?: T;
}

/** Options of {@link TarolClient.run}. */
export interface OperationOptions {
  /** Aborts the request; an aborted call throws, as `fetch` does. */
  readonly signal?: AbortSignal;
  /** This call's {@link ClientOptions.timeout} in milliseconds; `0` for none. */
  readonly timeout?: number;
}

/** What a creation returns: the new aggregate's id and version 1. */
export interface Created<I extends string = string> {
  /** The new aggregate's id (a UUIDv7). */
  readonly id: I;
  /** Always 1 for a new aggregate. */
  readonly version: number;
}

/** One value of a facet and how many rows of the list's filters hold it (Tarol-Net queries.md §28). */
export interface FacetCount<V = unknown> {
  /** The value as the filter reads it (an enum's name, an id, `true`); `null` for the rows without one. */
  readonly value: V;
  /** The rows that hold it (an array column: the rows whose array holds it). */
  readonly count: number;
}

/** The facets of a list by name, each the values held with their counts, the most frequent first. */
export type Facets = Readonly<Record<string, readonly FacetCount[]>>;

/**
 * A keyset page of a list (`{items, next, total?, facets?}`); pass `next` as `after` to get the following page. `F` types
 * the facet counts (tarol-codegen's `<List>Facets`).
 */
export interface Page<T, F extends object = Facets> {
  /** The rows of this page, in the query's sort order. */
  readonly items: readonly T[];
  /** The cursor of the next page, or `null` on the last page. */
  readonly next: string | null;
  /** The number of all matching rows, when the query asked for it (`count: true`). */
  readonly total?: number;
  /**
   * With `facets: [...]`: per asked facet the values held by every row of the filters (and the caller's scope, not only
   * this page), the most frequent first, at most 500.
   */
  readonly facets?: Partial<F>;
  /** With `facets`: the asked facets that hold more values than answered. */
  readonly facetsCapped?: readonly (keyof F & string)[];
}

/** A change the client committed, as reported to {@link TarolClient.onChange} listeners. */
export interface ChangeEvent {
  /** The change's HTTP method. */
  readonly method: string;
  /** The change's path below the base URL. */
  readonly path: string;
  /** The commit's `Tarol-Position`, when the answer carried one. */
  readonly position?: string;
}

/** The framework-free Tarol client. */
export interface TarolClient {
  /** Runs a change: idempotency key, `If-Match`, problem mapping, retry on network failure. */
  change<T = undefined>(request: ChangeRequest<T>, options?: ChangeOptions): Promise<Result<T>>;
  /** Reads a view or a list: ETag revalidation (304 reuses the cache), `Tarol-Read-After` after own changes. */
  read<T>(path: string, options?: ReadOptions): Promise<Result<T>>;
  /**
   * Runs an operation. Unlike a change it is never repeated after a network failure unless it is a GET (the backend can't
   * tell a repeated one), and listeners of {@link TarolClient.onChange} are not called: revalidate what it changed yourself.
   */
  run<T = undefined>(request: OperationRequest<T>, options?: OperationOptions): Promise<Result<T>>;
  /** The full URL of a path and query, as the client sends it. */
  url(path: string, query?: Readonly<Record<string, QueryValue>>): string;
  /** Drops cached reads whose path starts with the prefix (all when omitted). */
  invalidate(prefix?: string): void;
  /** Called after every committed change; the Svelte layer revalidates queries with it. Returns the unsubscribe. */
  onChange(listener: (event: ChangeEvent) => void): () => void;
  /** {@link TokenProvider.signInAgain} of the client's tokens; absent when they have none. */
  readonly signInAgain?: (challenge: SignInChallenge) => Promise<void>;
  /** The latest `Tarol-Position` of this client's own changes, sent as `Tarol-Read-After`. */
  readonly position: string | null;
}

interface Entry {
  readonly etag: string;
  readonly value: unknown;
  readonly version?: number;
}

interface Answer {
  readonly response: Response | null;
  readonly body: unknown;
}

const json = 'application/json';
/**
 * The abort reason of the signal `fetch` gets for a GET whose token could not be fetched: the request must not be sent, and
 * `offlineReads` answers a kept path from its store. Not part of the public API.
 */
export const noToken = 'Tarol.NoToken';
/** No answer: reported as status 0, `Network`. */
const none: Answer = { response: null, body: undefined };
/** Headers the client sets itself; {@link ChangeOptions.headers} cannot replace them. */
const reserved = new Set([
  'idempotency-key',
  'if-match',
  'content-type',
  'accept',
  'authorization',
  'traceparent',
  'tarol-read-after',
]);

/** Creates a client. Nothing is touched at import or creation time, so it is safe outside a browser. */
export function createClient(options: ClientOptions): TarolClient {
  const base = options.baseUrl.replace(/\/+$/, '');
  const limit = options.cacheSize ?? 200;
  const retries = options.retries ?? 2;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const timeout = options.timeout ?? 30_000;
  const fileTimeout = options.fileTimeout ?? 300_000;
  const cache = new Map<string, Entry>();
  const listeners = new Set<(e: ChangeEvent) => void>();
  let position: string | null = null;

  const url = (path: string, query?: Readonly<Record<string, QueryValue>>): string => {
    const params = new URLSearchParams();
    // an array repeats the key once per element, in order (?tags=a&tags=b): Tarol-Net reads a set filter so
    for (const [k, v] of Object.entries(query ?? {}))
      for (const e of [v].flat()) if (e !== undefined && e !== null) params.append(k, String(e));
    const qs = params.toString();
    return base + path + (qs ? `?${qs}` : '');
  };

  async function send(
    target: string,
    init: RequestInit,
    headers: Record<string, string>,
    ms: number,
    repeat = retries,
    read = decode,
    when?: () => boolean,
  ): Promise<Answer> {
    const doFetch = options.fetch ?? globalThis.fetch;
    const caller = init.signal;
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      // one attempt has `ms` from sending to the end of the body: a connection that accepts and then stalls never rejects
      const limit = new AbortController();
      const stop = (): void => {
        limit.abort(caller?.reason);
      };
      // a provider that throws (its refresh found no network) is a network failure, never an exception (SVC-1)
      let token: string | null | undefined;
      try {
        token = await options.tokens?.token();
      } catch {
        // nothing is sent without the token: a change is not tried at all, and a GET only reaches `fetch` with a signal
        // that is already aborted, so `offlineReads` can answer a kept path and a network `fetch` rejects at once
        if (caller?.aborted) throw caller.reason;
        if (init.method !== 'GET') {
          if (attempt >= repeat) return none;
          await sleep(250 * 2 ** attempt);
          continue;
        }
        limit.abort(noToken);
      }
      if (when?.() === false) return none;
      const h: Record<string, string> = { accept: json, traceparent: traceparent(), ...headers };
      if (token) h['authorization'] = `Bearer ${token}`;
      caller?.addEventListener('abort', stop);
      // setTimeout takes at most 2^31-1 ms; anything else (0, negative, NaN, Infinity) is no timeout
      const timer = ms > 0 && ms < 2 ** 31 ? setTimeout(stop, ms) : undefined;
      let response: Response | undefined;
      let body: unknown;
      try {
        if (caller?.aborted) stop();
        response = await doFetch(target, { ...init, headers: h, signal: limit.signal });
        body = await (response.status === 503 && attempt < 3 ? decode : read)(response);
      } catch (error) {
        // the caller's abort throws; so does a body that failed for another reason than the timeout (as before)
        if (caller?.aborted || (response && !limit.signal.aborted)) throw error;
        if (attempt < repeat) {
          await sleep(250 * 2 ** attempt);
          continue;
        }
        return none;
      } finally {
        clearTimeout(timer);
        caller?.removeEventListener('abort', stop);
      }
      // a refreshed token tells of the same sign-in: it can't answer the challenge
      if (response.status === 401 && !refreshed && options.tokens?.refresh && !challengeOf(response)) {
        refreshed = true;
        try {
          if (await options.tokens.refresh()) {
            attempt--;
            continue;
          }
        } catch {
          return none;
        }
      }
      if (response.status === 503 && attempt < 3 && isBuilding(body)) {
        const after = Number(response.headers.get('retry-after'));
        await sleep((Number.isFinite(after) && after > 0 ? after : 1) * 1000);
        continue;
      }
      return { response, body };
    }
  }

  function failed(answer: Answer): Failed {
    const status = answer.response?.status ?? 0;
    const body = answer.body as { traceId?: unknown } | undefined;
    const challenge = answer.response && challengeOf(answer.response);
    const requestId =
      answer.response?.headers.get('tarol-request-id') ?? (typeof body?.traceId === 'string' ? body.traceId : null);
    return {
      ok: false,
      status,
      violation:
        challenge ?? (status === 0 ? { kind: 'error', code: fallbackCode(0) } : toViolation(status, answer.body)),
      ...(requestId ? { requestId } : {}),
    };
  }

  function ok<T>(response: Response, value: unknown, notModified: boolean, version?: number): Ok<T> {
    const p = response.headers.get('tarol-position');
    const requestId = response.headers.get('tarol-request-id');
    return {
      ok: true,
      value: value as T,
      status: response.status,
      replayed: response.headers.get('idempotent-replayed') === 'true',
      stale: response.headers.get('tarol-stale') === 'true',
      notModified,
      ...(version === undefined ? {} : { version }),
      ...(p ? { position: p } : {}),
      ...(requestId ? { requestId } : {}),
    };
  }

  return {
    ...(options.tokens?.signInAgain && {
      signInAgain: (challenge) => options.tokens?.signInAgain?.(challenge) ?? Promise.resolve(),
    }),
    url,
    get position() {
      return position;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    invalidate(prefix) {
      if (prefix === undefined) cache.clear();
      else
        for (const k of [...cache.keys()]) if (k.slice(k.indexOf(' ') + 1).startsWith(base + prefix)) cache.delete(k);
    },

    async change<T>(request: ChangeRequest<T>, o: ChangeOptions = {}): Promise<Result<T>> {
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(o.headers ?? {}))
        if (!reserved.has(name.toLowerCase())) headers[name.toLowerCase()] = value;
      headers['idempotency-key'] = o.key ?? globalThis.crypto.randomUUID();
      if (o.expectedVersion !== undefined) headers['if-match'] = `"${String(o.expectedVersion)}"`;
      const init: RequestInit = { method: request.method };
      if (request.files !== undefined) {
        // built once: a retry sends the same parts; the backend's key fingerprint is the JSON and the files' hashes, so
        // the new boundary fetch writes each time does not matter. No content type: fetch writes it with the boundary.
        const form = new FormData();
        if (request.body !== undefined) form.append('input', new Blob([JSON.stringify(request.body)], { type: json }));
        for (const [name, file] of Object.entries(request.files)) if (file) form.append(name, file);
        init.body = form;
      } else if (request.body !== undefined) {
        headers['content-type'] = json;
        init.body = JSON.stringify(request.body); // serialized once: a retry sends the same bytes (the key's fingerprint)
      }
      if (o.signal) init.signal = o.signal;
      const answer = await send(
        url(request.path),
        init,
        headers,
        o.timeout ?? (request.files === undefined ? timeout : fileTimeout),
        retries,
        decode,
        o.when,
      );
      const r = answer.response;
      if (!r?.ok) return failed(answer);
      const p = r.headers.get('tarol-position');
      if (p && (position === null || comparePositions(p, position) > 0)) position = p;
      const event: ChangeEvent = { method: request.method, path: request.path, ...(p ? { position: p } : {}) };
      for (const l of listeners) l(event);
      return ok<T>(r, answer.body, false, versionOf(r));
    },

    async run<T>(request: OperationRequest<T>, o: OperationOptions = {}): Promise<Result<T>> {
      const headers: Record<string, string> = {};
      const init: RequestInit = { method: request.method };
      if (request.body !== undefined) {
        headers['content-type'] = json;
        init.body = JSON.stringify(request.body);
      }
      if (request.file) headers['accept'] = '*/*';
      if (o.signal) init.signal = o.signal;
      const answer = await send(
        url(request.path, request.query),
        init,
        headers,
        o.timeout ?? (request.file ? fileTimeout : timeout),
        request.method === 'GET' ? retries : 0,
        request.file ? fileOr(decode) : decode,
      );
      return answer.response?.ok ? ok<T>(answer.response, answer.body, false) : failed(answer);
    },

    async read<T>(path: string, o: ReadOptions = {}): Promise<Result<T>> {
      const target = url(path, o.query);
      const key = `${options.tokens?.tenant() ?? '-'} ${target}`;
      const cached = cache.get(key);
      const headers: Record<string, string> = {};
      if (cached) headers['if-none-match'] = cached.etag;
      const after =
        o.readAfter !== undefined &&
        isPosition(o.readAfter) &&
        (position === null || comparePositions(o.readAfter, position) > 0)
          ? o.readAfter
          : position;
      if (after) headers['tarol-read-after'] = after;
      const init: RequestInit = { method: 'GET' };
      if (o.signal) init.signal = o.signal;
      const answer = await send(target, init, headers, o.timeout ?? timeout);
      const r = answer.response;
      if (r?.status === 304 && cached) {
        cache.delete(key);
        cache.set(key, cached);
        return ok<T>(r, cached.value, true, cached.version);
      }
      if (!r?.ok) return failed(answer);
      const etag = r.headers.get('etag');
      const version = versionOf(r);
      if (etag) {
        cache.delete(key);
        cache.set(key, { etag, value: answer.body, ...(version === undefined ? {} : { version }) });
        const oldest = cache.keys().next();
        if (cache.size > limit && !oldest.done) cache.delete(oldest.value);
      }
      return ok<T>(r, answer.body, false, version);
    },
  };
}

async function decode(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 304) return undefined;
  if (!(response.headers.get('content-type') ?? '').includes('json')) return undefined;
  const text = await response.text();
  return text ? (JSON.parse(text) as unknown) : undefined;
}

function isBuilding(body: unknown): boolean {
  return typeof body === 'object' && body !== null && (body as { code?: unknown }).code === 'Projection.Building';
}

/**
 * A strong `ETag: "<n>"` is the aggregate's version, also with more behind it: `"<n>-<hash>"` of a view built for its reader,
 * `"<n>-zstd"` from a proxy that compresses (Caddy). Weak list tags are not versions.
 */
function versionOf(r: Response): number | undefined {
  const m = /^"(\d+)(?:-[^"]*)?"$/.exec(r.headers.get('etag') ?? '');
  return m?.[1] === undefined ? undefined : Number(m[1]);
}

function traceparent(): string {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(24));
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `00-${hex.slice(0, 32)}-${hex.slice(32)}-01`;
}
