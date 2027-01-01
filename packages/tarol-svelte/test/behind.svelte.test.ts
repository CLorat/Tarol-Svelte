// A history asked for right after a change: the change log is filled a moment after the change (Tarol-Stale), and the history
// asks again by itself, a few times.
import type { Result } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeHistory, list, type HistoryRow } from '../src/index.js';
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

const row = (n: number): HistoryRow => ({
  id: `r${String(n)}`,
  at: `2026-12-01T10:${String(n).padStart(2, '0')}:00Z`,
  kind: 'Changed',
  actor: { kind: 'User', id: 'ada' },
  streamType: 'item',
  target: 'a',
  stream: 'a',
  event: 'item.renamed',
  field: 'name',
  before: n - 1,
  after: n,
});

/** A change log with the rows 1…`count`, newest first, that is behind while `behind` is set. */
function log(count: number) {
  const state = { count, behind: true };
  const f = fakeClient((_, o): Result<unknown> => {
    const { after, limit } = o?.query as { after?: string; limit: number };
    const from = after === undefined ? state.count : Number(after);
    const to = Math.max(0, from - limit);
    const items = Array.from({ length: from - to }, (_, i) => row(from - i));
    return okResult({ items, next: to > 0 ? String(to) : null }, { stale: state.behind });
  });
  const open = () =>
    root(() =>
      changeHistory(
        (query) => ({ path: '/history', query }),
        () => ['a'],
        { tarol: { client: f.client }, limit: 2 },
      ),
    );
  return { state, reads: f.reads, client: f.client, open };
}
const shown = (h: { readonly items: readonly { readonly fields: readonly { readonly after: unknown }[] }[] }) =>
  h.items.map((c) => c.fields[0]?.after);

