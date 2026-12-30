import type { Page } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { list, query } from '../src/index.js';
import { fakeClient, fakePush, okResult } from './fakes.js';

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

describe('query', () => {
  it('reads on creation and exposes value, version and loading', async () => {
    const f = fakeClient(() => okResult({ id: 'a' }, { version: 3 }));
    const q = root(() => query<{ id: string }>(() => ({ path: '/auctions/a' }), { tarol: { client: f.client } }));
    expect(q.loading).toBe(true);
    await expect.poll(() => q.value).toEqual({ id: 'a' });
    expect(q.version).toBe(3);
    expect(q.loading).toBe(false);
    expect(f.reads.map((r) => r.path)).toEqual(['/auctions/a']);
  });

  it('reads again when the request reads changed $state, and aborts the previous read', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const f = fakeClient(async (path) => {
      if (path === '/x/1') await gate;
      return okResult(path);
    });
    const state = $state({ id: 1 });
    const q = root(() => query<string>(() => ({ path: `/x/${String(state.id)}` }), { tarol: { client: f.client } }));
    state.id = 2;
    flushSync();
    await expect.poll(() => q.value).toBe('/x/2');
    release();
    await Promise.resolve();
    expect(q.value).toBe('/x/2'); // the slow first answer does not overwrite the newer one
    expect(f.reads[0]?.options?.signal?.aborted).toBe(true);
  });

  it('is ready once the first value arrived and stays ready while it revalidates (TS-13)', async () => {
    let release: (() => void) | undefined;
    let fail = true;
    const f = fakeClient(async () => {
      if (release === undefined) await new Promise<void>((r) => (release = r));
      return fail ? { ok: false, status: 503, violation: { kind: 'error', code: 'Unavailable' } } : okResult(1);
    });
    const q = root(() => query<number>(() => ({ path: '/x' }), { tarol: { client: f.client } }));
    expect(q.ready).toBe(false);
    await expect.poll(() => release).toBeDefined();
    release?.();
    await expect.poll(() => q.loading).toBe(false);
    expect(q.ready).toBe(false); // a failed first read is no value
    fail = false;
    await q.refresh();
    expect(q.ready).toBe(true);
    const again = q.refresh();
    expect(q.loading).toBe(true);
    expect(q.ready).toBe(true); // a form created "once loaded" must not hang on loading
    fail = true;
    await again;
    await q.refresh();
    expect(q.ready).toBe(true);
  });

  it('reads nothing while the request is null', () => {
    const f = fakeClient(() => okResult(1));
    root(() => query(() => null, { tarol: { client: f.client } }));
    expect(f.reads).toHaveLength(0);
  });

  it('keeps the value and exposes the violation when a revalidation fails', async () => {
    let fail = false;
    const f = fakeClient(() =>
      fail ? { ok: false, status: 403, violation: { kind: 'error', code: 'Auth.Forbidden' } } : okResult(7),
    );
    const q = root(() => query<number>(() => ({ path: '/v' }), { tarol: { client: f.client } }));
    await expect.poll(() => q.value).toBe(7);
    fail = true;
    await q.refresh();
    expect(q.value).toBe(7);
    expect(q.violation).toEqual({ kind: 'error', code: 'Auth.Forbidden' });
  });

  it('revalidates on window focus and after an own change, and stops after destroy', async () => {
    const f = fakeClient(() => okResult(1));
    root(() => query(() => ({ path: '/v' }), { tarol: { client: f.client } }));
    await expect.poll(() => f.reads.length).toBe(1);
    window.dispatchEvent(new FocusEvent('focus'));
    await expect.poll(() => f.reads.length).toBe(2);
    await f.client.change({ method: 'POST', path: '/x' });
    await expect.poll(() => f.reads.length).toBe(3);
    cleanup?.();
    cleanup = undefined;
    window.dispatchEvent(new FocusEvent('focus'));
    await f.client.change({ method: 'POST', path: '/x' });
    expect(f.reads.length).toBe(3);
  });

  it('can opt out of focus and change revalidation', async () => {
    const f = fakeClient(() => okResult(1));
    root(() =>
      query(() => ({ path: '/v' }), {
        tarol: { client: f.client },
        revalidateOnFocus: false,
        revalidateOnChange: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    window.dispatchEvent(new FocusEvent('focus'));
    await f.client.change({ method: 'POST', path: '/x' });
    expect(f.reads.length).toBe(1);
  });

  it('revalidates on every message of a live topic and after a push reconnect', async () => {
    const f = fakeClient(() => okResult(1));
    const p = fakePush();
    root(() =>
      query(() => ({ path: '/v' }), { tarol: { client: f.client, push: p.push }, live: 'artflow.bid-placed' }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    p.emit('artflow.bid-placed', {});
    await expect.poll(() => f.reads.length).toBe(2);
    p.reconnect();
    await expect.poll(() => f.reads.length).toBe(3);
  });

  const a = '01a1ffbf-64d1-7386-9add-dd64e748f7fc';
  const b = '01a1ffbf-0000-7000-8000-000000000000';
  const settle = () => new Promise((r) => setTimeout(r, 10));

  it('a request with a subject revalidates only for messages of that stream (SV-24)', async () => {
    const f = fakeClient(() => okResult(1));
    const p = fakePush();
    root(() =>
      query(() => ({ path: `/auctions/${a}`, subject: a }), {
        tarol: { client: f.client, push: p.push },
        live: 'artflow.bid-placed',
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    for (let i = 0; i < 10; i++) p.emit('artflow.bid-placed', {}, b);
    p.emit('artflow.bid-placed', {}, null); // a client's publish has no subject
    await settle();
    expect(f.reads.length).toBe(1);
    p.emit('artflow.bid-placed', {}, a);
    await expect.poll(() => f.reads.length).toBe(2);
    p.reconnect(); // no replay: every live query reads again
    await expect.poll(() => f.reads.length).toBe(3);
  });

  it('subject: null takes every message; an explicit subject filters a request without one', async () => {
    const f = fakeClient(() => okResult(1));
    const p = fakePush();
    root(() =>
      query(() => ({ path: `/auctions/${a}`, subject: a }), {
        tarol: { client: f.client, push: p.push },
        live: [
          { topic: 'artflow.payout-made', subject: null },
          { topic: 'artflow.noted', subject: b },
        ],
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    p.emit('artflow.payout-made', {}, b);
    await expect.poll(() => f.reads.length).toBe(2);
    p.emit('artflow.noted', {}, a);
    await settle();
    expect(f.reads.length).toBe(2);
    p.emit('artflow.noted', {}, b);
    await expect.poll(() => f.reads.length).toBe(3);
  });

  it('skips a message whose revision the view already has, and reads after the position of a newer one (BC-23)', async () => {
    const f = fakeClient(() => okResult(1, { version: 3 }));
    const p = fakePush();
    root(() =>
      query(() => ({ path: `/auctions/${a}`, subject: a, stream: 'Auction' }), {
        tarol: { client: f.client, push: p.push },
        live: 'artflow.bid-placed',
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    await settle();
    p.emit('artflow.bid-placed', {}, a, { revision: 3, position: '10.1' }); // e.g. this client's own bid
    p.emit('artflow.bid-placed', {}, a, { revision: 2, position: '9.1' });
    await settle();
    expect(f.reads.length).toBe(1);
    p.emit('artflow.bid-placed', {}, a, { revision: 4, position: '11.3' });
    await expect.poll(() => f.reads.length).toBe(2);
    expect(f.reads[1]?.options?.readAfter).toBe('11.3');
  });

  it('a topic about another stream than the view’s is not filtered by the view’s subject', async () => {
    const f = fakeClient(() => okResult(1));
    const p = fakePush();
    root(() =>
      query(() => ({ path: `/auctions/${a}`, subject: a, stream: 'Auction' }), {
        tarol: { client: f.client, push: p.push },
        live: [
          { topic: 'artflow.settlement-started', stream: 'Settlement' },
          { topic: 'artflow.bid-placed', stream: 'Auction' },
        ],
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    p.emit('artflow.settlement-started', {}, b); // a settlement's id: still about this auction, as far as we know
    await expect.poll(() => f.reads.length).toBe(2);
    p.emit('artflow.bid-placed', {}, b);
    await settle();
    expect(f.reads.length).toBe(2);
  });

  it('a burst of messages makes one read in flight and one after it (coalesced)', async () => {
    let release: (() => void) | undefined;
    const f = fakeClient(
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve(okResult(1));
          };
        }),
    );
    const p = fakePush();
    root(() =>
      query(() => ({ path: '/v' }), {
        tarol: { client: f.client, push: p.push },
        live: 'artflow.bid-placed',
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    release?.();
    await settle();
    for (let i = 0; i < 10; i++) p.emit('artflow.bid-placed', {});
    await expect.poll(() => f.reads.length).toBe(2); // the first message's read
    release?.();
    await expect.poll(() => f.reads.length).toBe(3); // one more for the other nine
    release?.();
    await settle();
    expect(f.reads.length).toBe(3);
  });
});

describe('list', () => {
  it('is ready once the first page arrived and stays ready while it revalidates (TS-13)', async () => {
    const f = fakeClient(() => okResult<Page<number>>({ items: [1], next: null }));
    const l = root(() => list<number>(() => ({ path: '/x' }), { tarol: { client: f.client } }));
    expect(l.ready).toBe(false);
    await expect.poll(() => l.ready).toBe(true);
    const again = l.refresh();
    expect(l.loading).toBe(true);
    expect(l.ready).toBe(true);
    await again;
  });
  it('reads after the latest position of the messages a coalesced read stands for (BC-23)', async () => {
    let release: (() => void) | undefined;
    const f = fakeClient(
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve(okResult({ items: [], next: null }));
          };
        }),
    );
    const p = fakePush();
    root(() =>
      list(() => ({ path: '/auctions' }), {
        tarol: { client: f.client, push: p.push },
        live: 'artflow.bid-placed',
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    release?.();
    await new Promise((r) => setTimeout(r, 10));
    p.emit('artflow.bid-placed', {}, null, { position: '5.1' });
    await expect.poll(() => f.reads.length).toBe(2);
    expect(f.reads[1]?.options?.readAfter).toBe('5.1');
    p.emit('artflow.bid-placed', {}, null, { position: '7.2' });
    p.emit('artflow.bid-placed', {}, null, { position: '6.9' });
    release?.();
    await expect.poll(() => f.reads.length).toBe(3);
    expect(f.reads[2]?.options?.readAfter).toBe('7.2');
    release?.();
  });

  it('revalidates on every message of a live topic (rows of any stream may be on the page)', async () => {
    const f = fakeClient(() => okResult({ items: [], next: null }));
    const p = fakePush();
    root(() =>
      list(() => ({ path: '/auctions' }), {
        tarol: { client: f.client, push: p.push },
        live: 'artflow.bid-placed',
        revalidateOnFocus: false,
      }),
    );
    await expect.poll(() => f.reads.length).toBe(1);
    p.emit('artflow.bid-placed', {}, '01a1ffbf-0000-7000-8000-000000000000');
    await expect.poll(() => f.reads.length).toBe(2);
  });

  const pages: Record<string, Page<number>> = {
    first: { items: [1, 2], next: 'c1', total: 3 },
    c1: { items: [3], next: null },
  };

  it('loads the first page, appends the next with after, and ends', async () => {
    const f = fakeClient((_, o) => okResult(pages[(o?.query?.['after'] as string | undefined) ?? 'first']));
    const l = root(() =>
      list<number>(() => ({ path: '/auctions', query: { limit: 2, count: true } }), { tarol: { client: f.client } }),
    );
    await expect.poll(() => l.items).toEqual([1, 2]);
    expect(l.total).toBe(3);
    expect(l.hasMore).toBe(true);
    await l.more();
    expect(l.items).toEqual([1, 2, 3]);
    expect(l.hasMore).toBe(false);
    expect(f.reads[1]?.options?.query).toEqual({ limit: 2, count: true, after: 'c1' });
    await l.more(); // nothing more to load
    expect(f.reads).toHaveLength(2);
  });

  it('starts from the first page again when a filter changes', async () => {
    const f = fakeClient((_, o) =>
      okResult(o?.query?.['after'] ? pages['c1'] : { items: [o?.query?.['settled'] ? 9 : 1], next: 'c1' }),
    );
    const filter = $state({ settled: false });
    const l = root(() =>
      list<number>(() => ({ path: '/auctions', query: { settled: filter.settled } }), { tarol: { client: f.client } }),
    );
    await expect.poll(() => l.items).toEqual([1]);
    await l.more();
    expect(l.items).toEqual([1, 3]);
    filter.settled = true;
    flushSync();
    await expect.poll(() => l.items).toEqual([9]);
  });

  it('shows a row once, in its place and with its newer value, when its sort value changed between the pages', async () => {
    interface R {
      id: string;
      size: number;
    }
    let moved = false;
    const f = fakeClient((_, o) =>
      okResult(
        o?.query?.['after'] === undefined
          ? { items: [{ id: 'a', size: 1 }, moved ? { id: 'c', size: 3 } : { id: 'b', size: 2 }], next: 'c1', total: 3 }
          : {
              // somebody set b to 9 after the first page was read, and added d
              items: [...(moved ? [] : [{ id: 'c', size: 3 }]), { id: 'd', size: 4 }, { id: 'b', size: 9 }],
              next: null,
              total: 4,
            },
      ),
    );
    const l = root(() =>
      list<R>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false, key: (r) => r.id }),
    );
    await expect.poll(() => l.items.map((r) => r.id)).toEqual(['a', 'b']);
    await l.more();
    expect(l.items.map((r) => `${r.id}${String(r.size)}`)).toEqual(['a1', 'b9', 'c3', 'd4']);
    expect(l.total).toBe(4); // counted with the newest page: never "4 of 3"
    moved = true;
    await l.refresh(); // the pages read again, in the backend's order
    expect(l.items.map((r) => r.id)).toEqual(['a', 'c', 'd', 'b']);
  });

  it('leaves rows with the same key inside one page as they are, for the table to report', async () => {
    const f = fakeClient((_, o) =>
      okResult(o?.query?.['after'] === undefined ? { items: [1, 1, 2], next: 'c1' } : { items: [3, 3, 2], next: null }),
    );
    const l = root(() =>
      list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false, key: String }),
    );
    await expect.poll(() => l.items).toEqual([1, 1, 2]);
    await l.more();
    expect(l.items).toEqual([1, 1, 2, 3, 3]);
    await l.refresh();
    expect(l.items).toEqual([1, 1, 2, 3, 3]);
  });

  it('shows a row once when it moved to a later page while a revalidation read the pages', async () => {
    let read = 0;
    const f = fakeClient((_, o) =>
      okResult(
        o?.query?.['after'] === undefined
          ? { items: [1, 2], next: 'c1' }
          : { items: ++read === 1 ? [3, 4] : [3, 2], next: null },
      ),
    );
    const l = root(() =>
      list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false, key: String }),
    );
    await expect.poll(() => l.items).toEqual([1, 2]);
    await l.more();
    await l.refresh();
    expect(l.items).toEqual([1, 2, 3]);
  });

  describe('a revalidation after more() (SVC-4)', () => {
    /** A list of numbers in pages of two; `after` is the index the page starts at. `rows` can change between reads. */
    function paged(rows: () => readonly number[]) {
      const sent = new Map<string, string>();
      return fakeClient((_, o) => {
        const at = Number(o?.query?.['after'] ?? 0);
        const all = rows();
        const page: Page<number> = { items: all.slice(at, at + 2), next: at + 2 < all.length ? String(at + 2) : null };
        const body = JSON.stringify(page);
        const notModified = sent.get(String(at)) === body; // as the client answers a 304: the cached value
        sent.set(String(at), body);
        return { ...okResult(page), notModified };
      });
    }
    const afters = (f: ReturnType<typeof fakeClient>, from: number) =>
      f.reads.slice(from).map((r) => r.options?.query?.['after']);

    it('keeps the loaded pages on window focus when nothing changed', async () => {
      const f = paged(() => [1, 2, 3, 4, 5, 6, 7]);
      const l = root(() => list<number>(() => ({ path: '/n' }), { tarol: { client: f.client } }));
      await expect.poll(() => l.items).toEqual([1, 2]);
      await l.more();
      await l.more();
      expect(l.items).toEqual([1, 2, 3, 4, 5, 6]);
      window.dispatchEvent(new FocusEvent('focus'));
      await expect.poll(() => f.reads.length).toBe(6);
      await expect.poll(() => l.loading).toBe(false);
      expect(l.items).toEqual([1, 2, 3, 4, 5, 6]);
      expect(l.hasMore).toBe(true);
      expect(afters(f, 3)).toEqual([undefined, '2', '4']); // the three pages shown, not the fourth
      await l.more();
      expect(l.items).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(l.hasMore).toBe(false);
    });

    it('shows a row that changed on a later page after an own change, although the first page is a 304', async () => {
      let rows = [1, 2, 3, 4, 5];
      const f = paged(() => rows);
      const l = root(() =>
        list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false }),
      );
      await expect.poll(() => l.items).toEqual([1, 2]);
      await l.more();
      rows = [1, 2, 3, 40, 5];
      await f.client.change({ method: 'POST', path: '/n/4/change' });
      await expect.poll(() => l.items).toEqual([1, 2, 3, 40]);
      expect(l.hasMore).toBe(true);
    });

    it('ends where the list ends when it got shorter, and reads one page again afterwards', async () => {
      let rows = [1, 2, 3, 4, 5, 6];
      const f = paged(() => rows);
      const l = root(() =>
        list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false }),
      );
      await expect.poll(() => l.items).toEqual([1, 2]);
      await l.more();
      await l.more();
      rows = [1, 2];
      await l.refresh();
      expect(l.items).toEqual([1, 2]);
      expect(l.hasMore).toBe(false);
      expect(f.reads).toHaveLength(4);
      rows = [1, 2, 3, 4, 5, 6];
      await l.refresh();
      expect(l.items).toEqual([1, 2]); // one page was shown: one page is read
      expect(l.hasMore).toBe(true);
      expect(f.reads).toHaveLength(5);
    });

    it('reads only the first page of another request after a filter change', async () => {
      const filter = $state({ odd: false });
      const f = paged(() => (filter.odd ? [1, 3, 5, 7] : [2, 4, 6, 8]));
      const l = root(() =>
        list<number>(() => ({ path: '/n', query: { odd: filter.odd } }), {
          tarol: { client: f.client },
          revalidateOnFocus: false,
        }),
      );
      await expect.poll(() => l.items).toEqual([2, 4]);
      await l.more();
      filter.odd = true;
      flushSync();
      await expect.poll(() => l.items).toEqual([1, 3]);
      await l.refresh();
      expect(l.items).toEqual([1, 3]);
      expect(afters(f, 2)).toEqual([undefined, undefined]);
    });

    it('keeps the rows and shows the violation when a later page fails', async () => {
      let down = false;
      const f = fakeClient((_, o) =>
        down && o?.query?.['after']
          ? { ok: false, status: 503, violation: { kind: 'error', code: 'Unavailable' } }
          : okResult(pages[(o?.query?.['after'] as string | undefined) ?? 'first']),
      );
      const l = root(() =>
        list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false }),
      );
      await expect.poll(() => l.items).toEqual([1, 2]);
      await l.more();
      down = true;
      await l.refresh();
      expect(l.items).toEqual([1, 2, 3]); // never the first page alone as if it were what was shown
      expect(l.violation).toEqual({ kind: 'error', code: 'Unavailable' });
      down = false;
      await l.refresh();
      expect(l.items).toEqual([1, 2, 3]);
      expect(l.violation).toBeUndefined();
    });

    it('reads at most 20 pages again and says there is more', async () => {
      const f = paged(() => Array.from({ length: 50 }, (_, i) => i));
      const l = root(() =>
        list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false }),
      );
      await expect.poll(() => l.items).toHaveLength(2);
      for (let i = 0; i < 21; i++) await l.more();
      expect(l.items).toHaveLength(44);
      await l.refresh();
      expect(f.reads).toHaveLength(22 + 20);
      expect(l.items).toHaveLength(40);
      expect(l.hasMore).toBe(true);
      await l.more();
      expect(l.items).toHaveLength(42);
      expect(f.reads.at(-1)?.options?.query?.['after']).toBe('40');
    });

    it('drops the answer of a more() whose cursor a revalidation replaced meanwhile', async () => {
      let rows = [1, 2, 3, 4, 5];
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let hold = false;
      const inner = paged(() => rows);
      const f = fakeClient(async (path, o) => {
        const answer = inner.client.read(path, o);
        if (hold && o?.query?.['after'] === '4') await gate;
        return answer;
      });
      const l = root(() =>
        list<number>(() => ({ path: '/n' }), { tarol: { client: f.client }, revalidateOnFocus: false }),
      );
      await expect.poll(() => l.items).toEqual([1, 2]);
      await l.more();
      hold = true;
      const more = l.more(); // page "4" of the old list: [5]
      rows = [1, 2, 3]; // two rows left the list
      await l.refresh();
      expect(l.items).toEqual([1, 2, 3]);
      release();
      await more;
      expect(l.items).toEqual([1, 2, 3]); // not [1, 2, 3, 5]
      expect(l.hasMore).toBe(false);
    });
  });
});
