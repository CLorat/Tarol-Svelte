import type { ChangeRequest, Page, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';

/** A row of the demo auction list (the sample's `AuctionRow` shape). */
export interface DemoAuction {
  id: string;
  title: string;
  seller: string;
  reserve: number;
  highestBid: number;
  bids: number;
}

const titles = [
  'Irises',
  'Water Lilies',
  'The Cradle',
  'Olympia',
  'The Child’s Bath',
  'Poppies',
  'Haystacks',
  'Le Déjeuner',
];

/** 240 auctions: enough to page and to switch the table to virtual rows (above 200). */
const auctions: DemoAuction[] = Array.from({ length: 240 }, (_, i) => ({
  id: `0000000${String(i).padStart(3, '0')}-demo`,
  title: `${titles[i % titles.length] ?? ''} ${String(Math.floor(i / titles.length) + 1)}`,
  seller: ['alice', 'claude', 'berthe'][i % 3] ?? '',
  reserve: 100 + ((i * 37) % 900),
  highestBid: (i * 53) % 1200,
  bids: (i * 7) % 11,
}));

/** An auction is settled once its bidding ended: every fourth here. */
const settled = (a: DemoAuction): boolean => Number(a.id.slice(0, 10)) % 4 === 0;

/** The facet counts of the rows per asked column (Tarol-Net queries.md §28), the most frequent first. */
const facets = (rows: readonly DemoAuction[], names: readonly string[]) =>
  Object.fromEntries(
    names.map((name) => {
      const counts = new Map<unknown, number>();
      for (const a of rows) {
        const v = name === 'settled' ? settled(a) : name === 'seller' ? a.seller : undefined;
        counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      return [name, [...counts].map(([value, count]) => ({ value, count })).sort((x, y) => y.count - x.count)];
    }),
  );

/** The first auction's change log, newest first, as Tarol.Audit's `GET /history` answers it (`MapAudit`). */
const history = (target: string) => {
  const row = (
    at: string,
    kind: string,
    event: string,
    field: string | undefined,
    before: unknown,
    after: unknown,
  ) => ({
    id: `${at}-${field ?? ''}`,
    at: `2026-11-${at}+00:00`,
    kind,
    actor:
      event === 'auction.settled'
        ? { kind: 'Service', id: 'settlement', onBehalfOf: 'claude' }
        : { kind: 'User', id: 'alice' },
    streamType: 'auction',
    target,
    stream: target,
    event,
    ...(field === undefined ? {} : { field }),
    before,
    after,
  });
  return [
    row('24T18:00:00', 'Changed', 'auction.settled', undefined, null, null),
    row('22T09:12:30', 'Changed', 'auction.reserve_lowered', 'reserve', 400, 350),
    row('21T14:05:00', 'Changed', 'auction.renamed', 'title', 'Irises', 'Irises (1889)'),
    row('20T08:00:00', 'Created', 'auction.opened', 'title', null, 'Irises'),
    row('20T08:00:00', 'Created', 'auction.opened', 'reserve', null, 400),
    row('20T08:00:00', 'Created', 'auction.opened', 'kind', null, 'Painting'),
    row('20T08:00:00', 'Created', 'auction.opened', 'ends', null, '2026-11-24'),
  ];
};

const ok = <T>(value: T, version?: number): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
  ...(version === undefined ? {} : { version }),
});

/**
 * An in-memory TarolClient for the catalogue (no backend): `GET /auctions` (keyset pages, `sort`, the filters `settled` and `seller`, the search `q`, `facets`), `GET /auctions/{id}`,
 * `GET /search?q=`, `GET /findings`, `GET /history` (the audit log of an auction), the admin entry below `/tarol/admin`, and changes that succeed after 300 ms, except a bid below the
 * reserve (400 `amount: Range`).
 */