describe('a change log that is a moment behind', () => {
  it('is asked again, and the newest change appears without anybody doing anything', async () => {
    const { state, reads, open } = log(1);
    const h = open();
    await pass(0);
    expect([shown(h), h.stale, h.loading]).toEqual([[1], true, false]);
    await pass(999);
    expect(reads).toHaveLength(1);
    Object.assign(state, { count: 2, behind: false });
    await pass(1);
    expect([shown(h), h.stale]).toEqual([[2, 1], false]);
    await pass(600_000);
    expect(reads).toHaveLength(2); // nothing to wait for any more
  });

  it('is asked five times more and then no longer', async () => {
    const { reads, open } = log(1);
    const h = open();
    const after: number[] = [];
    for (let s = 0; s < 120; s++) {
      await pass(s === 0 ? 0 : 1000);
      if (reads.length > after.length) after.push(s);
    }
    expect(after).toEqual([0, 1, 3, 7, 15, 31]);
    await pass(600_000);
    expect(reads).toHaveLength(6);
    expect(h.stale).toBe(true); // and says so
  });

  it('is asked anew after the next change', async () => {
    const { reads, client, open } = log(1);
    open();
    await pass(600_000);
    expect(reads).toHaveLength(6);
    await client.change({ method: 'POST', path: '/x' });
    await pass(0);
    expect(reads).toHaveLength(7);
    await pass(1000);
    expect(reads).toHaveLength(8);
  });

  it('is asked nothing more once the page is closed', async () => {
    const { reads, open } = log(1);
    open();
    await pass(1000);
    expect(reads).toHaveLength(2);
    cleanup?.();
    cleanup = undefined;
    await pass(600_000);
    expect(reads).toHaveLength(2);
  });

  it('keeps the older changes that somebody loaded meanwhile, and goes on behind them', async () => {
    const { state, open } = log(7);
    const h = open();
    await pass(0);
    await h.more();
    expect(shown(h)).toEqual([7, 6, 5]); // of two pages with more behind them the last row waits
    Object.assign(state, { count: 8, behind: false });
    await pass(1000);
    expect(shown(h)).toEqual([8, 7, 6, 5]);
    expect(h.hasMore).toBe(true);
    await h.more();
    await h.more();
    expect(shown(h)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    expect(h.hasMore).toBe(false);
  });

  it('begins anew when more than a page is new', async () => {
    const { state, open } = log(3);
    const h = open();
    await pass(0);
    await h.more();
    expect(shown(h)).toEqual([3, 2, 1]);
    Object.assign(state, { count: 9, behind: false });
    await pass(1000);
    expect(shown(h)).toEqual([9]); // nothing may be missing in between
    expect(h.hasMore).toBe(true);
  });

  /** A history whose next page takes a second and a half: it is on its way while the history asks again. */
  const slowly = async (count: number) => {
    const state = { count, behind: true };
    const f = fakeClient((_, o): Result<unknown> | Promise<Result<unknown>> => {
      const { after, limit } = o?.query as { after?: string; limit: number };
      const from = after === undefined ? state.count : Number(after);
      const to = Math.max(0, from - limit);
      const items = Array.from({ length: from - to }, (_, i) => row(from - i));
      const r = okResult({ items, next: to > 0 ? String(to) : null }, { stale: state.behind });
      return after === undefined ? r : new Promise((answer) => setTimeout(answer, 1500, r));
    });
    const h = root(() =>
      changeHistory(
        (query) => ({ path: '/history', query }),
        () => ['a'],
        { tarol: { client: f.client }, limit: 2 },
      ),
    );
    await pass(0);
    const more = h.more();
    return { state, h, more };
  };

  it('keeps the new change and the older ones when those were on their way as it asked again', async () => {
    const { state, h, more } = await slowly(7);
    Object.assign(state, { count: 8, behind: false });
    await pass(1000);
    expect([shown(h), h.loading]).toEqual([[8, 7], true]); // the older ones still load
    await pass(500);
    await more;
    expect([shown(h), h.loading]).toEqual([[8, 7, 6, 5], false]);
  });

  it('leaves out older changes that were on their way when more than a page is new', async () => {
    const { state, h, more } = await slowly(7);
    Object.assign(state, { count: 12, behind: false });
    await pass(1000);
    await pass(500);
    await more;
    expect(shown(h)).toEqual([12]); // 10, 9 and 8 would be missing between them
    expect(h.hasMore).toBe(true);
  });

  it('is behind as long as one of several requests is', async () => {
    const behind = new Set(['a']);
    const f = fakeClient((_, o) => {
      const [target = ''] = o?.query?.['target'] as string[];
      return okResult({ items: [], next: null }, { stale: behind.has(target) });
    });
    const h = root(() =>
      changeHistory(
        (query) => ({ path: '/history', query }),
        () => ['a', 'b'],
        { tarol: { client: f.client }, maxTargets: 1 },
      ),
    );
    await pass(0);
    expect(h.stale).toBe(true);
    await pass(1000);
    expect(f.reads).toHaveLength(4);
    behind.clear();
    await pass(2000);
    expect([f.reads.length, h.stale]).toEqual([6, false]);
  });

  it('asks again without saying that it loads: what is shown stays', async () => {
    const f = fakeClient(async () => {
      await new Promise((answer) => setTimeout(answer, 500));
      return okResult({ items: [], next: null }, { stale: true });
    });
    const h = root(() =>
      changeHistory(
        (query) => ({ path: '/history', query }),
        () => ['a'],
        { tarol: { client: f.client } },
      ),
    );
    expect(h.loading).toBe(true);
    await pass(500);
    expect(h.loading).toBe(false);
    await pass(1200);
    expect([f.reads.length, h.loading]).toEqual([2, false]);
    void h.refresh();
    expect(h.loading).toBe(true); // somebody asked for it
  });

  it.each([
    ['answered too early', 0],
    ['was still running', 700],
  ])('waits for a pushed change also when the page gets the focus while its read %s', async (_, takes) => {
    const state = { at: 4, count: 1 };
    const f = fakeClient(async (_, o) => {
      if (o?.readAfter) await new Promise((answer) => setTimeout(answer, takes));
      const items = Array.from({ length: state.count }, (_, i) => row(state.count - i));
      return okResult({ items, next: null }, { stale: Number(o?.readAfter ?? 0) > state.at });
    });
    const p = fakePush();
    const h = root(() =>
      changeHistory(
        (query) => ({ path: '/history', query }),
        () => ['a'],
        { tarol: { client: f.client, push: p.push }, live: 't.x' },
      ),
    );
    await pass(0);
    p.emit('t.x', {}, 'a', { position: '5' });
    await pass(500);
    window.dispatchEvent(new Event('focus'));
    await pass(takes);
    expect([shown(h), h.stale]).toEqual([[1], true]);
    Object.assign(state, { at: 5, count: 2 });
    await pass(1100 + takes);
    expect([shown(h), h.stale]).toEqual([[2, 1], false]);
    expect(f.reads.map((r) => r.options?.readAfter)).toEqual([undefined, '5', '5', '5']);
    void h.refresh();
    await pass(0);
    expect(f.reads.at(-1)?.options?.readAfter).toBeUndefined(); // reached: nothing to wait for any more
  });

  it('is for the history only: a list says that it is behind, and waits for the next reason to read', async () => {
    const f = fakeClient(() => okResult({ items: [1], next: null }, { stale: true }));
    const l = root(() => list(() => ({ path: '/x' }), { tarol: { client: f.client } }));
    await pass(600_000);
    expect(l.stale).toBe(true);
    expect(f.reads).toHaveLength(1);
  });

  it('is for the history only: a list waits once for a pushed message, and no later read does', async () => {
    const f = fakeClient((_, o) => okResult({ items: [1], next: null }, { stale: o?.readAfter !== undefined }));
    const p = fakePush();
    const l = root(() => list(() => ({ path: '/x' }), { tarol: { client: f.client, push: p.push }, live: 't.x' }));
    await pass(0);
    p.emit('t.x', {}, null, { position: '5' });
    await pass(0);
    expect(l.stale).toBe(true);
    await l.refresh();
    expect(f.reads.map((r) => r.options?.readAfter)).toEqual([undefined, '5', undefined]);
  });
});
