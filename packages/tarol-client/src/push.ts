import type { TokenProvider } from './client.js';

/** A message from the backend's UI push hub (`PushedMessage` in `Tarol.Messaging.SignalR`). */
export interface PushedMessage<T = unknown> {
  /** The topic, `<system>.<name>`. */
  readonly topic: string;
  /** The event id for a forwarded message, a new UUIDv7 for a published one. */
  readonly id: string;
  /** The contract version. */
  readonly version: number;
  /** The stream id for a forwarded message, else `null`. */
  readonly subject: string | null;
  /** ISO 8601 with offset. */
  readonly time: string;
  /** The source system, or the publishing user's `sub` (stamped by the server). */
  readonly sender: string;
  /** The contract's JSON payload. */
  readonly data: T;
  /**
   * The stream's version after the event (a view's `ETag` version), or `null` for a client's publish and an older backend
   * (Tarol-Net BC-23, `0.1.0-preview.5`).
   */
  readonly revision?: number | null;
  /** The event's `Tarol-Position` (`<tx>.<pos>`), to read after it; `null` for a client's publish and an older backend. */
  readonly position?: string | null;
  /**
   * The key of a keyed application event (Tarol-Net `AddUiEvents`, `Keyed<T>`), e.g. an edit session's id: the key the
   * client subscribed with (`subscribe(topic, key, handler)`). Absent for every other message.
   */
  readonly key?: string | null;
}

/**
 * A UI push topic as `@clorat/tarol-codegen` generates it from the backend's `x-tarol-topics`: its name, the aggregate its
 * messages are about (their `subject` is that stream's id), whether clients subscribe per key and, as a type only, its
 * payload. Pass it as a live topic.
 */
export interface Topic<T = unknown, S extends string = string, K extends boolean = boolean> {
  /** The topic, `<system>.<name>`. */
  readonly topic: string;
  /** The aggregate type whose id is the messages' `subject`, when the backend knows it. */
  readonly stream?: S;
  /** `true` for a keyed topic: subscribe with a key (`subscribe(topic, key, handler)`); absent otherwise. */
  readonly keyed?: K;
  /** Never set: carries the payload type `T` for `PushedMessage<T>`. */
  readonly payload?: T;
}

/** The connection state. */
export type PushState = 'connecting' | 'connected' | 'reconnecting' | 'closed';

/** Settings of {@link connectPush}. */
export interface PushOptions {
  /** The hub URL, e.g. `/api/tarol/messages`. */
  readonly url: string;
  /** Supplies the token for every connect attempt (a fresh one each time). */
  readonly tokens?: TokenProvider;
  /** Defaults to `globalThis.WebSocket` / `globalThis.fetch`, taken at call time. */
  readonly WebSocket?: typeof WebSocket;
  /** Used for the negotiate request. */
  readonly fetch?: typeof fetch;
  /** Reconnect delays in ms; the last one repeats forever. Default `[0, 1000, 2000, 5000, 10000]`, each ±20 %. */
  readonly delays?: readonly number[];
  /** Random source for the jitter; tests pass a constant. */
  readonly random?: () => number;
  /** A refused subscription, e.g. `{ code: 'Hub.Forbidden', detail: 'Subscribe billing.secret' }`; `key` for a keyed one. */
  readonly onRefused?: (topic: string, refusal: HubRefusal, key?: string) => void;
  /** A handler threw; the other handlers still run. Default: the browser's `reportError`, when there is one. */
  readonly onError?: (error: unknown) => void;
}

