// ChangeHistory over changeHistory (tarol-svelte): labels from messages, names of ids, values, paging, states, axe.
import type { Page, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import type { HistoryRow } from '@clorat/tarol-svelte';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { de } from '@clorat/tarol-design';
import { batchLabels, changeEventId, changeFieldId, readableName } from '../src/lib/index.js';
import { expectAccessible } from './axe.js';
import History from './fixtures/History.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});

const item = '0196f000-0000-7000-8000-000000000001';
const owner = '0196f000-0000-7000-8000-0000000000aa';
const at = (m: number): string => `2026-12-01T10:${String(m).padStart(2, '0')}:00.5+00:00`;
const row = (
  m: number,
  event: string,
  field?: string,
  before: unknown = null,
  after: unknown = null,
  kind = 'Changed',
): HistoryRow => ({
  id: `${String(m)}-${field ?? ''}`,
  at: at(m),
  kind,
  actor: { kind: 'User', id: 'ada' },
  streamType: 'item',
  target: item,
  stream: item,
  event: `item.${event}`,
  ...(field === undefined ? {} : { field }),
  before,
  after,
});

const ok = <T>(value: T): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
});

function client(rows: HistoryRow[], fail = false) {
  const reads: ReadOptions[] = [];
  const c: TarolClient = {
    read<T>(_path: string, o?: ReadOptions) {
      reads.push(o ?? {});
      if (fail)
        return Promise.resolve({
          ok: false,
          status: 403,
          violation: { kind: 'error', code: 'Auth.Forbidden' },
          requestId: 'req-1',
        } as Result<T>);
      const q = o?.query ?? {};
      const limit = Number(q['limit']);
      const from = typeof q['after'] === 'string' ? Number(q['after']) : 0;
      const items = rows.slice(from, from + limit);
      const p: Page<HistoryRow> = { items, next: from + limit < rows.length ? String(from + limit) : null };
      return Promise.resolve(ok(p) as Result<T>);
    },
    change: () => Promise.resolve(ok(undefined) as never),
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: () => () => undefined,
    position: null,
  };
  return { client: c, reads };
}

// newest first, as the server sends them
const story: HistoryRow[] = [
  { ...row(4, 'retired'), actor: { kind: 'Service', id: 'importer', onBehalfOf: 'ada' } },
  row(3, 'moved', 'place', { hall: 'A', shelf: 2 }, { hall: 'B', shelf: 7 }),
  row(2, 'renamed', 'name', 'Lamp', 'Desk lamp'),
  row(1, 'opened', 'owner', null, owner, 'Created'),
  row(1, 'opened', 'name', null, 'Lamp', 'Created'),
  row(1, 'opened', 'kind', null, 'Light', 'Created'),
  row(1, 'opened', 'tags', null, ['new', 'cheap'], 'Created'),
  row(1, 'opened', 'due', null, '2026-12-24', 'Created'),
];