export function demoClient(): TarolClient {
  const listeners = new Set<(e: { method: string; path: string }) => void>();
  const delay = <T>(v: T, ms = 150): Promise<T> =>
    new Promise((r) => {
      setTimeout(() => {
        r(v);
      }, ms);
    });
  return {
    read<T>(path: string, o?: ReadOptions): Promise<Result<T>> {
      const q = o?.query ?? {};
      if (path === '/auctions') {
        const rows = auctions.filter(
          (a) =>
            (q['settled'] === undefined || settled(a) === q['settled']) &&
            (q['seller'] === undefined || a.seller === q['seller']) &&
            // [Contains] of Tarol-Net: a part of one of the texts, in upper or lower case
            [a.title, a.seller].some((x) => x.toLowerCase().includes(String(q['q'] ?? '').toLowerCase())),
        );
        const sorted = [...rows].sort((a, b) =>
          q['sort'] === 'Title' ? a.title.localeCompare(b.title) : b.highestBid - a.highestBid,
        );
        const limit = Number(q['limit'] ?? 20);
        const start = typeof q['after'] === 'string' ? Number(q['after']) : 0;
        const items = sorted.slice(start, start + limit);
        const page: Page<DemoAuction> = {
          items,
          next: start + limit < sorted.length ? String(start + limit) : null,
          ...(q['count'] === true ? { total: sorted.length } : {}),
          ...(Array.isArray(q['facets']) ? { facets: facets(sorted, q['facets'] as readonly string[]) } : {}),
        };
        return delay(ok(page) as Result<T>);
      }
      if (path === '/history') {
        const targets = (q['target'] ?? []) as readonly string[];
        return delay(ok({ items: targets.flatMap(history), next: null }) as Result<T>);
      }
      // the model's findings (Tarol.Changes' `GET /findings`), errors first
      if (path === '/findings') {
        const items = [
          { code: 'auction-unsold', severity: 'Error', aggregate: 'Auction', id: auctions[0]?.id ?? '', values: { title: auctions[0]?.title ?? '', ends: '2026-11-24T18:00:00Z' } },
          { code: 'reserve-not-met', severity: 'Warning', aggregate: 'Auction', id: auctions[1]?.id ?? '', values: { title: auctions[1]?.title ?? '' } },
          { code: 'seller-unverified', severity: 'Info', aggregate: 'Seller', id: 'berthe', values: { seller: 'berthe' } },
        ];
        return delay(ok({ items, next: null, total: items.length }) as Result<T>);
      }
      if (path === '/search') {
        const text = String(q['q'] ?? '').toLowerCase();
        const items = auctions
          .filter((a) => a.title.toLowerCase().includes(text))
          .slice(0, Number(q['limit'] ?? 8))
          .map((a) => {
            // as the backend answers with snippets=true: plain text and the matched range in UTF-16 code units
            const snippet = `${a.title}, reserve ${String(a.reserve)} EUR`;
            const at = snippet.toLowerCase().indexOf(text);
            const highlights = q['snippets'] === true && at >= 0 && text ? [{ start: at, length: text.length }] : [];
            return { type: 'Auction', id: a.id, aggregate: a.id, title: a.title, score: 1, snippet, highlights };
          });
        return delay(ok({ items, next: null }) as Result<T>);
      }
      // the admin entry (Tarol.Operations) as the sample answers it, with one dead reaction and a superseded projection
      if (path === '/tarol/admin/dead') return delay(ok(['jobs', 'reactions']) as Result<T>);
      if (path.startsWith('/tarol/admin/dead/')) {
        const items = path.endsWith('/reactions')
          ? [
              {
                id: 7,
                kind: 'reactions',
                name: 'Reactions.MarkPayoutDue',
                tenant: null,
                subject: 'a1',
                attempts: 5,
                error: 'timeout',
                deadAt: '2026-11-20T09:30:00Z',
              },
            ]
          : [];
        return delay(ok({ items, next: null }) as Result<T>);
      }
      if (path === '/tarol/admin/projections')
        return delay(
          ok([
            { name: 'auction-list', version: 1, state: 'retired', rows: 12, bytes: 16384, superseded: true },
            { name: 'auction-list', version: 2, state: 'current', rows: 12, bytes: 16384, superseded: false },
          ]) as Result<T>,
        );
      if (path === '/tarol/admin/settings') {
        const none = { value: null, default: null, isSet: false, locked: false, min: null, max: null, zeroTurnsOff: false };
        const by = { changedBy: null, changedAt: null };
        const mail = (name: string, kind: string, over: object) => ({
          ...{ key: `Tarol:Mail:${name}`, group: 'Tarol:Mail', kind, testable: true, ...none, ...by, ...over },
        });
        const list = [
          mail('Host', 'text', { value: 'mail.example.com', isSet: true, changedBy: 'ada', changedAt: '2026-12-01T09:30:00Z' }),
          mail('Port', 'number', { default: '587', min: 1, max: 65535 }),
          mail('Tls', 'switch', { default: 'true' }),
          mail('From', 'text', { value: 'artflow@example.com', isSet: true }),
          mail('User', 'text', { value: 'artflow', isSet: true }),
          mail('Password', 'secret', { isSet: true }),
          {
            ...{ key: 'Tarol:Users:ForgetAfterDays', group: 'Tarol:Users', kind: 'number', testable: false, ...none, ...by },
            ...{ default: '365', min: 2, max: 36500, zeroTurnsOff: true },
          },
        ];
        return delay(ok(list) as Result<T>);
      }
      if (path.startsWith('/tarol/admin/subjects/'))
        return delay(ok({ subject: path.split('/')[4], tenant: q['tenant'], events: [], states: [] }) as Result<T>);
      const found = auctions.find((a) => path === `/auctions/${a.id}`);
      return delay(
        (found
          ? ok(found, 1)
          : { ok: false, status: 404, violation: { kind: 'error', code: 'Auction.NotFound' } }) as Result<T>,
      );
    },
    change<T>(r: ChangeRequest): Promise<Result<T>> {
      const body = (r.body ?? {}) as Record<string, unknown>;
      if (typeof body['amount'] === 'number' && body['amount'] < 100)
        return delay(
          {
            ok: false,
            status: 400,
            violation: { kind: 'invalid', errors: { amount: ['Range'] }, details: { amount: [{ code: 'Range' }] } },
          },
          300,
        );
      for (const l of listeners) l({ method: r.method, path: r.path });
      if (r.path.includes('/erase'))
        return delay(ok({ tenant: '0', subject: 's', alreadyErased: false, streams: 1 } as T), 300);
      if (/\/dead\/\w+\/redrive/.test(r.path)) return delay(ok({ redriven: 1 } as T), 300);
      return delay(ok(undefined as T), 300);
    },
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    position: null,
  };
}

/** The first demo auction's id, for the detail examples. */
export const firstAuction = auctions[0]?.id ?? '';