/** A live connection to the hub. Reconnects forever until {@link PushClient.close}. */
export interface PushClient {
  /** Subscribes a handler; the subscription survives reconnects. Returns the unsubscribe. */
  subscribe<T = unknown>(topic: string, handler: (message: PushedMessage<T>) => void): () => void;
  /**
   * Subscribes a handler to one key of a keyed topic (hub `SubscribeKey`), e.g. the changes of one edit session; the
   * subscription survives reconnects. Returns the unsubscribe. Only messages with this key reach the handler.
   */
  subscribe<T = unknown>(topic: string, key: string, handler: (message: PushedMessage<T>) => void): () => void;
  /** Publishes to a client topic; resolves with the hub's refusal, or `null` when accepted. */
  publish(topic: string, data: unknown): Promise<HubRefusal | null>;
  /** Called after every reconnect (not the first connect): the server has no replay, so refetch state over HTTP. */
  onReconnect(listener: () => void): () => void;
  /** Called on every state change. Returns the unsubscribe. */
  onState(listener: (state: PushState) => void): () => void;
  /** The current state. */
  readonly state: PushState;
  /** Ends the connection and the restart loop for good. */
  close(): void;
}

/**
 * A refusal of the hub: `HubException` messages are `<code>: <detail>`, and SignalR may wrap them in its own text.
 * Codes: `Hub.Forbidden` (the topic or key is not readable or writable for the user), `Hub.Topic` (not a topic name),
 * `Hub.Key` (a keyed topic without a key, a key for another topic, or not a key), `Auth.Tenant` (no usable tenant claim); the client adds `Hub.Disconnected` (not connected, the call was not sent) and
 * `Hub.Error` (any other text). Codes are message ids like the HTTP codes (philosophy P7).
 */
export interface HubRefusal {
  /** The code, e.g. `Hub.Forbidden`. */
  readonly code: string;
  /** The text after `<code>: `, e.g. `Subscribe billing.secret`; for logs. */
  readonly detail: string;
  /** The whole text as received, SignalR's wrapper included. */
  readonly message: string;
}

const hubCodes = ['Hub.Forbidden', 'Hub.Topic', 'Hub.Key', 'Auth.Tenant'];

/** Reads a hub error message as a {@link HubRefusal}: the first known `<code>: ` inside it, else `Hub.Error`. */
export function hubRefusal(message: string): HubRefusal {
  let best: { code: string; at: number } | undefined;
  for (const code of hubCodes) {
    const at = message.indexOf(`${code}: `);
    if (at >= 0 && (best === undefined || at < best.at)) best = { code, at };
  }
  if (!best) return { code: 'Hub.Error', detail: message, message };
  return { code: best.code, detail: message.slice(best.at + best.code.length + 2), message };
}

const disconnected: HubRefusal = { code: 'Hub.Disconnected', detail: '', message: '' };

const RS = '\u001e';
const topicRule = /^[^.\s/]+\.[^\s/]+$/;

/** `true` for a valid topic name: `<system>.<name>`, at most 200 characters, no whitespace or `/`. */
export function isTopic(topic: string): boolean {
  return topic.length <= 200 && topicRule.test(topic);
}

// eslint-disable-next-line no-control-regex -- the hub's rule for keys is exactly "no control characters"
const controlChar = /[\u0000-\u001f\u007f-\u009f]/;

/** `true` for a valid key of a keyed topic: 1 to 200 characters, no control characters (Tarol-Net's hub rule). */
export function isKey(key: string): boolean {
  return key.length > 0 && key.length <= 200 && !controlChar.test(key);
}

/** One server subscription: a topic, or one key of a keyed topic. A topic has no whitespace, so `topic key` is unique. */
interface Target {
  readonly topic: string;
  readonly key: string | null;
  readonly handlers: Set<(m: PushedMessage) => void>;
}

const targetId = (topic: string, key: string | null | undefined): string => (key == null ? topic : `${topic} ${key}`);

type Pending = (error: HubRefusal | null) => void;

/**
 * Connects to the UI push hub with the SignalR JSON protocol over WebSocket. Rules from Tarol-Net's
 * `MessagePushClient`: queued and replayed subscriptions, isolated handlers, and a restart loop that a timeout or a
 * network error never ends (Tarol-Net #71).
 */
