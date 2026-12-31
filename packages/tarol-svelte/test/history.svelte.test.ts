import type { Page, ReadOptions, Result } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { changeHistory, mergePages, toChanges, type HistoryQuery, type HistoryRow } from '../src/index.js';
import { fakeClient, fakePush, okResult } from './fakes.js';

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
  flushSync();
  return out;
}

// the generated read's shape: `requests.tarolAudit(query)`
const tarolAudit = (query: HistoryQuery) => ({ path: '/history', query });

const at = (minute: number): string => `2026-12-01T10:${String(minute).padStart(2, '0')}:00.1234567+00:00`;

const row = (
  target: string,
  minute: number,
  event: string,
  field?: string,
  before: unknown = null,
  after: unknown = null,
  kind = 'Changed',
): HistoryRow => ({
  id: `${target}-${String(minute)}-${field ?? ''}`,
  at: at(minute),
  kind,
  actor: { kind: 'User', id: 'ada' },
  streamType: 'item',
  target,
  stream: target,
  event: `item.${event}`,
  ...(field === undefined ? {} : { field }),
  before,
  after,
});

/** A server over rows: filters by the `target` array, newest first, keyset pages of `limit` (cursor = offset). */
function server(all: HistoryRow[]) {
  return (path: string, o?: ReadOptions) => {
    const q = o?.query ?? {};
    const targets = q['target'] as readonly string[];
    if (targets.length > 100) {
      const refused: Result<unknown> = {
        ok: false,
        status: 400,
        violation: { kind: 'invalid', errors: { target: ['Range'] }, details: {} },
      };
      return refused;
    }
    const limit = Number(q['limit']);
    const from = typeof q['after'] === 'string' ? Number(q['after']) : 0;
    // Tarol.Audit: a repeated kind means any of them
    const kinds = q['kind'] as readonly string[] | undefined;
    const mine = all
      .filter((r) => targets.includes(r.target) && (!kinds || kinds.includes(r.kind)))
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1));
    const items = mine.slice(from, from + limit);
    const page: Page<HistoryRow> = { items, next: from + limit < mine.length ? String(from + limit) : null };
    return okResult<unknown>({ ...page, path });
  };
}

