import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient, type ChangeRequest } from '../src/index.js';
import { createOutbox, memoryStore, offlineReads, type OfflineStore, type OutboxEntry } from '../src/outbox.js';

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

/** A fake backend with a switchable network: answers the queued replies in order and records every request. */
function backend() {
  const calls: Call[] = [];
  const replies: (Response | Promise<Response>)[] = [];
  let offline = false;
  const fetch = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    // as `fetch` does: a request whose signal is already aborted is never sent
    if (init?.signal?.aborted) return Promise.reject(new DOMException(String(init.signal.reason), 'AbortError'));
    calls.push({
      url: typeof url === 'string' ? url : url instanceof URL ? url.href : url.url,
      method: init?.method ?? 'GET',
      headers: { ...(init?.headers as Record<string, string>) },
      body: init?.body as string | undefined,
    });
    if (offline) return Promise.reject(new TypeError('Failed to fetch'));
    const r = replies.shift();
    return r ? Promise.resolve(r) : Promise.reject(new Error('no reply queued'));
  });
  return {
    calls,
    fetch: fetch as unknown as typeof globalThis.fetch,
    reply: (...r: Response[]) => replies.push(...r),
    /** Queues an answer that is on its way until the returned function is called with it. */
    hold: (): ((r: Response) => void) => {
      let release: (r: Response) => void = () => undefined;
      replies.push(new Promise<Response>((resolve) => (release = resolve)));
      return release;
    },
    set offline(value: boolean) {
      offline = value;
    },
  };
}
const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? {} : { 'content-type': type },
  });
const problem = (status: number, body: object) => json(status, body, 'application/problem+json');

const note: ChangeRequest<{ id: string }> = { method: 'POST', path: '/notes', body: { text: 'Slept 1 h' } };
const clock = () => new Date('2026-12-01T07:42:00Z');

let disposers: (() => void)[] = [];
afterEach(() => {
  for (const d of disposers) d();
  disposers = [];
  vi.useRealTimers();
});

function setup(
  o: {
    online?: () => boolean;
    store?: OfflineStore;
    captureHeaders?: boolean;
    scope?: string;
    device?: string | null;
  } = {},
) {
  const b = backend();
  const client = createClient({ baseUrl: 'http://api', fetch: b.fetch, retries: 0 });
  const store = o.store ?? memoryStore();
  const outbox = createOutbox({
    client,
    store,
    scope: () => o.scope ?? 't1/anna',
    ...(o.device === null ? {} : { device: o.device ?? 'tablet-3' }),
    now: clock,
    delays: [1000],
    ...(o.online ? { online: o.online } : {}),
    ...(o.captureHeaders === undefined ? {} : { captureHeaders: o.captureHeaders }),
  });
  disposers.push(() => {
    outbox.dispose();
  });
  return { b, client, store, outbox };
}