export function connectPush(options: PushOptions): PushClient {
  const delays = options.delays ?? [0, 1000, 2000, 5000, 10000];
  const random = options.random ?? Math.random;
  const targets = new Map<string, Target>();
  const reconnects = new Set<() => void>();
  const states = new Set<(s: PushState) => void>();
  const pending = new Map<string, Pending>();
  let socket: WebSocket | null = null;
  let state: PushState = 'connecting';
  let attempt = 0;
  let connectedOnce = false;
  let nextId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;

  // a function, so the check after an await is not narrowed away by the compiler
  const closed = (): boolean => state === 'closed';

  const setState = (s: PushState): void => {
    if (state === s) return;
    state = s;
    for (const l of states) l(s);
  };

  const send = (frame: object): void => {
    socket?.send(JSON.stringify(frame) + RS);
  };

  const invoke = (target: string, args: unknown[]): Promise<HubRefusal | null> =>
    new Promise((resolve) => {
      if (state !== 'connected' || !socket) {
        resolve(disconnected);
        return;
      }
      const id = String(++nextId);
      pending.set(id, resolve);
      send({ type: 1, invocationId: id, target, arguments: args });
    });

  const deliver = (msg: PushedMessage): void => {
    for (const h of targets.get(targetId(msg.topic, msg.key))?.handlers ?? []) {
      try {
        h(msg);
      } catch (error) {
        // one failing handler must not stop the others (MessagePushClient.cs:231-246)
        (options.onError ?? (globalThis as { reportError?: (e: unknown) => void }).reportError)?.(error);
      }
    }
  };

  const subscribeOnServer = (target: Target): void => {
    const call =
      target.key === null ? invoke('Subscribe', [target.topic]) : invoke('SubscribeKey', [target.topic, target.key]);
    void call.then((error) => {
      // Hub.Disconnected is retried by the replay after the next connect; a hub refusal drops the handlers
      if (error !== null && error !== disconnected) {
        const id = targetId(target.topic, target.key);
        if (targets.get(id) === target) targets.delete(id);
        if (target.key === null) options.onRefused?.(target.topic, error);
        else options.onRefused?.(target.topic, error, target.key);
      }
    });
  };

  const schedule = (): void => {
    if (state === 'closed') return;
    setState(connectedOnce ? 'reconnecting' : 'connecting');
    const d = delays[Math.min(attempt, delays.length - 1)] ?? 0;
    attempt++;
    timer = setTimeout(() => void start(), d * (0.8 + 0.4 * random()));
  };

  const drop = (): void => {
    clearInterval(ping);
    clearTimeout(idle);
    for (const p of pending.values()) p(disconnected);
    pending.clear();
    const s = socket;
    socket = null;
    if (s) {
      s.onclose = s.onmessage = s.onerror = null;
      s.close();
    }
  };

  const alive = (): void => {
    clearTimeout(idle);
    // the server pings every 15 s; 30 s of silence means the connection is gone (SignalR's default client timeout)
    idle = setTimeout(() => {
      drop();
      schedule();
    }, 30_000);
  };

  async function start(): Promise<void> {
    if (state === 'closed') return;
    try {
      const token = (await options.tokens?.token()) ?? null;
      const doFetch = options.fetch ?? globalThis.fetch;
      // `location` is absent outside a browser; the DOM types claim it always exists
      const base = new URL(options.url, (globalThis as { location?: Location }).location?.href);
      // a negotiate that stalls would end the restart loop without an error: it gets the idle time too
      const limit = new AbortController();
      const stalled = setTimeout(() => {
        limit.abort();
      }, 30_000);
      let connectionToken: string;
      try {
        const n = await doFetch(`${base.href}/negotiate?negotiateVersion=1`, {
          method: 'POST',
          headers: token ? { authorization: `Bearer ${token}` } : {},
          signal: limit.signal,
        });
        if (!n.ok) throw new Error(`negotiate ${String(n.status)}`);
        ({ connectionToken } = (await n.json()) as { connectionToken: string });
      } finally {
        clearTimeout(stalled);
      }
      if (closed()) return;
      const ws = new URL(base.href);
      ws.protocol = ws.protocol === 'https:' ? 'wss:' : 'ws:';
      ws.searchParams.set('id', connectionToken);
      if (token) ws.searchParams.set('access_token', token);
      const Ws = options.WebSocket ?? globalThis.WebSocket;
      const s = new Ws(ws.href);
      socket = s;
      alive(); // the handshake's answer is the first frame: a socket that never opens or never answers is dropped too
      let shaken = false;
      s.onopen = () => {
        s.send(JSON.stringify({ protocol: 'json', version: 1 }) + RS);
      };
      s.onmessage = (e: MessageEvent) => {
        alive();
        for (const frame of String(e.data).split(RS)) {
          if (!frame) continue;
          const m = JSON.parse(frame) as {
            type?: number;
            error?: string;
            target?: string;
            arguments?: unknown[];
            invocationId?: string;
          };
          if (!shaken) {
            shaken = true;
            if (m.error) {
              drop();
              schedule();
              return;
            }
            attempt = 0;
            setState('connected');
            ping = setInterval(() => {
              send({ type: 6 });
            }, 15_000);
            for (const target of targets.values()) subscribeOnServer(target);
            if (connectedOnce) for (const l of reconnects) l();
            connectedOnce = true;
          } else if (m.type === 1 && m.target === 'message') {
            const msg = m.arguments?.[0] as PushedMessage | undefined;
            if (msg) deliver(msg);
          } else if (m.type === 3 && m.invocationId) {
            pending.get(m.invocationId)?.(m.error === undefined ? null : hubRefusal(m.error));
            pending.delete(m.invocationId);
          } else if (m.type === 7) {
            drop();
            schedule();
          }
        }
      };
      s.onclose = s.onerror = () => {
        drop();
        schedule();
      };
    } catch {
      // any failure, a timeout included, schedules the next attempt: only close() ends the loop (#71)
      drop();
      schedule();
    }
  }

  timer = setTimeout(() => void start(), 0);

  return {
    get state() {
      return state;
    },
    subscribe<T>(
      topic: string,
      keyOrHandler: string | ((m: PushedMessage<T>) => void),
      keyedHandler?: (m: PushedMessage<T>) => void,
    ) {
      if (!isTopic(topic)) throw new TypeError(`not a topic: ${topic} (<system>.<name>, at most 200 characters)`);
      const key = typeof keyOrHandler === 'string' ? keyOrHandler : null;
      const handler = typeof keyOrHandler === 'string' ? keyedHandler : keyOrHandler;
      if (typeof handler !== 'function') throw new TypeError('subscribe needs a handler');
      if (key !== null && !isKey(key))
        throw new TypeError(`not a key: ${key} (1 to 200 characters, no control characters)`);
      const id = targetId(topic, key);
      let target = targets.get(id);
      const first = !target;
      if (!target) targets.set(id, (target = { topic, key, handlers: new Set() }));
      const h = handler as (m: PushedMessage) => void;
      target.handlers.add(h);
      if (first && state === 'connected') subscribeOnServer(target);
      const mine = target;
      return () => {
        if (!mine.handlers.delete(h) || mine.handlers.size > 0 || targets.get(id) !== mine) return;
        targets.delete(id);
        void (key === null ? invoke('Unsubscribe', [topic]) : invoke('UnsubscribeKey', [topic, key]));
      };
    },
    publish(topic, data) {
      if (!isTopic(topic)) throw new TypeError(`not a topic: ${topic}`);
      return invoke('Publish', [topic, data]);
    },
    onReconnect(listener) {
      reconnects.add(listener);
      return () => reconnects.delete(listener);
    },
    onState(listener) {
      states.add(listener);
      return () => states.delete(listener);
    },
    close() {
      setState('closed');
      clearTimeout(timer);
      drop();
    },
  };
}
