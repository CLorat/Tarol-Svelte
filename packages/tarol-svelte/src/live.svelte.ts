import type { PushClient, PushedMessage, Topic } from '@clorat/tarol-client/push';
import { getTarol } from './context.js';

/** The reactive state of a push subscription. */
export interface Live<T> {
  /** The latest message on the topic, or `undefined` before the first one. */
  readonly message: PushedMessage<T> | undefined;
  /** How many messages arrived since the component was created. */
  readonly count: number;
}

/** Settings of {@link live}. */
export interface LiveOptions<T = unknown> {
  /**
   * The key of a keyed topic (Tarol-Net `AddUiEvents`, `Keyed<T>`), e.g. an edit session's id. May read `$state`; a change
   * moves the subscription to the new key; `null` or `undefined` subscribes nothing (yet). Required for a topic that the
   * generated `topics` mark `keyed: true`.
   */
  readonly key?: () => string | null | undefined;
  /** Runs for every message, before `message` and `count` change: none is lost when several arrive in one tick. */
  readonly onMessage?: (message: PushedMessage<T>) => void;
  /** The push connection; default the one of {@link setTarol}. */
  readonly push?: PushClient;
}

/**
 * Subscribes to a push topic for the component's lifetime: one rune. `topic` may read `$state`; a change moves the
 * subscription, and so does a change of `options.key` for a keyed topic. A generated `topics.<name>` types the message
 * (`PushedMessage<BidPlacedV1>`). Needs a push connection in {@link setTarol} (or `push`). The subscription ends when the
 * component is destroyed.
 *
 * @example
 * ```ts
 * const changes = live(() => topics.sessionChanged, { key: () => session.id, onMessage: (m) => refetch(m.data.changed) });
 * ```
 */
export function live<T = unknown>(
  topic: () => string | Topic<T> | null,
  options?: PushClient | LiveOptions<T>,
): Live<T> {
  const settings: LiveOptions<T> = options && 'subscribe' in options ? { push: options } : (options ?? {});
  const p = settings.push ?? getTarol().push;
  if (!p) throw new Error('tarol-svelte: live() needs a push connection: setTarol(client, connectPush(...))');
  let message = $state.raw<PushedMessage<T> | undefined>();
  let count = $state(0);
  const on = (m: PushedMessage<T>): void => {
    settings.onMessage?.(m);
    message = m;
    count++;
  };
  $effect(() => {
    const given = topic();
    if (given === null) return;
    const t = typeof given === 'string' ? given : given.topic;
    if (typeof given !== 'string' && given.keyed === true && !settings.key)
      throw new TypeError(`tarol-svelte: ${t} is keyed: live(topic, { key: () => id })`);
    if (!settings.key) return p.subscribe<T>(t, on);
    const key = settings.key();
    if (key == null) return;
    return p.subscribe<T>(t, key, on);
  });
  return {
    get message() {
      return message;
    },
    get count() {
      return count;
    },
  };
}
