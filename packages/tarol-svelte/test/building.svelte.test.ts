// A read of a list that the server is still building (503 Projection.Building) is asked again by itself.
import type { Result } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { all, changeHistory, list, query } from '../src/index.js';
import { fakeClient, fakePush, okResult } from './fakes.js';

let cleanup: (() => void) | undefined;
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
});
function root<T>(f: () => T): T {
  let out!: T;
  cleanup = $effect.root(() => {
    out = f();
  });
  flushSync();
  return out;
}
/** Lets `ms` pass and the answers that are due arrive. */
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const refused = (code: string): Result<unknown> => ({ ok: false, status: 503, violation: { kind: 'error', code } });
const building = refused('Projection.Building');

/** A client whose reads answer `answers` one after another, the last one from then on. */
function answering(...answers: Result<unknown>[]) {
  let n = 0;
  return fakeClient(() => answers[Math.min(n++, answers.length - 1)]!);
}

describe('while the server builds a list', () => {
  const page = okResult({ items: [1, 2], next: null });
  const reads = {
    list: (f: ReturnType<typeof fakeClient>) => list(() => ({ path: '/x' }), { tarol: { client: f.client } }),
    all: (f: ReturnType<typeof fakeClient>) => all(() => ({ path: '/x' }), { tarol: { client: f.client } }),
    changeHistory: (f: ReturnType<typeof fakeClient>) =>
      changeHistory(
        (q) => ({ path: '/history', query: q }),
        () => ['a'],
        { tarol: { client: f.client } },
      ),
  };

  it.each(['list', 'all', 'changeHistory'] as const)(
    '%s asks again every 5 seconds until it is there',
    async (read) => {
      const f = answering(building, building, read === 'changeHistory' ? okResult({ items: [], next: null }) : page);
      const l = root(() => reads[read](f));
      await pass(0);
      expect(l.violation).toMatchObject({ code: 'Projection.Building' });
      expect([l.ready, l.loading]).toEqual([false, false]);
      await pass(4999);
      expect(f.reads).toHaveLength(1);
      await pass(1);
      expect(f.reads).toHaveLength(2);
      await pass(5000);
      expect(f.reads).toHaveLength(3);
      expect([l.ready, l.violation]).toEqual([true, undefined]);
      await pass(60_000);
      expect(f.reads).toHaveLength(3); // nothing to wait for any more
    },
  );

  it('a read in between takes the place of the next one', async () => {
    const f = answering(building);
    const q = root(() => query(() => ({ path: '/x' }), { tarol: { client: f.client } }));
    await pass(3000);
    await q.refresh();
    expect(f.reads).toHaveLength(2);
    await pass(4999);
    expect(f.reads).toHaveLength(2);
    await pass(1);
    expect(f.reads).toHaveLength(3);
  });

  it('still waits for the position of the pushed message it was asked for', async () => {
    const f = fakeClient(() => (f.reads.length === 2 ? building : okResult(1)));
    const p = fakePush();
    root(() => query(() => ({ path: '/x' }), { live: 'x.changed', tarol: { client: f.client, push: p.push } }));
    await pass(0);
    p.emit('x.changed', {}, null, { position: '7' });
    await pass(5000);
    expect(f.reads.map((r) => r.options?.readAfter)).toEqual([undefined, '7', '7']);
  });

  it('another request starts anew, and none stops it', async () => {
    const f = fakeClient((path) => (path === '/x/1' ? building : okResult(path)));
    const state = $state<{ id: number | null }>({ id: 1 });
    root(() =>
      query(() => (state.id === null ? null : { path: `/x/${String(state.id)}` }), { tarol: { client: f.client } }),
    );
    await pass(0);
    state.id = 2;
    flushSync();
    await pass(10_000);
    expect(f.reads.map((r) => r.path)).toEqual(['/x/1', '/x/2']);
    state.id = 1;
    flushSync();
    await pass(0);
    state.id = null;
    flushSync();
    await pass(10_000);
    expect(f.reads.map((r) => r.path)).toEqual(['/x/1', '/x/2', '/x/1']);
  });

  it('asks nothing after the page is gone, also when somebody still holds its `refresh`', async () => {
    const f = answering(building);
    const q = root(() => query(() => ({ path: '/x' }), { tarol: { client: f.client } }));
    await pass(0);
    cleanup?.();
    cleanup = undefined;
    await pass(10_000);
    expect(f.reads).toHaveLength(1);
    void q.refresh();
    await pass(10_000);
    expect(f.reads).toHaveLength(1);
  });

  it('does not ask again after another refusal', async () => {
    const f = answering(refused('Unavailable'));
    const q = root(() => query(() => ({ path: '/x' }), { tarol: { client: f.client } }));
    await pass(60_000);
    expect(q.violation).toMatchObject({ code: 'Unavailable' });
    expect(f.reads).toHaveLength(1);
  });
});
