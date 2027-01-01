// `loading` is true from the moment the question changed, not from the effect that sends it: what a page shows in between is
// the answer to the question before.
import type { Page, Result } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { all, changeHistory, list, query, type ChangeHistory, type List, type ReadRequest } from '../src/index.js';
import { fakeClient, okResult } from './fakes.js';

let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});
function root<T>(f: () => T): T {
  let out!: T;
  cleanup = $effect.root(() => {
    out = f();
  });
  return out;
}

/** Pages of two over four rows, named after the question. */
const answer = (path: string, query: Readonly<Record<string, unknown>> = {}): Result<Page<string>> => {
  const from = Number(query['after'] ?? 0);
  const items = [from, from + 1].map((n) => `${path}?${typeof query['q'] === 'string' ? query['q'] : ''}#${String(n)}`);
  return okResult({ items, next: from === 0 ? '2' : null });
};
const client = () => fakeClient((path, o) => answer(path, o?.query));

const runes = {
  query: (ask: () => ReadRequest | null, f: ReturnType<typeof client>) => query(ask, { tarol: { client: f.client } }),
  list: (ask: () => ReadRequest | null, f: ReturnType<typeof client>) => list(ask, { tarol: { client: f.client } }),
  all: (ask: () => ReadRequest | null, f: ReturnType<typeof client>) => all(ask, { tarol: { client: f.client } }),
  changeHistory: (ask: () => ReadRequest | null, f: ReturnType<typeof client>) =>
    changeHistory(
      (q) => ({ path: '/history', query: { ...q, target: q.target.join() } }),
      () => {
        const r = ask();
        return r === null ? null : [r.path];
      },
      { tarol: { client: f.client } },
    ),
};

describe('loading', () => {
  it.each(['query', 'list', 'all', 'changeHistory'] as const)(
    'of %s is true as soon as the question changes, and false for none',
    async (rune) => {
      const f = client();
      const ask = $state<{ path: string | null }>({ path: '/a' });
      const read = root(() => runes[rune](() => (ask.path === null ? null : { path: ask.path }), f));
      expect(read.loading).toBe(true); // before its first effect: nobody can say yet that there is nothing
      expect(f.reads).toHaveLength(0);
      await expect.poll(() => read.loading).toBe(false);
      const before = f.reads.length;
      ask.path = '/b';
      expect(read.loading).toBe(true); // no effect ran yet
      expect(f.reads).toHaveLength(before);
      await expect.poll(() => read.loading).toBe(false);
      expect(f.reads.length).toBeGreaterThan(before);
      ask.path = null;
      expect(read.loading).toBe(false);
      flushSync();
      expect(read.loading).toBe(false);
    },
  );

  it.each(['list', 'changeHistory'] as const)(
    'of %s stays true when the next page of the question before answers first',
    async (rune) => {
      const waiting: (() => void)[] = [];
      const f = fakeClient((path, o) => {
        const r = rune === 'list' ? answer(path, o?.query) : okResult({ items: [], next: '2' });
        return new Promise((resolve) => {
          waiting.push(() => {
            resolve(r);
          });
        });
      });
      const ask = $state({ path: '/a' });
      const rows = root<List<unknown> | ChangeHistory>(() => runes[rune](() => ({ path: ask.path }), f));
      flushSync();
      waiting.shift()?.();
      await expect.poll(() => rows.loading).toBe(false);
      const more = rows.more();
      expect(rows.loading).toBe(true);
      ask.path = '/b';
      flushSync();
      expect(waiting).toHaveLength(2);
      waiting.shift()?.();
      await more;
      expect(rows.loading).toBe(true);
      waiting.shift()?.();
      await expect.poll(() => rows.loading).toBe(false);
    },
  );

  it('of a list doesn’t wait for a next page of the question before', async () => {
    const f = fakeClient((path, o) => (o?.query?.['after'] ? new Promise(() => undefined) : answer(path, o?.query)));
    const ask = $state({ path: '/a' });
    const rows = root(() => list<string>(() => ({ path: ask.path }), { tarol: { client: f.client } }));
    await expect.poll(() => rows.ready).toBe(true);
    void rows.more();
    ask.path = '/b';
    await expect.poll(() => rows.items[0]).toBe('/b?#0');
    expect(rows.loading).toBe(false);
    void rows.more(); // and its own next page can be read
    expect(f.reads.at(-1)).toMatchObject({ path: '/b', options: { query: { after: '2' } } });
  });

  it('of a closed page stays as it was', async () => {
    const f = client();
    const rows = root(() => list(() => ({ path: '/a' }), { tarol: { client: f.client } }));
    await expect.poll(() => rows.ready).toBe(true);
    cleanup?.();
    cleanup = undefined;
    expect(rows.loading).toBe(false);
  });

  it('follows a request that the page keeps and changes in place, which starts at the first page', async () => {
    const f = client();
    const request = $state({ path: '/a', query: { q: 'x' } });
    const rows = root(() => list<string>(() => request, { tarol: { client: f.client } }));
    await expect.poll(() => rows.ready).toBe(true);
    await rows.more();
    expect(rows.items).toHaveLength(4);
    request.query.q = 'y';
    expect(rows.loading).toBe(true);
    await expect.poll(() => rows.loading).toBe(false);
    expect(rows.items).toEqual(['/a?y#0', '/a?y#1']);
    expect(f.reads.map((r) => [r.options?.query?.['q'], r.options?.query?.['after']])).toEqual([
      ['x', undefined],
      ['x', '2'],
      ['y', undefined],
    ]);
  });
});