describe('outbox (TS-26, Tatalu FB-F17.3-1, FB-F05.1-3)', () => {
  it('sends at once when online and gives the first answer; nothing stays in the store', async () => {
    const { b, store, outbox } = setup();
    b.reply(json(201, { id: 'n1', version: 1 }));
    const r = await outbox.submit(note, { label: 'outbox.note' });
    expect(r.state).toBe('sent');
    expect(r.result?.ok && r.result.value).toEqual({ id: 'n1', version: 1 });
    expect(outbox.entries).toEqual([]);
    expect(await store.list('outbox', 't1/anna')).toEqual([]);
    expect(outbox.lastSync).toBe('2026-12-01T07:42:00.000Z');
  });

  it('stores before sending, keeps one idempotency key across attempts and restarts, and sends in capture order', async () => {
    let online = false;
    const store = memoryStore();
    const first = setup({ online: () => online, store });
    const a = await first.outbox.submit(note, { label: 'outbox.note' });
    const b2 = await first.outbox.submit({ ...note, body: { text: 'Ate well' } });
    expect([a.state, b2.state]).toEqual(['queued', 'queued']);
    expect(first.b.calls).toEqual([]); // offline: not even attempted
    const keys = first.outbox.entries.map((e) => e.key);
    first.outbox.dispose();

    // a restart: a new outbox over the same store finds both, in order
    online = true;
    const second = setup({ online: () => online, store });
    await second.outbox.ready();
    expect(second.outbox.entries.map((e) => e.key)).toEqual(keys);
    second.b.offline = true;
    await second.outbox.flush();
    expect(second.outbox.pending).toBe(2);
    expect(second.outbox.entries[0]?.attempts).toBe(1);
    second.b.offline = false;
    second.b.reply(json(204, undefined), json(204, undefined));
    await second.outbox.flush();
    expect(second.outbox.pending).toBe(0);
    const sent = second.b.calls.map((c) => [c.headers['idempotency-key'], JSON.parse(c.body ?? '{}') as unknown]);
    expect(sent).toEqual([
      [keys[0], { text: 'Slept 1 h' }], // the failed attempt
      [keys[0], { text: 'Slept 1 h' }],
      [keys[1], { text: 'Ate well' }],
    ]);
  });

  it('keeps a refusal as failed with the whole violation (detail and reasons) until retry or discard', async () => {
    const { b, outbox } = setup();
    b.reply(
      problem(409, {
        title: 'Allergy',
        status: 409,
        code: 'DailyLog.AllergyWarning',
        detail: 'peanut',
        reasons: ['Allergen.Peanut'],
        traceId: 'req-7',
      }),
    );
    const r = await outbox.submit(note);
    expect(r.state).toBe('failed');
    const [entry] = outbox.failed;
    expect(entry?.violation).toEqual({
      kind: 'error',
      code: 'DailyLog.AllergyWarning',
      detail: 'peanut',
      reasons: ['Allergen.Peanut'],
    });
    expect([entry?.status, entry?.requestId]).toEqual([409, 'req-7']);
    expect(outbox.pending).toBe(0);
    b.reply(json(204, undefined));
    await outbox.retry(entry?.key ?? '');
    expect(outbox.entries).toEqual([]);
    expect(b.calls.map((c) => c.headers['idempotency-key'])).toEqual([entry?.key, entry?.key]);
  });

  it('keeps a warning to confirm as failed; confirm(key) resends it with Tarol-Confirm and the same key (TS-33)', async () => {
    const { b, outbox } = setup();
    b.reply(
      problem(409, {
        code: 'DailyLog.AllergyWarning',
        confirm: { code: 'DailyLog.AllergyWarning', args: { allergen: 'peanut' } },
      }),
    );
    expect((await outbox.submit(note)).state).toBe('failed');
    const [entry] = outbox.failed;
    expect(entry?.violation).toMatchObject({
      confirm: { code: 'DailyLog.AllergyWarning', args: { allergen: 'peanut' } },
    });
    b.reply(json(204, undefined));
    await outbox.confirm(entry?.key ?? '');
    expect(outbox.entries).toEqual([]);
    expect(b.calls.map((c) => [c.headers['idempotency-key'], c.headers['tarol-confirm']])).toEqual([
      [entry?.key, undefined],
      [entry?.key, 'DailyLog.AllergyWarning'],
    ]);
  });

  it('pauses on 401 until a flush after sign-in, and retries a transient failure after its delay', async () => {
    vi.useFakeTimers();
    const { b, outbox } = setup();
    b.reply(json(401, undefined));
    expect((await outbox.submit(note)).state).toBe('queued');
    expect(outbox.needsSignIn).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(b.calls).toHaveLength(1); // no timer while sign-in is needed
    b.reply(json(503, undefined), json(204, undefined));
    await outbox.flush();
    expect(outbox.needsSignIn).toBe(false);
    expect(outbox.pending).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(outbox.pending).toBe(0);
    expect(b.calls).toHaveLength(3);
  });

  it('keeps a change that needs a fresh sign-in as failed and sends the others', async () => {
    const { b, outbox } = setup();
    const refused = new Response(null, {
      status: 401,
      headers: { 'www-authenticate': 'Bearer error="insufficient_user_authentication", max_age="300"' },
    });
    b.reply(refused, json(204, undefined));
    await outbox.submit(note);
    expect(outbox.needsSignIn).toBe(false);
    expect(outbox.failed).toMatchObject([{ violation: { code: 'Auth.SignInAgain', signIn: { maxAge: 300 } } }]);
    await outbox.submit(note);
    expect(b.calls).toHaveLength(2);
    expect(outbox.pending).toBe(0);
  });

  it('sends Tarol-Device and Tarol-Captured-At when a device is set, unless captureHeaders is false (C-3, Tarol-Net TN-60)', async () => {
    const off = setup({ captureHeaders: false });
    off.b.reply(json(204, undefined));
    await off.outbox.submit(note);
    expect(Object.keys(off.b.calls[0]?.headers ?? {})).not.toContain('tarol-device');
    const none = setup({ device: null });
    none.b.reply(json(204, undefined));
    await none.outbox.submit(note);
    expect(Object.keys(none.b.calls[0]?.headers ?? {})).not.toContain('tarol-captured-at');
    const on = setup();
    on.b.reply(json(204, undefined));
    await on.outbox.submit(note);
    expect(on.b.calls[0]?.headers).toMatchObject({
      'tarol-device': 'tablet-3',
      'tarol-captured-at': '2026-12-01T07:42:00.000Z',
    });
  });

  it('keeps entries per scope and clears the scope (sign-out)', async () => {
    const store = memoryStore();
    const anna = setup({ store, online: () => false });
    await anna.outbox.submit(note);
    const ben = setup({ store, online: () => false, scope: 't1/ben' });
    await ben.outbox.ready();
    expect(ben.outbox.entries).toEqual([]);
    await anna.outbox.clear();
    expect(await store.list('outbox', 't1/anna')).toEqual([]);
  });

  it('extra change headers never replace the client’s own', async () => {
    const { b, client } = setup();
    b.reply(json(204, undefined));
    await client.change(note, { key: 'k1', headers: { 'Idempotency-Key': 'evil', 'X-Trace': 'a' } });
    expect(b.calls[0]?.headers).toMatchObject({ 'idempotency-key': 'k1', 'x-trace': 'a' });
  });
});

