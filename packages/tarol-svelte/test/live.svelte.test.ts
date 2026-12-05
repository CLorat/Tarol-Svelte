import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { live } from '../src/index.js';
import type { Topic } from '@clorat/tarol-client/push';
import { fakePush } from './fakes.js';

let cleanup: (() => void) | undefined;
afterEach(() => cleanup?.());

describe('live', () => {
  it('holds the latest message and counts them; a topic change moves the subscription', () => {
    const p = fakePush();
    const t = $state<{ topic: string | null }>({ topic: 'artflow.a' });
    let l!: ReturnType<typeof live<{ n: number }>>;
    cleanup = $effect.root(() => {
      l = live<{ n: number }>(() => t.topic, p.push);
    });
    flushSync();
    p.emit('artflow.a', { n: 1 });
    p.emit('artflow.a', { n: 2 });
    expect(l.message?.data).toEqual({ n: 2 });
    expect(l.count).toBe(2);
    t.topic = 'artflow.b';
    flushSync();
    p.emit('artflow.a', { n: 3 });
    expect(l.count).toBe(2);
    p.emit('artflow.b', { n: 4 });
    expect(l.message?.data).toEqual({ n: 4 });
    t.topic = null;
    flushSync();
    expect(p.handlers.get('artflow.b')?.size).toBe(0);
  });

  it('needs a push connection', () => {
    expect(() =>
      $effect.root(() => {
        live(() => 'artflow.a');
      }),
    ).toThrow(/setTarol|component/);
  });

  it('follows one key of a keyed topic; a key change moves the subscription, null waits', () => {
    const p = fakePush();
    const topic = { topic: 'atlas.session-changed', keyed: true } as Topic<{ revision: number }, string, true>;
    const session = $state<{ id: string | null }>({ id: null });
    const seen: number[] = [];
    let l!: ReturnType<typeof live<{ revision: number }>>;
    cleanup = $effect.root(() => {
      l = live(() => topic, { key: () => session.id, push: p.push, onMessage: (m) => seen.push(m.data.revision) });
    });
    flushSync();
    expect([...p.handlers.keys()]).toEqual([]);
    session.id = 's-1';
    flushSync();
    p.emit('atlas.session-changed', { revision: 1 }, null, { key: 's-1' });
    p.emit('atlas.session-changed', { revision: 2 }, null, { key: 's-1' });
    p.emit('atlas.session-changed', { revision: 9 }, null, { key: 's-2' });
    expect(seen).toEqual([1, 2]); // both, though they came in one tick
    expect(l.message?.data).toEqual({ revision: 2 });
    session.id = 's-2';
    flushSync();
    expect(p.handlers.get('atlas.session-changed s-1')?.size).toBe(0);
    p.emit('atlas.session-changed', { revision: 3 }, null, { key: 's-2' });
    expect(l.count).toBe(3);
  });

  it('refuses a keyed topic without a key', () => {
    const p = fakePush();
    const topic = { topic: 'atlas.session-changed', keyed: true } as Topic<unknown, string, true>;
    expect(() => {
      cleanup = $effect.root(() => {
        live(() => topic, p.push);
      });
      flushSync();
    }).toThrow(/keyed/);
  });
});
