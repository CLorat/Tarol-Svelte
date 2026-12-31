// The depot of fixtures/Depots.svelte on a server in memory: a change that names an older version is refused.
import type { ChangeOptions, ChangeRequest, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';

const ok = <T>(value: T, version?: number): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
  ...(version === undefined ? {} : { version }),
});

export function depotsClient() {
  const sent: { path: string; body: unknown; version: number | undefined }[] = [];
  const reads: string[] = [];
  const listeners = new Set<(r: ChangeRequest) => void>();
  let version = 1;
  let depot: Record<string, unknown> = {
    id: 'd1',
    state: 'Open',
    name: 'North',
    size: 4,
    heated: false,
    kind: 'Cold',
    opened: '2026-01-02',
    code: 'N-1',
    manager: 'p1',
    partners: ['p1'],
    address: { street: 'Quay 1', city: 'Hamburg' },
    docks: [{ label: 'A', free: true }],
    days: ['Monday'],
    notes: ['new roof'],
  };
  /** Somebody saves these values: the next read has them, with a newer version. */
  const save = (values: Record<string, unknown>): void => {
    depot = { ...depot, ...values };
    version++;
  };
  const states: Record<string, string> = { close: 'Closed', reopen: 'Open' };
  const client: TarolClient = {
    read<T>(path: string, o?: ReadOptions) {
      reads.push(path);
      void o;
      const page = (items: unknown[]) => ok({ items, next: null, total: items.length });
      const people = ['Ada', 'Ben', 'Cleo'].map((name, i) => ({ id: `p${String(i + 1)}`, name }));
      return Promise.resolve(
        (path === '/people' ? page(people) : path === '/depots' ? page([depot]) : ok(depot, version)) as Result<T>,
      );
    },
    change<T>(r: ChangeRequest, o?: ChangeOptions) {
      sent.push({ path: r.path, body: r.body, version: o?.expectedVersion });
      if (o?.expectedVersion !== undefined && o.expectedVersion !== version)
        return Promise.resolve<Result<T>>({
          ok: false,
          status: 409,
          violation: { kind: 'error', code: 'Stream.VersionConflict' },
        });
      const what = r.path.split('/')[3] ?? '';
      save(states[what] ? { state: states[what] } : what === 'change' ? (r.body as Record<string, unknown>) : {});
      for (const l of listeners) l(r);
      return Promise.resolve(ok({ id: 'd1', version }) as Result<T>);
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
  return { client, sent, reads, save, depot: () => depot };
}