describe('a change stored while a send runs (Workbook WS-32)', () => {
  const text = (t: string): ChangeRequest<{ id: string }> => ({ ...note, body: { text: t } });
  const texts = (b: ReturnType<typeof backend>) =>
    b.calls.map((c) => (JSON.parse(c.body ?? '{}') as { text: string }).text);
  const keys = (b: ReturnType<typeof backend>) => b.calls.map((c) => c.headers['idempotency-key']);

  it('is sent by that send, with nothing else asking for it, and submit gives its answer', async () => {
    const { b, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await expect.poll(() => b.calls.length).toBe(1);
    const second = outbox.submit(text('b'));
    await expect.poll(() => outbox.entries.length).toBe(2);
    b.reply(json(201, { id: 'n2' }));
    answerFirst(json(201, { id: 'n1' }));
    const [r1, r2] = await Promise.all([first, second]);
    expect([r1.state, r1.result?.ok && r1.result.value]).toEqual(['sent', { id: 'n1' }]);
    expect([r2.state, r2.result?.ok && r2.result.value]).toEqual(['sent', { id: 'n2' }]);
    expect(texts(b)).toEqual(['a', 'b']);
    expect([outbox.pending, outbox.syncing, outbox.lastSync]).toEqual([0, false, '2026-12-01T07:42:00.000Z']);
  });

  it('sends several of them in capture order, each once with its own key', async () => {
    const { b, store, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await expect.poll(() => b.calls.length).toBe(1);
    const later = ['b', 'c', 'd'].map((t) => outbox.submit(text(t)));
    void outbox.flush(); // a flush that joins changes nothing
    await expect.poll(() => outbox.entries.length).toBe(4);
    const stored = outbox.entries.map((e) => e.key);
    b.reply(json(204, undefined), json(204, undefined), json(204, undefined));
    answerFirst(json(204, undefined));
    expect((await Promise.all([first, ...later])).map((r) => r.state)).toEqual(['sent', 'sent', 'sent', 'sent']);
    expect(texts(b)).toEqual(['a', 'b', 'c', 'd']);
    expect(keys(b)).toEqual(stored);
    expect(await store.list('outbox', 't1/anna')).toEqual([]);
  });

  it('resolves each submit with its own answer, not at the end of the whole send', async () => {
    const { b, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await expect.poll(() => b.calls.length).toBe(1);
    const second = outbox.submit(text('b'));
    await expect.poll(() => outbox.entries.length).toBe(2);
    const answerSecond = b.hold();
    answerFirst(json(204, undefined));
    expect((await first).state).toBe('sent'); // while b is still on its way
    expect([b.calls.length, outbox.pending, outbox.syncing]).toEqual([2, 1, true]);
    answerSecond(problem(422, { status: 422, code: 'Note.Empty' }));
    const r2 = await second;
    expect(r2).toMatchObject({ state: 'failed', result: { violation: { code: 'Note.Empty' } } });
  });

  it('waits for the next attempt when the send fails, without trying again at once', async () => {
    vi.useFakeTimers();
    const { b, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await vi.waitFor(() => {
      expect(b.calls).toHaveLength(1);
    });
    const second = outbox.submit(text('b'));
    await vi.waitFor(() => {
      expect(outbox.entries).toHaveLength(2);
    });
    answerFirst(json(503, undefined));
    const [r1, r2] = await Promise.all([first, second]);
    expect([r1.state, r1.result?.status, r2.state, r2.result]).toEqual(['queued', 503, 'queued', undefined]);
    await vi.advanceTimersByTimeAsync(999);
    expect(b.calls).toHaveLength(1); // b is not tried before a, and a not before its delay
    expect(outbox.entries.map((e) => e.attempts)).toEqual([1, 0]);
    b.offline = true; // the network is gone at the next attempt: again one request, then the delay
    await vi.advanceTimersByTimeAsync(1);
    expect(b.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(999);
    expect(b.calls).toHaveLength(2);
    b.offline = false;
    b.reply(json(204, undefined), json(204, undefined));
    await vi.advanceTimersByTimeAsync(1);
    expect(texts(b)).toEqual(['a', 'a', 'a', 'b']);
    expect(new Set(keys(b)).size).toBe(2);
    expect(outbox.pending).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not sent after a 401 until the flush after the sign-in', async () => {
    vi.useFakeTimers();
    const { b, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await vi.waitFor(() => {
      expect(b.calls).toHaveLength(1);
    });
    const second = outbox.submit(text('b'));
    await vi.waitFor(() => {
      expect(outbox.entries).toHaveLength(2);
    });
    answerFirst(json(401, undefined));
    expect([(await first).state, (await second).state]).toEqual(['queued', 'queued']);
    await vi.advanceTimersByTimeAsync(60_000);
    expect([b.calls.length, outbox.needsSignIn, outbox.pending]).toEqual([1, true, 2]);
    b.reply(json(204, undefined), json(204, undefined));
    await outbox.flush();
    expect(texts(b)).toEqual(['a', 'a', 'b']);
  });

  it('sends an entry retried while a later one is on its way', async () => {
    const { b, outbox } = setup();
    b.reply(problem(422, { status: 422, code: 'Note.Empty' }));
    expect((await outbox.submit(text('a'))).state).toBe('failed');
    const refused = outbox.failed[0]?.key ?? '';
    const answerSecond = b.hold();
    const second = outbox.submit(text('b'));
    await expect.poll(() => b.calls.length).toBe(2);
    b.reply(json(204, undefined));
    const retried = outbox.retry(refused);
    await expect.poll(() => outbox.pending).toBe(2);
    answerSecond(json(204, undefined));
    await Promise.all([second, retried]);
    expect(texts(b)).toEqual(['a', 'b', 'a']);
    expect(keys(b)[2]).toBe(refused);
    expect(outbox.entries).toEqual([]);
  });

  it('does not send an entry discarded while it waits behind the one on its way', async () => {
    const { b, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await expect.poll(() => b.calls.length).toBe(1);
    const second = outbox.submit(text('b'));
    await expect.poll(() => outbox.entries.length).toBe(2);
    await outbox.discard(outbox.entries[1]?.key ?? '');
    answerFirst(json(204, undefined));
    expect([(await first).state, (await second).state]).toEqual(['sent', 'queued']);
    expect(texts(b)).toEqual(['a']);
    expect(outbox.entries).toEqual([]);
  });

  it('sends a change stored at the very end of a send', async () => {
    // the store finishes writing the second change when the send has decided that nothing is left, before its promise settled
    const inner = memoryStore();
    let stored: (() => void) | undefined;
    let puts = 0;
    const store: OfflineStore = {
      ...inner,
      put: (t, record) =>
        ++puts === 2
          ? new Promise<void>((resolve) => {
              stored = () => {
                void inner.put(t, record); // the memory store writes at once
                resolve();
              };
            })
          : inner.put(t, record),
    };
    const { b, outbox } = setup({ store });
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await expect.poll(() => b.calls.length).toBe(1);
    const second = outbox.submit(text('b'));
    await expect.poll(() => stored !== undefined).toBe(true);
    outbox.subscribe(() => {
      if (outbox.lastSync !== null && stored) {
        const release = stored;
        stored = undefined;
        release();
      }
    });
    b.reply(json(204, undefined));
    answerFirst(json(204, undefined));
    expect([(await first).state, (await second).state]).toEqual(['sent', 'sent']);
    expect(texts(b)).toEqual(['a', 'b']);
  });

  it('sets no timer after dispose', async () => {
    vi.useFakeTimers();
    const { b, outbox } = setup();
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await vi.waitFor(() => {
      expect(b.calls).toHaveLength(1);
    });
    outbox.dispose();
    answerFirst(json(503, undefined));
    expect((await first).state).toBe('queued');
    expect(vi.getTimerCount()).toBe(0);
    await outbox.flush(); // by hand it still sends; this one fails too (no reply queued) and sets no timer either
    expect([b.calls.length, outbox.pending, vi.getTimerCount()]).toEqual([2, 1, 0]);
  });

  it.each([
    ['a failing server', 503, false],
    ['a 401', 401, true],
  ])('keeps its delay when a listener flushes at every notification (%s)', async (_, status, needsSignIn) => {
    vi.useFakeTimers();
    const { b, outbox } = setup();
    // "flush whenever something changed": at the end of a failed send this joins the send instead of starting the next
    let flushes = 0;
    outbox.subscribe(() => {
      if (flushes++ < 50) void outbox.flush(); // bounded, so that a loop fails the test instead of hanging it
    });
    b.reply(json(status, undefined));
    expect((await outbox.submit(text('a'))).state).toBe('queued');
    await vi.advanceTimersByTimeAsync(999);
    expect([b.calls.length, outbox.needsSignIn, outbox.syncing]).toEqual([1, needsSignIn, false]);
    expect(vi.getTimerCount()).toBe(needsSignIn ? 0 : 1);
    b.reply(json(204, undefined));
    await (needsSignIn ? outbox.flush() : vi.advanceTimersByTimeAsync(1));
    expect([b.calls.length, outbox.pending]).toEqual([2, 0]);
    await vi.advanceTimersByTimeAsync(60_000); // and no loop after a send that sent everything
    expect([b.calls.length, vi.getTimerCount()]).toEqual([2, 0]);
    expect(flushes).toBeLessThan(50);
  });

  it('gives two changes captured in the same turn their own sequence', async () => {
    const { outbox } = setup({ online: () => false });
    await outbox.ready();
    await Promise.all([outbox.submit(text('a')), outbox.submit(text('b'))]);
    expect(outbox.entries.map((e) => [(e.request.body as { text: string }).text, e.sequence])).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
  });

  it('does not bring back in the store an entry retried while its answer is applied', async () => {
    // a store that writes one after the other, each a turn later (as IndexedDB): the retry's put lands after the delete
    const inner = memoryStore();
    let queue = Promise.resolve();
    let onDelete: (() => void) | undefined;
    const later = (write: () => Promise<void>): Promise<void> =>
      (queue = queue.then(() => new Promise<void>((resolve) => setTimeout(resolve, 1))).then(write));
    const store: OfflineStore = {
      ...inner,
      put: (t, record) => later(() => inner.put(t, record)),
      delete: (t, key) => {
        const written = later(() => inner.delete(t, key));
        onDelete?.();
        return written;
      },
    };
    const { b, outbox } = setup({ store });
    const answerFirst = b.hold();
    const first = outbox.submit(text('a'));
    await expect.poll(() => b.calls.length).toBe(1);
    const key = outbox.entries[0]?.key ?? '';
    let retried: Promise<void> | undefined;
    onDelete = () => {
      onDelete = undefined;
      retried = outbox.retry(key); // the server took the change, the entry is still in memory
    };
    answerFirst(json(204, undefined));
    expect((await first).state).toBe('sent');
    await retried;
    expect(retried).toBeDefined();
    expect([b.calls.length, outbox.entries, await store.list('outbox', 't1/anna')]).toEqual([1, [], []]);
  });
});

describe('a token provider that throws (SVC-1)', () => {
  // an open tab whose access token expired while the identity provider can't be reached: `token()` throws
  const provider = (state: { down: boolean }) => ({
    token: () => {
      if (state.down) throw new TypeError('Failed to fetch');
      return 'tok';
    },
    tenant: () => 't1',
  });

  it('keeps the entry pending, resolves submit as queued and sends it at the next attempt', async () => {
    vi.useFakeTimers();
    const state = { down: true };
    const b = backend();
    const client = createClient({ baseUrl: 'http://api', fetch: b.fetch, retries: 0, tokens: provider(state) });
    const outbox = createOutbox({ client, store: memoryStore(), scope: () => 't1/anna', now: clock, delays: [1000] });
    disposers.push(() => {
      outbox.dispose();
    });
    const r = await outbox.submit(note, { label: 'outbox.note' });
    expect(r.state).toBe('queued');
    expect(r.result).toMatchObject({ ok: false, status: 0, violation: { code: 'Network' } });
    expect(b.calls).toEqual([]); // a change is never sent without its token
    expect([outbox.pending, outbox.entries[0]?.attempts, outbox.needsSignIn]).toEqual([1, 1, false]);

    state.down = false;
    b.reply(json(204, undefined));
    await vi.advanceTimersByTimeAsync(1000); // the scheduled attempt, not a flush of the test's
    expect(outbox.pending).toBe(0);
    expect(b.calls[0]?.headers).toMatchObject({ authorization: 'Bearer tok' });
  });

  it('answers a kept read from the store', async () => {
    const state = { down: false };
    const b = backend();
    const reads = offlineReads({
      store: memoryStore(),
      scope: () => 't1/anna',
      keep: () => true,
      fetch: b.fetch,
      now: clock,
    });
    const options = { baseUrl: 'http://api', fetch: reads.fetch, retries: 0, tokens: provider(state) };
    b.reply(json(200, { name: 'Mia' }));
    expect((await createClient(options).read('/children/c1/card')).ok).toBe(true);

    state.down = true;
    b.offline = true;
    const r = await createClient(options).read<{ name: string }>('/children/c1/card');
    expect(r.ok && r.value).toEqual({ name: 'Mia' });
    expect(reads.savedAt('/children/c1/card')).toBe('2026-12-01T07:42:00.000Z');
    // a path that is not kept has no answer: Network
    expect(await createClient(options).read('/children/c1/other')).toMatchObject({ ok: false, status: 0 });
  });

  it('answers a kept read from the store while the backend can be reached, and does not replace it', async () => {
    // only the identity provider is down; the endpoint would answer a caller without a token with its public view
    const state = { down: false };
    const b = backend();
    const store = memoryStore();
    const reads = offlineReads({ store, scope: () => 't1/anna', keep: () => true, fetch: b.fetch, now: clock });
    const options = { baseUrl: 'http://api', fetch: reads.fetch, retries: 0, tokens: provider(state) };
    b.reply(json(200, { name: 'Mia' }), json(200, { name: 'public' }));
    expect((await createClient(options).read('/children/c1/card')).ok).toBe(true);

    state.down = true;
    const r = await createClient(options).read<{ name: string }>('/children/c1/card');
    expect(r.ok && r.value).toEqual({ name: 'Mia' });
    expect(b.calls).toHaveLength(1); // the second read was not sent
    expect(reads.savedAt('/children/c1/card')).toBe('2026-12-01T07:42:00.000Z');
    const kept = await store.get<{ key: string; scope: string; body: string }>('reads', 't1/anna /children/c1/card');
    expect(kept?.body).toBe('{"name":"Mia"}');
  });

  it('still throws for an aborted kept read instead of answering from the store', async () => {
    const b = backend();
    const reads = offlineReads({ store: memoryStore(), scope: () => 't1/anna', keep: () => true, fetch: b.fetch });
    const client = createClient({ baseUrl: 'http://api', fetch: reads.fetch, retries: 0 });
    b.reply(json(200, { name: 'Mia' }));
    expect((await client.read('/children/c1/card')).ok).toBe(true);
    await expect(client.read('/children/c1/card', { signal: AbortSignal.abort() })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('offline reads (TS-27, Tatalu FB-F17.3-5)', () => {
  it('keeps chosen paths and answers from them offline with savedAt; other paths are not kept', async () => {
    const b = backend();
    const store = memoryStore();
    const reads = offlineReads({
      store,
      scope: () => 't1/anna',
      keep: (p) => p.startsWith('/children/'),
      fetch: b.fetch,
      now: clock,
    });
    const client = createClient({ baseUrl: 'http://api', fetch: reads.fetch, retries: 0 });
    b.reply(
      new Response(JSON.stringify({ name: 'Mia' }), {
        status: 200,
        headers: { 'content-type': 'application/json', etag: '"3"' },
      }),
    );
    b.reply(json(200, { items: [], next: null }));
    expect((await client.read('/children/c1/card')).ok).toBe(true);
    expect((await client.read('/notes')).ok).toBe(true);
    expect((await reads.saved()).map((s) => s.path)).toEqual(['/children/c1/card']);

    b.offline = true;
    const fresh = createClient({ baseUrl: 'http://api', fetch: reads.fetch, retries: 0 });
    const r = await fresh.read<{ name: string }>('/children/c1/card');
    expect(r.ok && [r.value, r.version]).toEqual([{ name: 'Mia' }, 3]);
    expect(reads.savedAt('/children/c1/card')).toBe('2026-12-01T07:42:00.000Z');
    const n = await fresh.read('/notes');
    expect(!n.ok && n.violation).toMatchObject({ code: 'Network' });

    b.offline = false;
    b.reply(json(200, { name: 'Mia' }));
    await fresh.read('/children/c1/card');
    expect(reads.savedAt('/children/c1/card')).toBeNull();
    await reads.clear();
    expect(await reads.saved()).toEqual([]);
  });
});

describe('two people on one device', () => {
  const text = (t: string): ChangeRequest => ({ method: 'POST', path: '/notes', body: { text: t } });

  /** A device whose session (scope and token together, as the login sets them) and network can change. */
  function device(store: OfflineStore = memoryStore()) {
    const state = { who: 'anna' as string | null, online: true, before: undefined as (() => unknown) | undefined };
    const scope = () => (state.who === null ? null : `t-${state.who}/${state.who}`);
    const b = backend();
    const client = createClient({
      baseUrl: 'http://api',
      fetch: b.fetch,
      retries: 1,
      sleep: () => Promise.resolve(state.before?.()).then(() => undefined),
      tokens: { token: () => state.who && `tok-${state.who}`, tenant: () => state.who },
    });
    const open = () => {
      const outbox = createOutbox({ client, store, scope, online: () => state.online, delays: [1000] });
      disposers.push(() => {
        outbox.dispose();
      });
      return outbox;
    };
    /** What reached the server: who sent it, and the text. */
    const sent = () =>
      b.calls.map(
        (c) => `${c.headers['authorization'] ?? '-'}: ${(JSON.parse(c.body ?? '{}') as { text: string }).text}`,
      );
    const stored = (who: string) => store.list<OutboxEntry>('outbox', `t-${who}/${who}`);
    return { state, scope, b, client, store, open, sent, stored };
  }

  it('sends an entry only with the session of the person who queued it', async () => {
    const d = device();
    d.state.online = false;
    const outbox = d.open();
    await outbox.submit(text('a'));
    const kept = await d.stored('anna');

    d.state.who = 'ben';
    d.state.online = true;
    expect([outbox.entries, outbox.pending, outbox.failed]).toEqual([[], 0, []]);
    await outbox.flush();
    expect(d.sent()).toEqual([]);
    expect(await d.stored('anna')).toEqual(kept);

    d.b.reply(json(204, undefined));
    expect((await outbox.submit(text('b'))).state).toBe('sent');
    d.state.who = 'anna';
    d.b.reply(json(204, undefined));
    await outbox.flush();
    expect(d.sent()).toEqual(['Bearer tok-ben: b', 'Bearer tok-anna: a']);
    expect(await d.stored('anna')).toEqual([]);
  });

  it('sends the entries the new person had stored, without load()', async () => {
    const store = memoryStore();
    const before = device(store);
    before.state.who = 'ben';
    before.state.online = false;
    await before.open().submit(text('b'));

    const d = device(store);
    const outbox = d.open();
    await outbox.ready();
    d.state.who = 'ben';
    d.b.reply(json(204, undefined));
    await outbox.flush();
    expect(d.sent()).toEqual(['Bearer tok-ben: b']);
  });

  it('goes on with the new person when the session changes while a request is on its way', async () => {
    const d = device();
    d.state.online = false;
    const outbox = d.open();
    await outbox.submit(text('a1'));
    await outbox.submit(text('a2'));
    d.state.who = 'ben';
    await outbox.submit(text('b'));

    d.state.who = 'anna';
    d.state.online = true;
    const answer = d.b.hold();
    d.b.reply(json(204, undefined));
    const sending = outbox.flush();
    await vi.waitFor(() => {
      expect(d.b.calls).toHaveLength(1);
    });
    d.state.who = 'ben';
    answer(problem(401, { code: 'Auth.Required' }));
    await sending;
    expect(d.sent()).toEqual(['Bearer tok-anna: a1', 'Bearer tok-ben: b']);
    expect(outbox.needsSignIn).toBe(false); // the 401 was anna's
    expect((await d.stored('anna')).map((e) => e.state)).toEqual(['pending', 'pending']);
  });

  it('does not repeat a request with the token of the person who signed in between two attempts', async () => {
    const d = device();
    d.state.before = () => (d.state.who = 'ben');
    d.b.offline = true;
    const outbox = d.open();
    expect((await outbox.submit(text('a'))).state).toBe('queued');
    expect(d.sent()).toEqual(['Bearer tok-anna: a']);
    expect(await d.stored('anna')).toHaveLength(1);
  });

  it('asks for a sign-in when the session ends during a send, and sends nothing without a token', async () => {
    const d = device();
    d.state.before = () => (d.state.who = null); // a refresh the server refused
    d.b.offline = true;
    const outbox = d.open();
    expect((await outbox.submit(text('a'))).state).toBe('queued');
    expect([outbox.needsSignIn, outbox.lastSync, d.sent()]).toEqual([true, null, ['Bearer tok-anna: a']]);

    d.state.who = 'anna';
    d.b.offline = false;
    d.b.reply(json(204, undefined));
    await outbox.flush();
    expect([outbox.needsSignIn, await d.stored('anna')]).toEqual([false, []]);
  });

  it('keeps an entry whose attempt is written down while another person signs in', async () => {
    const inner = memoryStore();
    const d = device({
      ...inner,
      put: async (table, record) => {
        await inner.put(table, record);
        if ((record as OutboxEntry).attempts === 1) {
          d.state.who = 'ben';
          await outbox.load();
        }
      },
    });
    const outbox = d.open();
    d.b.reply(problem(503, { code: 'Down' }), problem(503, { code: 'Down' }));
    await outbox.submit(text('a'));
    expect(d.state.who).toBe('ben');
    expect(await inner.list('outbox', 't-anna/anna')).toHaveLength(1);
  });

  it('retry, confirm and discard leave the entry of another person alone', async () => {
    const d = device();
    d.b.reply(problem(409, { code: 'Bike.Taken', confirm: { code: 'Bike.Late', args: {} } }));
    const outbox = d.open();
    await outbox.submit(text('a'));
    const kept = await d.stored('anna');
    const key = kept[0]?.key ?? '';
    expect(kept[0]?.state).toBe('failed');
    d.state.who = 'ben';
    await outbox.retry(key);
    d.state.who = 'anna';
    await outbox.load();
    d.state.who = 'ben';
    await outbox.confirm(key);
    d.state.who = 'anna';
    await outbox.load();
    d.state.who = 'ben';
    await outbox.discard(key);
    expect(await d.stored('anna')).toEqual(kept);
    expect(d.b.calls).toHaveLength(1);
  });

  it('stores a change for the person who submitted it, also when the session changes meanwhile', async () => {
    const d = device();
    d.state.online = false;
    const outbox = d.open();
    const submitted = outbox.submit(text('a'));
    d.state.who = 'ben';
    expect((await submitted).state).toBe('queued');
    expect([(await d.stored('anna')).length, (await d.stored('ben')).length, outbox.pending]).toEqual([1, 0, 0]);
  });

  it('clear() after the sign-out removes the entries of the person who was signed in', async () => {
    const d = device();
    d.state.online = false;
    const outbox = d.open();
    await outbox.submit(text('a'));
    d.state.who = null;
    await outbox.flush();
    await outbox.clear();
    expect(await d.stored('anna')).toEqual([]);
  });

  it('clear() rejects when it cannot know whose entries to remove, and clear(scope) names them', async () => {
    const d = device();
    d.state.online = false;
    await d.open().submit(text('a'));
    d.state.who = null;
    const later = d.open(); // a new page, nobody signed in
    await expect(later.clear()).rejects.toThrow('outbox.clear needs a scope: none is known, pass "<tenant>/<person>"');
    await later.clear('t-anna/anna');
    expect(await d.stored('anna')).toEqual([]);
  });

  describe('kept reads', () => {
    const setup = () => {
      const d = device();
      const reads = offlineReads({ store: d.store, scope: d.scope, keep: () => true, fetch: d.b.fetch, now: clock });
      const rows = () => d.store.list('reads', 't-anna/anna');
      return { ...d, reads, rows };
    };

    it('clear() after the sign-out removes them; without a person it rejects; clear(scope) names one', async () => {
      const d = setup();
      d.b.reply(json(200, { name: 'Mia' }), json(200, { name: 'Mia' }));
      await d.reads.fetch('http://api/card');
      d.state.who = null;
      await d.reads.clear();
      expect(await d.rows()).toEqual([]);

      d.state.who = 'anna';
      await d.reads.fetch('http://api/card');
      const later = offlineReads({ store: d.store, scope: () => null, keep: () => true });
      await expect(later.clear()).rejects.toThrow('reads.clear needs a scope: none is known, pass "<tenant>/<person>"');
      await later.clear('t-anna/anna');
      expect(await d.rows()).toEqual([]);
    });

    it('does not keep an answer that arrives after clear() or after the session ended', async () => {
      const d = setup();
      const first = d.b.hold();
      const cleared = d.reads.fetch('http://api/card');
      await d.reads.clear(); // the documented order: clear while still signed in
      first(json(200, { name: 'Mia' }));
      expect((await cleared).status).toBe(200);
      expect(await d.rows()).toEqual([]);

      const second = d.b.hold();
      const late = d.reads.fetch('http://api/card');
      d.state.who = 'ben';
      second(json(200, { name: 'Mia' }));
      await late;
      expect([await d.rows(), await d.store.list('reads', 't-ben/ben')]).toEqual([[], []]);
    });

    it('does not answer with a kept read when another person signed in meanwhile', async () => {
      const d = setup();
      d.b.reply(json(200, { name: 'Mia' }));
      await d.reads.fetch('http://api/card');
      d.b.offline = true;
      const late = d.reads.fetch('http://api/card');
      d.state.who = 'ben';
      await expect(late).rejects.toThrow('Failed to fetch');
      expect(d.reads.savedAt('/card')).toBeNull();
    });
  });
});