const messages = {
  'event.Item.Opened': 'Opened',
  'event.Item.Renamed': 'Renamed',
  'event.Item.Retired': 'Retired',
  'field.Item.name': 'Name',
  'field.Item.kind': 'Kind',
  'field.Item.owner': 'Owner',
  'enum.ItemKind.Light': 'Lighting',
};
const enums = { 'Item.kind': 'ItemKind' };
const items = (): string[] =>
  [...document.querySelectorAll('ol.t-history > li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());

describe('ChangeHistory', () => {
  it.each([
    ['en', 'Placed on a plan', 'another spot', 'Ground floor, First floor'],
    ['de', 'Auf einem Plan eingezeichnet', 'eine andere Stelle', 'Ground floor, First floor'],
  ])('says a place on a plan, and its sheets, in words: %s', async (locale, somewhere, moved, names) => {
    const place = { of: owner, kind: 'Room', sheet: item, x: 2500, y: 1000 };
    const sheet = (name: string) => ({ id: item, name, picture: { id: owner, width: 4, height: 3 } });
    const rows = [
      row(4, 'drawn', 'plan', { sheets: [] }, { sheets: [sheet('Ground floor'), sheet('First floor')] }),
      row(3, 'put', 'place', place, { ...place, x: 1 }),
      row(2, 'put', 'place', null, place),
      row(1, 'put', 'place', place, { ...place, of: item }),
    ];
    const label = (id: string) => Promise.resolve(id === item ? 'Room 12' : undefined);
    app = mount(History, {
      target: document.body,
      props: { client: client(rows).client, targets: [item], locale, label },
    });
    await expect.poll(() => items()[3]).toContain('Room 12');
    const [drawn, spot, put] = items();
    expect(drawn).toContain(names);
    expect(spot).toContain(moved);
    expect(put).toContain(somewhere);
    // no id and no number of a place
    expect(document.querySelector('ol.t-history')?.textContent).not.toMatch(/0196f000|2500|width/);
  });

  it('labels events, fields and enum values from the messages, and falls back to readable names', async () => {
    app = mount(History, {
      target: document.body,
      props: { client: client(story).client, targets: [item], messages, enums },
    });
    await expect.element(page.getByRole('list', { name: 'Change history' })).toBeInTheDocument();
    const [retired, moved, renamed, opened] = items();
    expect(retired).toContain('Retired');
    expect(retired).toContain('importer on behalf of ada');
    expect(renamed).toContain('Renamed');
    expect(renamed).toContain('Name: Lamp → to Desk lamp');
    expect(moved).toContain('moved'); // no message: the readable name
    expect(moved).toContain('place:'); // a record, key by key
    expect(moved).toMatch(/hall\s*A\s*shelf\s*2.*hall\s*B\s*shelf\s*7/);
    expect(opened).toContain('Opened');
    expect(opened).toContain('created');
    expect(opened).toContain('Kind: Lighting'); // enum.ItemKind.Light
    expect(opened).toContain('tags: new, cheap'); // a list, item by item
    expect(opened).toContain('due: Dec 24, 2026'); // a date in the locale
    expect(opened).not.toContain('→'); // a creation shows the values set
    expect(document.querySelectorAll('ol.t-history ul.t-history-items > li')).toHaveLength(2);
    expect(document.querySelector('time')?.getAttribute('datetime')).toBe(at(4));
    await expectAccessible();
  });

  it('writes dates and numbers in the locale given', async () => {
    const rows = [row(1, 'counted', 'count', 1200, 1500.5), row(0, 'opened', 'due', null, '2026-12-24', 'Created')];
    app = mount(History, {
      target: document.body,
      props: { client: client(rows).client, targets: [item], locale: 'de', messages: de },
    });
    await expect.poll(items).toHaveLength(2);
    expect(items()[0]).toContain('1.200 → zu 1.500,5');
    expect(items()[1]).toContain('24.12.2026');
    expect(items()[1]).toContain('angelegt');
  });

  it('names ids by an async label, each id asked once, and shows the target with showTarget', async () => {
    const asked: string[] = [];
    const label = (id: string): Promise<string | undefined> => {
      asked.push(id);
      return Promise.resolve(
        ({ [item]: 'Webshop/shop-api', [owner]: 'Team Blue', ada: 'Ada Lovelace' } as Record<string, string>)[id],
      );
    };
    app = mount(History, {
      target: document.body,
      props: { client: client(story).client, targets: [item], messages, label, showTarget: true },
    });
    await expect.poll(() => items()[3]).toContain('Owner: Team Blue');
    expect(items()[2]).toContain('Webshop/shop-api: Renamed');
    expect(items()[0]).toContain('importer on behalf of Ada Lovelace');
    expect(asked.filter((a) => a === item)).toHaveLength(1);
  });

  it('names the item of a list that an event is about, also when one save changed two', async () => {
    const asked: string[] = [];
    const rows: HistoryRow[] = [
      { ...row(3, 'part_moved', 'place', 'A', 'B'), item: owner },
      { ...row(2, 'field_relabelled', 'label', 'Weight', 'Mass'), id: '2-weight', item: 'weight' },
      { ...row(2, 'field_relabelled', 'label', 'Height', 'Size'), id: '2-height', item: 'height' },
      { ...row(1, 'field_defined', 'label', null, 'Height', 'Created'), item: 'height' },
      row(0, 'renamed', 'name', 'Lamp', 'Desk lamp'),
    ];
    app = mount(History, {
      target: document.body,
      props: {
        client: client(rows).client,
        targets: [item],
        messages: { ...messages, 'event.Item.FieldRelabelled': 'Field relabelled' },
        // an id is named as everywhere; a key is what the event says and no id to ask for
        label: (id: string) => {
          asked.push(id);
          return { [item]: 'Lamps', [owner]: 'Cable' }[id];
        },
        showTarget: true,
      },
    });
    await expect.poll(() => items()[0]).toContain('Lamps · Cable: part moved');
    expect(items()[1]).toContain('Lamps · weight: Field relabelled label: Weight → to Mass');
    expect(items()[2]).toContain('Lamps · height: Field relabelled label: Height → to Size');
    expect(items()[3]).toContain('Lamps · height: field defined created');
    expect(items()[4]).toContain('Lamps: Renamed');
    expect(asked).not.toContain('height');
    await expectAccessible();
  });

  it('shows the key of an item as it is, also when somebody is called like it', async () => {
    const rows: HistoryRow[] = [{ ...row(1, 'field_retired'), item: 'ada' }];
    const label = (id: string) => (id === 'ada' ? 'Ada Lovelace' : undefined);
    const props = { client: client(rows).client, targets: [item], messages, label };
    app = mount(History, { target: document.body, props });
    await expect.poll(() => items()[0]).toContain('Ada Lovelace');
    expect(items()[0]).toContain('ada: field retired');
    await unmount(app);
    document.body.innerHTML = '';
    app = mount(History, { target: document.body, props: { ...props, custom: true } });
    await expect.element(page.getByTestId('custom')).toHaveTextContent('field retired: 0 ada');
  });

  it('starts with the item without showTarget, gives it to a snippet, and breaks a long one', async () => {
    await page.viewport(320, 600);
    const long = 'k'.repeat(200);
    const rows: HistoryRow[] = [{ ...row(1, 'field_retired'), item: long }, row(0, 'renamed', 'name', 'a', 'b')];
    const props = { client: client(rows).client, targets: [item], messages };
    app = mount(History, { target: document.body, props });
    await expect.poll(() => items()[0]).toContain(`${long}: field retired`);
    expect(items()[1]).toMatch(/ada ?Renamed/);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
    await unmount(app);
    document.body.innerHTML = '';
    app = mount(History, { target: document.body, props: { ...props, custom: true } });
    await expect
      .poll(() => [...document.querySelectorAll('[data-testid=custom]')].map((e) => e.textContent))
      .toEqual([`field retired: 0 ${long}`, 'Renamed: 1']);
  });

  it('batches labels asked in one tick into one call', async () => {
    const calls: (readonly string[])[] = [];
    const label = batchLabels((ids) => {
      calls.push(ids);
      return Promise.resolve(new Map(ids.map((id) => [id, id.toUpperCase()])));
    });
    expect(await Promise.all([label('a'), label('b'), label('a')])).toEqual(['A', 'B', 'A']);
    expect(await label('c')).toBe('C');
    expect(calls).toEqual([['a', 'b'], ['c']]);
  });

  it('shows a value the server withheld as withheld, not as empty', async () => {
    const rows = [
      { ...row(1, 'renamed', 'firstName', null, null), withheld: ['before', 'after'] },
      row(0, 'noted', 'note', 'x', null),
    ];
    app = mount(History, { target: document.body, props: { client: client(rows).client, targets: [item] } });
    await expect.poll(items).toHaveLength(2);
    expect(items()[0]).toContain('first name: withheld → to withheld');
    expect(items()[1]).toContain('note: x → to —'); // a plain null is no value
    await expectAccessible();
  });

  it('appends older changes with Load more', async () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      row(50 - i, 'renamed', 'name', `n${String(i + 1)}`, `n${String(i)}`),
    );
    const c = client(many);
    app = mount(History, { target: document.body, props: { client: c.client, targets: [item], limit: 2 } });
    await expect.poll(items).toHaveLength(1); // the second row of the page waits: the request has more (same chunk, older)
    const more = page.getByRole('button', { name: 'Load more' });
    await more.click();
    await expect.poll(items).toHaveLength(3);
    await more.click();
    await expect.poll(items).toHaveLength(5);
    await expect.element(more).not.toBeInTheDocument();
    expect(c.reads.map((r) => r.query?.['after'])).toEqual([undefined, '2', '4']);
  });

  it('keeps the focus on Load more while the next page is read', async () => {
    const c = client(Array.from({ length: 6 }, (_, i) => row(50 - i, 'renamed', 'name', 'a', String(i))));
    let answer: (() => void) | undefined;
    const slow: TarolClient = {
      ...c.client,
      read: async <T>(path: string, o?: ReadOptions) => {
        if (o?.query?.['after'] === '2') await new Promise<void>((resolve) => (answer = resolve));
        return c.client.read<T>(path, o);
      },
    };
    app = mount(History, { target: document.body, props: { client: slow, targets: [item], limit: 2 } });
    const more = page.getByRole('button', { name: 'Load more' });
    await expect.element(more).toBeInTheDocument();
    more.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => answer).toBeDefined();
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
    expect(document.activeElement).toBe(more.element());
    answer?.();
    await expect.poll(items).toHaveLength(3);
    expect(document.activeElement).toBe(more.element());
  });

  it('keeps Load more while there are older rows, also when a page holds nothing to show', async () => {
    // a page of refused calls: they are no changes, and the changes are behind them
    const refused = Array.from({ length: 4 }, (_, i) => row(50 - i, 'x', undefined, null, null, 'Denied'));
    const c = client([...refused, row(2, 'renamed', 'name', 'a', 'b')]);
    app = mount(History, { target: document.body, props: { client: c.client, targets: [item], limit: 2 } });
    const more = page.getByRole('button', { name: 'Load more' });
    await expect.element(more).toBeInTheDocument();
    await expect.element(page.getByText('No changes yet.')).not.toBeInTheDocument(); // nobody knows that yet
    await more.click();
    await expect.poll(() => c.reads.length).toBe(2);
    await more.click();
    await expect.poll(items).toHaveLength(1);
    await expect.element(more).not.toBeInTheDocument();
  });

  it('shows a failure as an alert with the reference, and an empty history as empty', async () => {
    app = mount(History, { target: document.body, props: { client: client([], true).client, targets: [item] } });
    const alert = page.getByRole('alert');
    await expect.element(alert).toBeInTheDocument();
    expect(alert.element().textContent).toContain('req-1');
    await expectAccessible();
    await unmount(app);
    document.body.innerHTML = '';
    app = mount(History, { target: document.body, props: { client: client([]).client, targets: [item] } });
    await expect.element(page.getByText('No changes yet.')).toBeInTheDocument();
  });

  it('keeps still over an empty change log that is behind, and says so instead of that there are no changes', async () => {
    vi.useFakeTimers();
    try {
      const { client: c } = client([]);
      const state = { behind: true };
      const slow: TarolClient = {
        ...c,
        async read<T>(path: string, o?: ReadOptions) {
          await new Promise((answer) => setTimeout(answer, 600));
          return { ...(await c.read<T>(path, o)), stale: state.behind } as Result<T>;
        },
      };
      app = mount(History, { target: document.body, props: { client: slow, targets: [item] } });
      flushSync();
      const now = () => document.querySelector('.t-query')?.textContent.trim();
      expect(now()).toBe('Loading…');
      const seen = new Set<string | undefined>();
      await vi.advanceTimersByTimeAsync(600);
      const line = document.querySelector('.t-query [role=status]');
      for (let ms = 0; ms < 10_000; ms += 100) {
        seen.add(now());
        await vi.advanceTimersByTimeAsync(100);
      }
      expect([...seen]).toEqual(['Updating…']);
      expect(document.querySelector('.t-query [role=status]')).toBe(line); // not read out again each time
      state.behind = false;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(now()).toBe('No changes yet.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a snippet render a change', async () => {
    app = mount(History, {
      target: document.body,
      props: { client: client(story).client, targets: [item], messages, custom: true },
    });
    flushSync();
    await expect
      .poll(() => [...document.querySelectorAll('[data-testid=custom]')].map((e) => e.textContent))
      .toEqual(['Retired: 0', 'moved: 1', 'Renamed: 1', 'Opened: 5']);
  });
});

describe('message ids', () => {
  it('are the alias in PascalCase; an entity event names its entity as the fields owner', () => {
    expect(changeEventId({ event: 'rental.marked_overdue', streamType: 'rental' })).toBe('event.Rental.MarkedOverdue');
    expect(changeEventId({ event: 'rental.damage.reported', streamType: 'rental' })).toBe(
      'event.Rental.Damage.Reported',
    );
    expect(changeFieldId({ event: 'rental.damage.reported', streamType: 'rental' }, 'kind')).toBe('field.Damage.kind');
    expect(changeFieldId({ event: 'software_system.planned', streamType: 'software_system' }, 'owner')).toBe(
      'field.SoftwareSystem.owner',
    );
    expect(readableName('amountDue')).toBe('amount due');
    expect(readableName('marked_overdue')).toBe('marked overdue');
  });
});