describe('changeHistory', () => {
  it('sends 250 targets as 3 requests of at most 100 and merges them newest first', async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `t${String(i)}`);
    // one change per target, the later targets newer: every request contributes
    const rows = ids.map((t, i) => row(t, i % 60, 'renamed', 'name', 'a', 'b'));
    const f = fakeClient(server(rows));
    const h = root(() => changeHistory(tarolAudit, () => ids, { tarol: { client: f.client }, limit: 200 }));
    await expect.poll(() => h.ready).toBe(true);
    expect(f.reads.map((r) => (r.options?.query?.['target'] as string[]).length)).toEqual([100, 100, 50]);
    expect(f.reads.every((r) => r.path === '/history')).toBe(true);
    expect(h.items).toHaveLength(250);
    const times = h.items.map((c) => c.at);
    expect(times).toEqual([...times].sort().reverse());
    expect(h.hasMore).toBe(false);
  });

  it('splits and pages by the bounds the server publishes (limits from tarol-codegen)', async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `t${String(i)}`);
    const f = fakeClient(server(ids.map((t, i) => row(t, i % 60, 'renamed', 'name', 'a', 'b'))));
    // as generated from Tarol-Net #164's document, with a smaller maximum to tell it from the default
    const limits = { target: { maxItems: 40 }, limit: { minimum: 1, maximum: 30 } } as const;
    const h = root(() => changeHistory(tarolAudit, () => ids, { tarol: { client: f.client }, limits, limit: 500 }));
    await expect.poll(() => h.ready).toBe(true);
    expect(f.reads.map((r) => (r.options?.query?.['target'] as string[]).length)).toEqual([40, 40, 40, 40, 40, 40, 10]);
    expect(f.reads.every((r) => r.options?.query?.['limit'] === 30)).toBe(true);
  });

  it('pages each request with after, and never shows a row a request with more could still precede', async () => {
    // t1 has changes at minutes 9…5, t2 at minute 8 and 1; a page holds 2 rows
    const rows = [5, 6, 7, 8, 9]
      .map((m) => row('t1', m, 'renamed', 'name'))
      .concat([row('t2', 8, 'moved', 'place'), row('t2', 1, 'moved', 'place')]);
    const f = fakeClient(server(rows));
    const h = root(() =>
      changeHistory(tarolAudit, () => ['t1', 't2'], { tarol: { client: f.client }, limit: 2, maxTargets: 1 }),
    );
    await expect.poll(() => h.ready).toBe(true);
    // t1's page ends at minute 8 with more to come: minute 8 of t2 waits, only minute 9 is certain
    expect(h.items.map((c) => `${c.target}@${c.at.slice(14, 16)}`)).toEqual(['t1@09']);
    expect(h.hasMore).toBe(true);
    await h.more();
    // only the request with a next reads on
    expect(f.reads.slice(2).map((r) => [r.options?.query?.['target'], r.options?.query?.['after']])).toEqual([
      [['t1'], '2'],
    ]);
    expect(h.items.map((c) => `${c.target}@${c.at.slice(14, 16)}`)).toEqual(['t1@09', 't2@08', 't1@08', 't1@07']);
    await h.more();
    expect(h.items.map((c) => `${c.target}@${c.at.slice(14, 16)}`)).toEqual([
      't1@09',
      't2@08',
      't1@08',
      't1@07',
      't1@06',
      't1@05',
      't2@01',
    ]);
    expect(h.hasMore).toBe(false);
  });

  it('leaves Read and Denied out unless access is asked for', async () => {
    const rows = [
      row('t1', 3, 'renamed', 'name', 'a', 'b'),
      { ...row('t1', 4, 'x'), kind: 'Read', event: 'Read<Item>' },
      { ...row('t1', 5, 'x'), kind: 'Denied', event: 'Rename', id: 'd' },
    ];
    const f = fakeClient(server(rows));
    const h = root(() => changeHistory(tarolAudit, () => ['t1'], { tarol: { client: f.client } }));
    await expect.poll(() => h.ready).toBe(true);
    expect(h.items.map((c) => c.kind)).toEqual(['Changed']);
    expect(toChanges(rows, true).map((c) => c.kind)).toEqual(['Denied', 'Read', 'Changed']);
  });

  it('asks the server for changes only, so a page of refusals does not hide them', async () => {
    const denied = Array.from({ length: 5 }, (_, i) => row('t1', 10 + i, 'x', undefined, null, null, 'Denied'));
    const f = fakeClient(server([row('t1', 1, 'renamed', 'name'), ...denied]));
    const read = (query: HistoryQuery & { readonly kind?: readonly string[] }) => ({ path: '/history', query });
    const h = root(() =>
      changeHistory(read, () => ['t1'], { tarol: { client: f.client }, limit: 2, changesOnly: true }),
    );
    await expect.poll(() => h.ready).toBe(true);
    expect(f.reads[0]?.options?.query?.['kind']).toEqual(['Created', 'Changed', 'Removed']);
    expect(h.items.map((c) => c.name)).toEqual(['renamed']);
    expect(h.hasMore).toBe(false);
  });

  it('sends no kind by default: a server that knows only one kind would take the last', async () => {
    const f = fakeClient(server([row('t1', 1, 'renamed', 'name')]));
    const h = root(() => changeHistory(tarolAudit, () => ['t1'], { tarol: { client: f.client } }));
    await expect.poll(() => h.items.length).toBe(1);
    expect(f.reads[0]?.options?.query).not.toHaveProperty('kind');
  });

  it('groups one event into one change; a lifecycle step is a change without fields', () => {
    const changes = toChanges([
      row('t1', 1, 'opened', 'name', null, 'Shop', 'Created'),
      row('t1', 1, 'opened', 'kind', null, 'Web', 'Created'),
      row('t1', 2, 'renamed', 'name', 'Shop', 'Webshop'),
      { ...row('t1', 3, 'retired'), actor: { kind: 'Service', id: 'svc', onBehalfOf: 'ada' } },
    ]);
    expect(
      changes.map((c) => [c.name, c.created, c.fields.map((x) => `${x.field}:${String(x.before)}>${String(x.after)}`)]),
    ).toEqual([
      ['retired', false, []],
      ['renamed', false, ['name:Shop>Webshop']],
      ['opened', true, ['kind:null>Web', 'name:null>Shop']],
    ]);
    expect(changes[0]?.actor.onBehalfOf).toBe('ada');
    expect(changes[0]?.event).toBe('item.retired');
  });

  it('keeps two items of a list apart that one save changed, and says which', () => {
    // one commit: the events share their time, object and alias
    const relabelled = (item: string, after: string): HistoryRow => ({
      ...row('t1', 2, 'field_relabelled', 'label', null, after),
      id: item,
      item,
    });
    const changes = toChanges([
      relabelled('height', 'Height'),
      { ...relabelled('height', 'cm'), id: 'height-unit', field: 'unit' },
      relabelled('weight', 'Weight'),
      { ...row('t1', 1, 'field_retired'), id: 'none', item: '' }, // a key may be empty: it is one
      row('t1', 0, 'renamed', 'name', 'a', 'b'), // about the object itself
    ]);
    expect(changes.map((c) => [c.item, c.fields.map((f) => [f.field, f.after])])).toEqual([
      ['weight', [['label', 'Weight']]],
      [
        'height',
        [
          ['label', 'Height'],
          ['unit', 'cm'],
        ],
      ],
      ['', []],
      [null, [['name', 'b']]],
    ]);
    expect(new Set(changes.map((c) => c.key)).size).toBe(4);
  });

  it('marks the sides the server withheld (BC-28) and keeps the value as sent', () => {
    const [c] = toChanges([{ ...row('t1', 1, 'renamed', 'firstName', null, null), withheld: ['before', 'after'] }]);
    expect(c?.fields[0]).toEqual({
      field: 'firstName',
      before: null,
      after: null,
      beforeWithheld: true,
      afterWithheld: true,
    });
  });

  it('orders by the recorded time, not by its text (offsets, 7 fraction digits)', () => {
    // 11:00+01:00 is 10:00Z: older than 10:30Z, although its text sorts later
    const a = { ...row('t1', 1, 'a'), at: '2026-12-01T11:00:00+01:00', id: 'a' };
    const b = { ...row('t1', 1, 'b'), at: '2026-12-01T10:30:00.1234567+00:00', id: 'b' };
    const c = { ...row('t1', 1, 'c'), at: '2026-12-01T10:30:00.1234568+00:00', id: '0' }; // the id alone would put it last
    expect(mergePages([{ rows: [a, b, c], next: null }]).map((r) => r.id)).toEqual(['0', 'b', 'a']);
  });

  it('reads again on a change event about one of its objects, with its position, and not for others', async () => {
    const rows = [row('t1', 1, 'opened', 'name', null, 'A', 'Created')];
    const f = fakeClient(server(rows));
    const p = fakePush();
    const h = root(() =>
      changeHistory(tarolAudit, () => ['t1', 't2'], {
        tarol: { client: f.client, push: p.push },
        live: 'app.item-changed',
      }),
    );
    await expect.poll(() => h.ready).toBe(true);
    expect(f.reads).toHaveLength(1);
    p.emit('app.item-changed', {}, 'someone-else');
    await Promise.resolve();
    expect(f.reads).toHaveLength(1);
    rows.push(row('t1', 2, 'renamed', 'name', 'A', 'B'));
    p.emit('app.item-changed', {}, 't1', { position: '7.1' });
    await expect.poll(() => h.items.length).toBe(2);
    expect(f.reads).toHaveLength(2);
    expect(f.reads[1]?.options?.readAfter).toBe('7.1');
    expect(h.items[0]?.name).toBe('renamed');
  });

  it('reads again when the targets change, and nothing for null', async () => {
    const f = fakeClient(server([row('t1', 1, 'opened', 'name'), row('t2', 2, 'opened', 'name')]));
    const ids = $state<{ list: string[] | null }>({ list: null });
    const h = root(() => changeHistory(tarolAudit, () => ids.list, { tarol: { client: f.client } }));
    expect(f.reads).toHaveLength(0);
    ids.list = ['t2'];
    flushSync();
    await expect.poll(() => h.items.map((c) => c.target)).toEqual(['t2']);
  });

  it('shows the server violation of a failing request', async () => {
    const f = fakeClient(() => ({
      ok: false,
      status: 403,
      violation: { kind: 'error', code: 'Auth.Forbidden' },
      requestId: 'r1',
    }));
    const h = root(() => changeHistory(tarolAudit, () => ['t1'], { tarol: { client: f.client } }));
    await expect.poll(() => h.violation).toEqual({ kind: 'error', code: 'Auth.Forbidden' });
    expect(h.requestId).toBe('r1');
    expect(h.ready).toBe(false);
  });
});
