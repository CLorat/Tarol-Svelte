import { describe, expect, it } from 'vitest';
import { createClient, readAll } from '../src/index.js';

interface Row {
  readonly n: number;
}

/**
 * A fake list endpoint over `count` rows: keyset pages by `limit` and `after` (the cursor is the next row's number), an
 * ETag per page, `total` and `facets` only when asked. `fail` answers a 409 for the page after that cursor; a new
 * `firstPage` changes the first page's ETag only.
 */
function listBackend(
  count: number,
  settings: { fail?: string; emptyWithCursor?: boolean; stale?: string; firstPage?: number } = {},
) {
  const urls: URL[] = [];
  const fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    // as the network fetch: an aborted signal rejects with its reason
    if (init?.signal?.aborted) return Promise.reject(init.signal.reason as Error);
    urls.push(url);
    const q = url.searchParams;
    const after = q.get('after');
    const start = Number(after ?? 0);
    const limit = Number(q.get('limit') ?? 50);
    if (settings.fail !== undefined && after === settings.fail)
      return Promise.resolve(
        new Response(JSON.stringify({ code: 'Unavailable' }), {
          status: 409,
          headers: { 'content-type': 'application/problem+json', 'tarol-request-id': 'req-1' },
        }),
      );
    const etag = `"${String(count)}-${String(start)}-${String(limit)}-${String(start === 0 ? settings.firstPage : 0)}"`;
    const headers = init?.headers as Record<string, string> | undefined;
    if (headers?.['if-none-match'] === etag) return Promise.resolve(new Response(null, { status: 304 }));
    const items: Row[] = [];
    if (!settings.emptyWithCursor) for (let n = start; n < Math.min(start + limit, count); n++) items.push({ n });
    const end = start + limit;
    const body = {
      items,
      next: settings.emptyWithCursor ? 'again' : end < count ? String(end) : null,
      ...(q.get('count') === 'true' ? { total: count } : {}),
      ...(q.has('facets') ? { facets: { kind: [{ value: 'a', count }] } } : {}),
    };
    const answer: Record<string, string> = { 'content-type': 'application/json', etag };
    if (settings.stale !== undefined && after === settings.stale) answer['tarol-stale'] = 'true';
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: answer }));
  }) as typeof globalThis.fetch;
  return { urls, client: createClient({ baseUrl: 'https://api.test', fetch, retries: 0 }) };
}

describe('readAll (SVC-2)', () => {
  it('follows next to the last page and says the list is complete', async () => {
    const b = listBackend(450);
    const r = await readAll<Row>(b.client, '/hosts');
    expect(r.ok && r.value.complete).toBe(true);
    expect(r.ok && r.value.items.map((i) => i.n)).toEqual(Array.from({ length: 450 }, (_, n) => n));
    // pages of 200, Tarol-Net's largest, when the query names no limit
    expect(b.urls.map((u) => u.search)).toEqual(['?limit=200', '?limit=200&after=200', '?limit=200&after=400']);
  });

  it('reads one page when the list fits in it', async () => {
    const b = listBackend(3);
    const r = await readAll<Row>(b.client, '/hosts');
    expect(r).toMatchObject({
      ok: true,
      status: 200,
      value: { items: [{ n: 0 }, { n: 1 }, { n: 2 }], complete: true },
    });
    expect(r.ok && 'next' in r.value).toBe(false);
    expect(b.urls).toHaveLength(1);
  });

  it('stops at max and says the list is not complete', async () => {
    const b = listBackend(1000);
    const r = await readAll<Row>(b.client, '/hosts', { max: 300 });
    expect(r.ok && r.value.complete).toBe(false);
    expect(r.ok && r.value.items).toHaveLength(300);
    expect(r.ok && r.value.items.at(-1)).toEqual({ n: 299 });
    expect(b.urls).toHaveLength(2); // no third page is asked for
  });

  it('is complete when the list has exactly max rows', async () => {
    const b = listBackend(400);
    const r = await readAll<Row>(b.client, '/hosts', { max: 400 });
    expect(r.ok && r.value.complete).toBe(true);
    expect(r.ok && r.value.items).toHaveLength(400);
  });

  it('is not complete when the last page read goes past max', async () => {
    const b = listBackend(150);
    const r = await readAll<Row>(b.client, '/hosts', { max: 100 });
    expect(r.ok && r.value.complete).toBe(false);
    expect(r.ok && r.value.items).toHaveLength(100);
  });

  it('stops at 5000 rows by default', async () => {
    const b = listBackend(5001);
    const r = await readAll<Row>(b.client, '/hosts');
    expect(r.ok && r.value.complete).toBe(false);
    expect(r.ok && r.value.items).toHaveLength(5000);
    expect(b.urls).toHaveLength(25);
  });

  it("keeps the caller's filters, sort and limit on every page", async () => {
    const b = listBackend(5);
    await readAll<Row>(b.client, '/hosts', { query: { site: 's1', sort: 'name', limit: 2 } });
    expect(b.urls.map((u) => u.search)).toEqual([
      '?limit=2&site=s1&sort=name',
      '?limit=2&site=s1&sort=name&after=2',
      '?limit=2&site=s1&sort=name&after=4',
    ]);
  });

  it('asks for the count and the facets with the first page only and answers them', async () => {
    const b = listBackend(5);
    const r = await readAll<Row, { kind: { value: string; count: number }[] }>(b.client, '/hosts', {
      query: { limit: 2, count: true, facets: ['kind'] },
    });
    expect(r.ok && r.value.total).toBe(5);
    expect(r.ok && r.value.facets?.kind).toEqual([{ value: 'a', count: 5 }]);
    expect(r.ok && r.value.items).toHaveLength(5);
    expect(b.urls.map((u) => u.search)).toEqual([
      '?limit=2&count=true&facets=kind',
      '?limit=2&after=2',
      '?limit=2&after=4',
    ]);
  });

  it('answers the failure of a page, never the rows read so far', async () => {
    const b = listBackend(450, { fail: '200' });
    const r = await readAll<Row>(b.client, '/hosts');
    expect(r).toMatchObject({ ok: false, status: 409, violation: { kind: 'error', code: 'Unavailable' } });
    expect('value' in r).toBe(false);
    expect(b.urls).toHaveLength(2);
  });

  it('ends on an empty page that still names a cursor, as not complete', async () => {
    const b = listBackend(10, { emptyWithCursor: true });
    const r = await readAll<Row>(b.client, '/hosts');
    expect(r).toMatchObject({ ok: true, value: { items: [], complete: false } });
    expect(b.urls).toHaveLength(1);
  });

  it('is stale when one page was, and not modified only when every page came from the cache', async () => {
    const settings = { stale: '200', firstPage: 1 };
    const b = listBackend(450, settings);
    const first = await readAll<Row>(b.client, '/hosts');
    expect(first).toMatchObject({ ok: true, stale: true, notModified: false });
    const again = await readAll<Row>(b.client, '/hosts');
    expect(again).toMatchObject({ ok: true, stale: false, notModified: true });
    expect(again.ok && again.value.items).toHaveLength(450);
    expect(b.urls).toHaveLength(6);
    settings.firstPage = 2; // the first page changed, the last ones are still 304s
    expect(await readAll<Row>(b.client, '/hosts')).toMatchObject({ ok: true, notModified: false });
  });

  it('throws when aborted, as read does', async () => {
    const b = listBackend(450);
    const c = new AbortController();
    c.abort(new Error('gone'));
    await expect(readAll<Row>(b.client, '/hosts', { signal: c.signal })).rejects.toThrow('gone');
  });
});
