import { createClient, type Page, type ReadOptions, type Result } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { all } from '../src/index.js';
import { fakeClient } from './fakes.js';

let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

/** Runs rune code inside an effect root, as a component's initialisation would. */
function root<T>(f: () => T): T {
  let out!: T;
  cleanup = $effect.root(() => {
    out = f();
  });
  flushSync();
  return out;
}

/** Answers keyset pages over the numbers below `count()`; `seen` marks the answers as 304s of the cache. */
function pages(count: () => number, seen: () => boolean = () => false) {
  return (_path: string, o?: ReadOptions): Result<Page<number>> => {
    const start = Number(o?.query?.['after'] ?? 0);
    const limit = Number(o?.query?.['limit']);
    const end = Math.min(start + limit, count());
    const items = Array.from({ length: end - start }, (_, i) => start + i);
    const page: Page<number> = {
      items,
      next: end < count() ? String(end) : null,
      ...(o?.query?.['count'] === true ? { total: count() } : {}),
    };
    return { ok: true, value: page, status: 200, replayed: false, stale: false, notModified: seen() };
  };
}

describe('all (SVC-2)', () => {
  it('reads every page and is complete', async () => {
    const f = fakeClient(pages(() => 450));
    const hosts = root(() =>
      all<number>(() => ({ path: '/hosts', query: { count: true } }), { tarol: { client: f.client } }),
    );
    expect(hosts.loading).toBe(true);
    expect(hosts.complete).toBe(false); // nothing read yet is not "all of it"
    expect(hosts.truncated).toBe(false);
    await expect.poll(() => hosts.ready).toBe(true);
    expect(hosts.items).toHaveLength(450);
    expect(hosts.items.at(-1)).toBe(449);
    expect(hosts.total).toBe(450);
    expect(hosts.complete).toBe(true);
    expect(hosts.truncated).toBe(false);
    expect(hosts.loading).toBe(false);
    expect(f.reads.map((r) => r.options?.query?.['after'])).toEqual([undefined, '200', '400']);
  });

  it('is truncated, not complete, when the list is longer than max', async () => {
    const f = fakeClient(pages(() => 450));
    const hosts = root(() => all<number>(() => ({ path: '/hosts' }), { max: 400, tarol: { client: f.client } }));
    await expect.poll(() => hosts.ready).toBe(true);
    expect(hosts.items).toHaveLength(400);
    expect(hosts.complete).toBe(false);
    expect(hosts.truncated).toBe(true);
  });

  it('reads from the first page again when the request reads changed $state', async () => {
    const f = fakeClient(pages(() => 250));
    const state = $state({ site: 'a' });
    const hosts = root(() =>
      all<number>(() => ({ path: '/hosts', query: { site: state.site } }), { tarol: { client: f.client } }),
    );
    await expect.poll(() => hosts.ready).toBe(true);
    state.site = 'b';
    flushSync();
    await expect.poll(() => f.reads).toHaveLength(4);
    expect(f.reads.map((r) => [r.options?.query?.['site'], r.options?.query?.['after']])).toEqual([
      ['a', undefined],
      ['a', '200'],
      ['b', undefined],
      ['b', '200'],
    ]);
  });

  it('follows the list after an own change: new rows arrive, a list that outgrew max turns truncated', async () => {
    let count = 250;
    const f = fakeClient(pages(() => count));
    const hosts = root(() => all<number>(() => ({ path: '/hosts' }), { max: 300, tarol: { client: f.client } }));
    await expect.poll(() => hosts.items).toHaveLength(250);
    expect(hosts.complete).toBe(true);
    count = 301;
    await f.client.change({ method: 'POST', path: '/hosts' });
    await expect.poll(() => hosts.truncated).toBe(true);
    expect(hosts.items).toHaveLength(300);
    expect(hosts.ready).toBe(true);
  });

  it('keeps the rows and names the violation when a page of a later read fails', async () => {
    let fail = false;
    const answer = pages(() => 450);
    const f = fakeClient((path, o) =>
      fail && o?.query?.['after'] === '200'
        ? { ok: false, status: 503, violation: { kind: 'error', code: 'Unavailable' }, requestId: 'req-7' }
        : answer(path, o),
    );
    const hosts = root(() => all<number>(() => ({ path: '/hosts' }), { tarol: { client: f.client } }));
    await expect.poll(() => hosts.ready).toBe(true);
    fail = true;
    await hosts.refresh();
    expect(hosts.violation).toEqual({ kind: 'error', code: 'Unavailable' });
    expect(hosts.requestId).toBe('req-7');
    expect(hosts.items).toHaveLength(450); // the last whole read, not the 200 rows of the failed one
    expect(hosts.complete).toBe(true);
    fail = false;
    await hosts.refresh();
    expect(hosts.violation).toBeUndefined();
  });

  it('has no rows and is neither complete nor truncated when the first read fails', async () => {
    const f = fakeClient(() => ({ ok: false, status: 403, violation: { kind: 'error', code: 'Forbidden' } }));
    const hosts = root(() => all<number>(() => ({ path: '/hosts' }), { tarol: { client: f.client } }));
    await expect.poll(() => hosts.violation).toEqual({ kind: 'error', code: 'Forbidden' });
    expect(hosts.items).toEqual([]);
    expect(hosts.ready).toBe(false);
    expect(hosts.complete).toBe(false);
    expect(hosts.truncated).toBe(false);
  });

  it('keeps the same array when every page of a revalidation was a 304', async () => {
    let seen = false;
    const f = fakeClient(
      pages(
        () => 450,
        () => seen,
      ),
    );
    const hosts = root(() => all<number>(() => ({ path: '/hosts' }), { tarol: { client: f.client } }));
    await expect.poll(() => hosts.ready).toBe(true);
    const before = hosts.items;
    seen = true;
    await hosts.refresh();
    expect(f.reads).toHaveLength(6);
    expect(hosts.items).toBe(before);
    seen = false;
    await hosts.refresh();
    expect(hosts.items).not.toBe(before);
    expect(hosts.items).toEqual(before);
  });

  it('shows the rows of a changed request even when every page of it was a 304', async () => {
    // the pages of the other request can be in the client's cache from an earlier read: a 304 is then not "the same rows"
    let seen = false;
    const state = $state({ site: 'a' });
    const f = fakeClient((path, o) =>
      pages(
        () => (o?.query?.['site'] === 'a' ? 250 : 3),
        () => seen,
      )(path, o),
    );
    const hosts = root(() =>
      all<number>(() => ({ path: '/hosts', query: { site: state.site } }), { tarol: { client: f.client } }),
    );
    await expect.poll(() => hosts.items).toHaveLength(250);
    seen = true;
    state.site = 'b';
    flushSync();
    await expect.poll(() => hosts.items).toHaveLength(3);
  });

  it('shows what a read that was given up had begun to fetch', async () => {
    // the real client and its cache of ETags, over a server with two pages
    let name = 'old';
    const second: { waits?: Promise<void> } = {};
    const asked: string[] = [];
    const client = createClient({
      baseUrl: '',
      fetch: async (input, init) => {
        const first = !(input as string).includes('after=');
        const body = JSON.stringify({ items: [{ name: first ? name : 'last' }], next: first ? 'c1' : null });
        const etag = `W/"${first ? name : 'last'}"`;
        const known = new Headers(init?.headers).get('if-none-match') === etag;
        asked.push(`${first ? 'first' : 'second'} ${known ? '304' : '200'}`);
        if (!first) await second.waits;
        if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
        return new Response(known ? null : body, {
          status: known ? 304 : 200,
          headers: { etag, 'content-type': 'application/json' },
        });
      },
    });
    const hosts = root(() => all<{ name: string }>(() => ({ path: '/hosts' }), { tarol: { client } }));
    await expect.poll(() => hosts.items.map((h) => h.name)).toEqual(['old', 'last']);
    name = 'new';
    let go!: () => void;
    second.waits = new Promise((r) => (go = r));
    const given = hosts.refresh();
    await expect.poll(() => asked.at(-1)).toBe('second 304'); // it has the new first page and waits for the second
    const next = hosts.refresh();
    go();
    await Promise.all([given, next]);
    expect(asked.slice(2)).toEqual(['first 200', 'second 304', 'first 304', 'second 304']);
    expect(hosts.items.map((h) => h.name)).toEqual(['new', 'last']);
  });

  it('reads nothing while the request is null', () => {
    const f = fakeClient(pages(() => 3));
    const hosts = root(() => all<number>(() => null, { tarol: { client: f.client } }));
    expect(f.reads).toHaveLength(0);
    expect(hosts.ready).toBe(false);
  });
});
