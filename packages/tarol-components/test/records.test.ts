// Records in the default screens (S-6, S-7, S-12), the findings page (S-10) and the navigation's group headings (S-8),
// over a small hand-written model (fixtures/Trailers.svelte) and a client double.
import type { ChangeOptions, ChangeRequest, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import type { PushClient, PushedMessage } from '@clorat/tarol-client/push';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import type { Finding } from '../src/lib/index.js';
import Trailers from './fixtures/Trailers.svelte';

let app: ReturnType<typeof mount> | undefined;
// wide enough for the navigation beside the page; the phone's site menu is shell.test.ts's
beforeEach(() => page.viewport(1024, 768));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

const ok = <T>(value: T, version?: number): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
  ...(version === undefined ? {} : { version }),
});

function client() {
  const changes: ChangeRequest[] = [];
  // the version each change names, and the trailer's own: a change based on an older one is refused
  const versions: (number | undefined)[] = [];
  let trailer = { version: 1, door: 'Roller', notes: ['new tyres'], labels: ['front', 'cooled'] };
  const reads: { path: string; query: Readonly<Record<string, unknown>>; readAfter?: string | undefined }[] = [];
  const probes = [
    { id: 'p1', name: 'PT-100' },
    { id: 'p2', name: 'Door switch', trailer: 't1' },
  ];
  const findings: Finding[] = [
    {
      code: 'trailer-open',
      severity: 'Error',
      aggregate: 'Trailer',
      id: 't1',
      values: { name: 'T-17', since: '2026-12-06T08:20:00Z' },
    },
    { code: 'probe-old', severity: 'Warning', aggregate: 'Depot', id: 'd1', values: {} },
  ];
  const c: TarolClient = {
    read<T>(path: string, o?: ReadOptions) {
      const query = o?.query ?? {};
      reads.push({ path, query, readAfter: o?.readAfter ?? undefined });
      const pageOf = (items: unknown[]) => ok({ items, next: null }) as Result<T>;
      // as Tarol-Net answers: `limit` rows, and with `count` the total of the filter
      const pageOfLimited = (items: unknown[]) =>
        ok({
          items: items.slice(0, typeof query['limit'] === 'number' ? query['limit'] : 200),
          next: null,
          ...(query['count'] === true ? { total: items.length } : {}),
        }) as Result<T>;
      if (path === '/trailers')
        return Promise.resolve(
          pageOf([{ id: 't1', name: 'T-17', policies: [{ kind: 'Air', minimum: 2, probe: 'p1' }] }]),
        );
      if (path === '/probe-types') return Promise.resolve(pageOf(probes));
      if (path === '/probes') {
        const all = [
          { id: 'q1', serial: 'S-1', trailer: 't1', home: 't1', spare: false },
          { id: 'q2', serial: 'S-2', trailer: 't1', home: 't9', spare: true },
          { id: 'q3', serial: 'S-3', trailer: 't9', home: 't1', spare: true },
        ];
        const trailers = query['trailer'];
        const homes = query['home'];
        return Promise.resolve(
          pageOf(
            all.filter(
              (p) =>
                (!Array.isArray(trailers) || trailers.includes(p.trailer)) &&
                (!Array.isArray(homes) || homes.includes(p.home)) &&
                (query['spare'] === undefined || p.spare === query['spare']),
            ),
          ),
        );
      }
      if (path === '/findings') {
        const codes = query['code'];
        const severities = query['severity'];
        return Promise.resolve(
          pageOfLimited(
            findings.filter(
              (f) =>
                (!Array.isArray(codes) || codes.includes(f.code)) &&
                (!Array.isArray(severities) || severities.includes(f.severity)),
            ),
          ),
        );
      }
      if (path === '/trailers/t1')
        return Promise.resolve(
          ok(
            {
              id: 't1',
              name: 'T-17',
              probe: 'p2',
              door: trailer.door,
              notes: trailer.notes,
              policies: [
                { kind: 'Air', minimum: 2, probe: 'p1' },
                { kind: 'Door', minimum: 0, probe: 'p2' },
              ],
              compartments: [
                { probe: 'p1', minimum: 2, suggested: 4, outdated: true, labels: trailer.labels },
                { probe: 'p2', minimum: 0, suggested: null, outdated: false, labels: [] },
              ],
            },
            trailer.version,
          ) as Result<T>,
        );
      return Promise.resolve(ok({ id: 'p1', name: 'PT-100' }) as Result<T>);
    },
    change<T>(r: ChangeRequest, o?: ChangeOptions) {
      changes.push(r);
      versions.push(o?.expectedVersion);
      if (o?.expectedVersion !== undefined && o.expectedVersion !== trailer.version)
        return Promise.resolve<Result<T>>({
          ok: false,
          status: 409,
          violation: { kind: 'error', code: 'Stream.VersionConflict' },
        });
      return Promise.resolve(ok({ id: 't2', version: 1 }) as Result<T>);
    },
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: () => () => undefined,
    position: null,
  };
  const others = () => (trailer = { version: 2, door: 'Swing', notes: ['sold'], labels: ['rear'] });
  return { client: c, changes, versions, others, reads, findings };
}

/** A push connection the test drives: `emit` delivers a message to the topic's handlers, `reconnect` as after a drop. */
function fakePush() {
  const handlers = new Map<string, Set<(m: PushedMessage) => void>>();
  const reconnects = new Set<() => void>();
  const push: PushClient = {
    subscribe: (topic: string, keyOrHandler: string | ((m: PushedMessage) => void)) => {
      if (typeof keyOrHandler === 'string') throw new TypeError('no keyed topic here');
      const set = handlers.get(topic) ?? new Set();
      handlers.set(topic, set);
      set.add(keyOrHandler);
      return () => set.delete(keyOrHandler);
    },
    publish: () => Promise.resolve(null),
    onReconnect: (l) => {
      reconnects.add(l);
      return () => reconnects.delete(l);
    },
    onState: () => () => undefined,
    state: 'connected',
    close: () => undefined,
  };
  return {
    push,
    handlers,
    emit(topic: string, position: string | null): void {
      for (const h of handlers.get(topic) ?? [])
        h({ topic, id: '1', version: 1, subject: null, time: '', sender: 'fleet', data: {}, position });
    },
    reconnect(): void {
      for (const l of reconnects) l();
    },
  };
}

function render(
  c: TarolClient,
  hash: string,
  findings = false,
  navGroups = false,
  extra?: Finding[],
  push?: PushClient,
  live?: string,
  labelRef = false,
): void {
  location.hash = hash;
  app = mount(Trailers, {
    target: document.body,
    props: { client: c, findings, navGroups, extra, push, live, labelRef },
  });
  flushSync();
}

describe('records', () => {
  it("shows a list of records on a detail as a table: the members' labels, enum texts, references by name and link", async () => {
    render(client().client, '#/trailers/t1');
    const table = page.getByRole('table', { name: 'Policies' });
    await expect.element(table.getByRole('columnheader', { name: 'Sensor type' })).toBeInTheDocument();
    await expect.element(table.getByRole('columnheader', { name: 'Lowest' })).toBeInTheDocument();
    await expect.element(table.getByRole('cell', { name: 'Air temperature' })).toBeInTheDocument();
    await expect.element(table.getByRole('link', { name: 'PT-100' })).toHaveAttribute('href', '#/probe-types/p1');
    await expect.element(table.getByRole('link', { name: 'Door switch' })).toBeInTheDocument();
    await expectAccessible();
  });

  it('scrolls a wide table of records on a phone, not the page', async () => {
    await page.viewport(390, 844);
    render(client().client, '#/trailers/t1');
    const table = page.getByRole('table', { name: 'Compartments' });
    await expect.element(table).toBeInTheDocument();
    expect(document.documentElement.scrollWidth).toBe(390);
    const scroller = table.element().parentElement;
    expect(scroller?.scrollWidth).toBeGreaterThan(scroller?.clientWidth ?? 0);
  });

  it('names a reference inside the records of a list column, as a detail does', async () => {
    render(client().client, '#/trailers');
    await expect
      .element(page.getByRole('gridcell', { name: 'Sensor type: Air temperature; Lowest: 2; Probe: PT-100' }))
      .toBeInTheDocument();
  });

  it('edits a list of records in the default form: a row per entry, add and remove, and sends them', async () => {
    const c = client();
    render(c.client, '#/trailers');
    await page.getByRole('button', { name: 'Define trailer' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('T-18');
    const policies = page.getByRole('group', { name: 'Policies' });
    await policies.getByRole('button', { name: 'Add' }).click();
    await policies.getByRole('button', { name: 'Add' }).click();
    await expect.element(policies.getByRole('group', { name: 'Entry 2' })).toBeInTheDocument();
    const first = policies.getByRole('group', { name: 'Entry 1' });
    await first.getByRole('combobox', { name: /^Sensor type/ }).selectOptions('Air temperature');
    await first.getByRole('spinbutton', { name: /^Lowest/ }).fill('3');
    await first.getByRole('combobox', { name: /^Probe/ }).fill('PT');
    await page.getByRole('option', { name: 'PT-100' }).click();
    await policies.getByRole('group', { name: 'Entry 2' }).getByRole('button', { name: 'Remove' }).click();
    expect(policies.getByRole('group', { name: 'Entry 2' }).elements()).toHaveLength(0);
    await expectAccessible();
    await page.getByRole('dialog').getByRole('button', { name: 'Define trailer' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]?.body).toEqual({
      name: 'T-18',
      policies: [{ kind: 'Air', minimum: 3, probe: 'p1' }],
      spares: [],
      cooled: false,
    });
  });

  it('shows a row of a list once when it moved between two pages', async () => {
    const c = client();
    const read = c.client.read.bind(c.client);
    c.client.read = <T>(path: string, o?: ReadOptions) =>
      path !== '/probes'
        ? read<T>(path, o)
        : Promise.resolve(
            ok(
              o?.query?.['after'] === undefined
                ? {
                    items: [
                      { id: 'q1', serial: 'S-1' },
                      { id: 'q2', serial: 'S-2' },
                    ],
                    next: 'c1',
                  }
                : {
                    items: [
                      { id: 'q3', serial: 'S-3' },
                      { id: 'q1', serial: 'S-9' },
                    ],
                    next: null,
                  },
            ) as Result<T>,
          );
    render(c.client, '#/probes');
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect.element(page.getByRole('gridcell', { name: 'S-3' })).toBeInTheDocument();
    expect(
      page
        .getByRole('gridcell', { name: /^S-/ })
        .elements()
        .map((e) => e.textContent.trim()),
    ).toEqual(['S-9', 'S-2', 'S-3']);
  });

  it('leaves two rows of one page with the same id to the table, which refuses them', async () => {
    const c = client();
    const read = c.client.read.bind(c.client);
    c.client.read = <T>(path: string, o?: ReadOptions) =>
      path !== '/probes'
        ? read<T>(path, o)
        : Promise.resolve(
            ok({
              items: [
                { id: 'q1', serial: 'S-1' },
                { id: 'q1', serial: 'S-2' },
              ],
              next: null,
            }) as Result<T>,
          );
    const errors: string[] = [];
    const onError = (e: ErrorEvent): void => {
      errors.push(e.message);
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('error', onError, { capture: true });
    try {
      render(c.client, '#/probes');
      await expect.poll(() => errors.join()).toContain('each_key_duplicate');
    } finally {
      window.removeEventListener('error', onError, { capture: true });
    }
  });

  it("offers a command on the rows that ask for it, with the row's values filled in and its values as the choice", async () => {
    const c = client();
    render(c.client, '#/trailers/t1');
    const table = page.getByRole('table', { name: 'Compartments' });
    await expect.element(table.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    // only the outdated row offers it, and the command leaves the detail's menu
    expect(table.getByRole('button', { name: 'Adjust' }).elements()).toHaveLength(1);
    await page.getByRole('button', { name: 'Actions' }).click();
    await expect.element(page.getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
    expect(page.getByRole('menuitem', { name: 'Adjust' }).elements()).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    await expectAccessible();
    await table.getByRole('button', { name: 'Adjust' }).click();
    const dialog = page.getByRole('dialog', { name: 'Adjust' });
    // the probe and the list of labels come from the row and aren't asked for; the lowest is one of the row's two values
    expect(dialog.getByRole('combobox', { name: /^Probe/ }).elements()).toHaveLength(0);
    const choice = dialog.getByRole('radiogroup', { name: /New lowest/ });
    await expect.element(choice.getByRole('radio', { name: 'Lowest: 2' })).not.toBeChecked();
    await choice.getByRole('radio', { name: 'Suggested: 4' }).click();
    await expectAccessible();
    await dialog.getByRole('button', { name: 'Adjust' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]).toMatchObject({
      path: '/trailers/t1/compartments',
      body: { probe: 'p1', minimum: 4, labels: ['front', 'cooled'] },
    });
  });

  it("refuses a row's command again after somebody else's change, until it is opened on the newer row", async () => {
    const c = client();
    render(c.client, '#/trailers/t1');
    const open = page.getByRole('table', { name: 'Compartments' }).getByRole('button', { name: 'Adjust' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Adjust' });
    await dialog.getByRole('radio', { name: 'Suggested: 4' }).click();
    c.others();
    const save = dialog.getByRole('button', { name: 'Adjust' });
    await save.click();
    await expect.element(dialog.getByText(/^Someone else changed this/)).toBeInTheDocument();
    // the page behind it has read the newer row, the dialog still holds the old one
    await expect.element(page.getByText('Swing')).toBeInTheDocument();
    await save.click();
    await expect.poll(() => c.versions).toEqual([1, 1]);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await open.click();
    await dialog.getByRole('radio', { name: 'Suggested: 4' }).click();
    await save.click();
    await expect.poll(() => c.versions).toEqual([1, 1, 2]);
    expect(c.changes.at(-1)?.body).toMatchObject({ labels: ['rear'] });
    await expect.poll(() => page.getByRole('dialog', { name: 'Adjust' }).query()).toBeNull();
  });

  it("refuses a row's command when the page behind it has read somebody else's change meanwhile", async () => {
    const c = client();
    render(c.client, '#/trailers/t1');
    const open = page.getByRole('table', { name: 'Compartments' }).getByRole('button', { name: 'Adjust' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Adjust' });
    await dialog.getByRole('radio', { name: 'Suggested: 4' }).click();
    c.others();
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText('Swing')).toBeInTheDocument();
    // the form has the values of the old row, so it says so: the newer version would overwrite the change without a word
    const save = dialog.getByRole('button', { name: 'Adjust' });
    await save.click();
    await expect.poll(() => c.versions).toEqual([1]);
    expect(c.changes[0]?.body).toMatchObject({ labels: ['front', 'cooled'] });
    await expect.element(dialog.getByText(/^Someone else changed this/)).toBeInTheDocument();
    // opened again, it starts from the newer row
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await open.click();
    await dialog.getByRole('radio', { name: 'Suggested: 4' }).click();
    await save.click();
    await expect.poll(() => c.versions).toEqual([1, 2]);
    expect(c.changes.at(-1)?.body).toMatchObject({ labels: ['rear'] });
    await expect.poll(() => page.getByRole('dialog', { name: 'Adjust' }).query()).toBeNull();
  });

  it('says of a command refused because a list is being built only what is true: it is not sent again', async () => {
    const c = client();
    const building: TarolClient = {
      ...c.client,
      change: (r) => {
        c.changes.push(r);
        const violation = { kind: 'error', code: 'Projection.Building' } as const;
        return Promise.resolve({ ok: false, status: 503, violation });
      },
    };
    render(building, '#/trailers/t1');
    await page.getByRole('table', { name: 'Compartments' }).getByRole('button', { name: 'Adjust' }).click();
    const dialog = page.getByRole('dialog', { name: 'Adjust' });
    await dialog.getByRole('radio', { name: 'Suggested: 4' }).click();
    await dialog.getByRole('button', { name: 'Adjust' }).click();
    await expect
      .element(dialog.getByRole('alert'))
      .toHaveTextContent('The list is being rebuilt. This takes a moment.');
    expect(c.changes).toHaveLength(1);
  });

  it("checks a record member's client rule at its row", async () => {
    const c = client();
    render(c.client, '#/trailers');
    await page.getByRole('button', { name: 'Define trailer' }).click();
    const policies = page.getByRole('group', { name: 'Policies' });
    await policies.getByRole('button', { name: 'Add' }).click();
    await policies.getByRole('spinbutton', { name: /^Lowest/ }).fill('99');
    await userEvent.tab();
    await expect.element(policies.getByText('Enter a value between 0 and 50.')).toBeInTheDocument();
  });
});

describe('tabs and related lists', () => {
  it("shows a list's tabs, each with its fixed values instead of their filter", async () => {
    const c = client();
    render(c.client, '#/probes');
    const tabs = page.getByRole('tablist', { name: 'Probes' });
    await expect.element(tabs.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(page.getByRole('gridcell', { name: 'S-3' })).toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Spare' })).toBeInTheDocument();
    await tabs.getByRole('tab', { name: 'Spare probes' }).click();
    await expect.element(page.getByRole('gridcell', { name: 'S-1' })).not.toBeInTheDocument();
    await expect.element(page.getByRole('gridcell', { name: 'S-2' })).toBeInTheDocument();
    expect(page.getByRole('button', { name: 'Spare' }).elements()).toHaveLength(0);
    expect(c.reads.some((r) => r.path === '/probes' && r.query['spare'] === true)).toBe(true);
    await expectAccessible();
  });

  it('lists the rows that refer to a detail below its fields, only those the roles may read', async () => {
    const c = client();
    render(c.client, '#/trailers/t1');
    const section = page.getByRole('region', { name: 'Probes on this trailer' });
    await expect
      .element(section.getByRole('heading', { level: 2, name: 'Probes on this trailer' }))
      .toBeInTheDocument();
    await expect.element(section.getByText('S-2')).toBeInTheDocument();
    expect(section.getByText('S-3').elements()).toHaveLength(0);
    expect(c.reads.some((r) => r.path === '/probes' && JSON.stringify(r.query['trailer']) === '["t1"]')).toBe(true);
    expect(page.getByRole('region', { name: 'Audits' }).elements()).toHaveLength(0);
    await expectAccessible();
  });

  it('shows two related lists of one list, each by its own column (Tarol Atlas 15)', async () => {
    const c = client();
    render(c.client, '#/trailers/t1');
    const on = page.getByRole('region', { name: 'Probes on this trailer' });
    const based = page.getByRole('region', { name: 'Probes based here' });
    await expect.element(based.getByText('S-3')).toBeInTheDocument();
    await expect.element(on.getByText('S-2')).toBeInTheDocument();
    expect(based.getByText('S-2').elements()).toHaveLength(0);
    expect(on.getByText('S-3').elements()).toHaveLength(0);
    await expect.element(page.getByRole('table', { name: 'Policies' })).toBeInTheDocument();
    expect(c.reads.some((r) => r.path === '/probes' && JSON.stringify(r.query['home']) === '["t1"]')).toBe(true);
  });

  it('leaves out the column a related list is fixed by (Tarol Atlas 19)', async () => {
    render(client().client, '#/trailers/t1');
    const on = page.getByRole('region', { name: 'Probes on this trailer' });
    const based = page.getByRole('region', { name: 'Probes based here' });
    await expect.element(on.getByRole('columnheader', { name: 'Home' })).toBeInTheDocument();
    await expect.element(based.getByRole('columnheader', { name: 'On trailer' })).toBeInTheDocument();
    expect(on.getByRole('columnheader', { name: 'On trailer' }).elements()).toHaveLength(0);
    expect(based.getByRole('columnheader', { name: 'Home' }).elements()).toHaveLength(0);
    // the list's own page shows every column
    location.hash = '#/probes';
    await expect.element(page.getByRole('columnheader', { name: 'On trailer' })).toBeInTheDocument();
    await expect.element(page.getByRole('columnheader', { name: 'Home' })).toBeInTheDocument();
  });
});

describe('links', () => {
  // not in the browser's blue, which no theme changes
  it.each([
    ['a list', '#/trailers', 'T-17'],
    ["a detail's value", '#/trailers/t1', 'Door switch'],
    ["a record's row", '#/trailers/t1', 'PT-100'],
    ['a finding', '#/attention', /the door is open since/],
  ])('are in the accent colour: %s', async (_, hash, name) => {
    render(client().client, hash, true);
    const link = page.getByRole('main').getByRole('link', { name }).first();
    await expect.element(link).toBeInTheDocument();
    const probe = document.createElement('span');
    probe.style.color = 'var(--t-color-accent)';
    link.element().after(probe);
    expect(getComputedStyle(link.element()).color).toBe(getComputedStyle(probe).color);
  });
});

describe('navigation and findings', () => {
  it("heads a navigation group with its text from the messages, in the model's case", async () => {
    render(client().client, '#/trailers');
    await expect.element(page.getByRole('list', { name: 'Fleet assets' })).toBeInTheDocument();
    const heading = page.getByText('Fleet assets').element();
    expect(getComputedStyle(heading).textTransform).toBe('none');
    const link = page.getByRole('link', { name: 'Probe types' }).element();
    const accent = getComputedStyle(link).getPropertyValue('--t-color-accent').trim();
    expect(accent).not.toBe('');
    const probe = document.createElement('span');
    probe.style.color = accent;
    link.after(probe);
    expect(getComputedStyle(link).color).toBe(getComputedStyle(probe).color);
  });

  it("puts the app's own entries into a navigation group, after its screens (Tarol Atlas 17)", async () => {
    render(client().client, '#/trailers', false, true);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    const assets = nav.getByRole('list', { name: 'Fleet assets' });
    await expect.element(assets.getByRole('link', { name: 'Depots' })).toBeInTheDocument();
    expect(
      assets
        .getByRole('link')
        .elements()
        .map((a) => a.textContent.trim()),
    ).toEqual(['Trailers', 'Trailer kinds', 'Probe types', 'Depots']);
    // a group no screen of the roles is in: the app's entries alone, after the model's groups
    const reports = nav.getByRole('list', { name: 'Reports' });
    await expect.element(reports.getByRole('link', { name: 'Monthly report' })).toBeInTheDocument();
    const lists = [...nav.element().querySelectorAll('ul[aria-labelledby]')].map((u) =>
      u.getAttribute('aria-labelledby'),
    );
    expect(lists).toHaveLength(2);
    await expectAccessible();
  });

  it("marks only the screen shown as current, also below another screen's route", async () => {
    render(client().client, '#/trailers/kinds');
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: 'Trailer kinds' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Trailers' }).element().getAttribute('aria-current')).toBeNull();
    location.hash = '#/trailers/t1';
    await expect.element(nav.getByRole('link', { name: 'Trailers' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Trailer kinds' }).element().getAttribute('aria-current')).toBeNull();
  });

  it('lists the findings with their messages, values and links, and counts what needs someone now', async () => {
    const c = client();
    render(c.client, '#/attention', true);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: /Needs attention/ })).toHaveAttribute('aria-current', 'page');
    // the backend's total of the count's filter, though one row is read
    await expect.element(nav.getByRole('status')).toHaveTextContent('2');
    const since = new Date('2026-12-06T08:20:00Z').toLocaleString(undefined, {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    await expect
      .element(page.getByRole('link', { name: `T-17: the door is open since ${since}.` }))
      .toHaveAttribute('href', '#/trailers/t1');
    // no screen shows a depot: the finding is text, by its code when the texts lack its message
    await expect.element(page.getByText('probe-old')).toBeInTheDocument();
    expect(page.getByRole('link', { name: 'probe-old' }).elements()).toHaveLength(0);
    await expect.element(page.getByText('Error', { exact: true })).toBeInTheDocument();
    await expect.element(page.getByText('Warning', { exact: true })).toBeInTheDocument();
    expect(
      c.reads.some(
        (r) =>
          r.path === '/findings' &&
          JSON.stringify(r.query) === '{"severity":["Error","Warning"],"count":true,"limit":1}',
      ),
    ).toBe(true);
    await expectAccessible();
  });

  it('reads the page and the count again when the push topic says the findings changed, after its position (N-10)', async () => {
    const c = client();
    const p = fakePush();
    render(c.client, '#/attention', true, false, undefined, p.push, 'fleet.findings-changed');
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('status')).toHaveTextContent('2');
    expect(p.handlers.get('fleet.findings-changed')?.size).toBe(2); // the count and the page
    c.findings.push({
      code: 'trailer-open',
      severity: 'Error',
      aggregate: 'Trailer',
      id: 't2',
      values: { name: 'T-18' },
    });
    const before = c.reads.length;

    p.emit('fleet.findings-changed', '42.7');

    await expect.element(nav.getByRole('status')).toHaveTextContent('3');
    await expect.poll(() => document.querySelectorAll('.t-findings li').length).toBe(3);
    const again = c.reads.slice(before).filter((r) => r.path === '/findings');
    expect(again).toHaveLength(2);
    expect(again.every((r) => r.readAfter === '42.7')).toBe(true);
    // after a reconnect (messages may be lost meanwhile) both read again
    p.reconnect();
    await expect.poll(() => c.reads.slice(before).filter((r) => r.path === '/findings').length).toBe(4);
    await expectAccessible();
  });

  it('subscribes nothing without `live`, and a timer of 0 reads only once', async () => {
    const c = client();
    const p = fakePush();
    render(c.client, '#/attention', true, false, undefined, p.push);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('status')).toHaveTextContent('2');
    expect(p.handlers.size).toBe(0);
    const before = c.reads.filter((r) => r.path === '/findings').length;
    p.emit('fleet.findings-changed', '42.7');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(c.reads.filter((r) => r.path === '/findings')).toHaveLength(before);
  });

  it("merges the app's own findings into the page in the backend's order and counts them (Tarol Atlas 18)", async () => {
    const extra: Finding[] = [
      { code: 'note', severity: 'Info', aggregate: 'Trailer', id: 't1', values: {} },
      { code: 'certificate-expired', severity: 'Error', aggregate: 'Depot', id: 'd2', values: { name: 'api.example' } },
    ];
    render(client().client, '#/attention', true, false, extra);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    // the backend's two (errors and warnings) and the app's error; the info is not counted
    await expect.element(nav.getByRole('status')).toHaveTextContent('3');
    await expect.element(page.getByText('The certificate api.example expired.')).toBeInTheDocument();
    await expect.element(page.getByText('probe-old')).toBeInTheDocument();
    const items = [...document.querySelectorAll('.t-findings li')].map((li) => li.getAttribute('data-severity'));
    expect(items).toEqual(['Error', 'Error', 'Warning', 'Info']);
    expect(document.querySelector('.t-findings li')?.textContent).toContain('The certificate api.example expired.');
    await expectAccessible();
  });
});

describe("the model's commands on a page of one's own (Tarol Atlas 8)", () => {
  it("offers a list's creating commands as buttons and opens the new record", async () => {
    const c = client();
    render(c.client, '#/own/t1');
    await expect.element(page.getByRole('heading', { name: 'Yard' })).toBeInTheDocument();
    await page.getByRole('button', { name: 'Define trailer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Define trailer' });
    await dialog.getByRole('textbox', { name: /^Name/ }).fill('T-18');
    await dialog.getByRole('button', { name: 'Define trailer' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]).toMatchObject({ path: '/trailers', body: { name: 'T-18', policies: [], spares: [] } });
    await expect.poll(() => location.hash).toBe('#/trailers/t2');
  });

  it("offers a view's changing commands as a menu, without those on a record's rows, from the view's values", async () => {
    const c = client();
    render(c.client, '#/own/t1');
    await page.getByRole('button', { name: 'Actions' }).click();
    expect(page.getByRole('menuitem', { name: 'Adjust' }).elements()).toHaveLength(0);
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const name = page.getByRole('dialog', { name: 'Rename' }).getByRole('textbox', { name: /^Name/ });
    await expect.element(name).toHaveValue('T-17');
    await expectAccessible();
    await name.fill('T-17b');
    await page.getByRole('dialog', { name: 'Rename' }).getByRole('button', { name: 'Rename' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]).toMatchObject({ path: '/trailers/t1/name', body: { name: 'T-17b', probe: 'p2' } });
  });
});

describe('the form of a generated command', () => {
  async function rename(c: ReturnType<typeof client>) {
    render(c.client, '#/trailers/t1');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    return page.getByRole('dialog', { name: 'Rename' });
  }

  it('starts at its first input, and keeps the focus on its button when the change is refused', async () => {
    const c = client();
    const dialog = await rename(c);
    const name = dialog.getByRole('textbox', { name: /^Name/ });
    await expect.poll(() => document.activeElement).toBe(name.element());
    await name.fill('T-17b');
    c.others();
    const save = dialog.getByRole('button', { name: 'Rename' });
    save.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(dialog.getByText(/^Someone else changed this/)).toBeInTheDocument();
    expect(document.activeElement).toBe(save.element());
  });

  it('keeps a new line of a list of texts while typing, and sends the entries', async () => {
    const c = client();
    const dialog = await rename(c);
    const notes = dialog.getByRole('textbox', { name: 'Notes' });
    await expect.element(notes).toHaveValue('new tyres');
    await notes.click();
    await userEvent.keyboard('{Control>}{End}{/Control}{Enter}washed {Enter}');
    await expect.element(notes).toHaveValue('new tyres\nwashed \n');
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]?.body).toMatchObject({ notes: ['new tyres', 'washed'] });
  });

  it("shows the server's newer entries in a list of texts whose text was typed in but not changed", async () => {
    const c = client();
    const dialog = await rename(c);
    const notes = dialog.getByRole('textbox', { name: 'Notes' });
    await expect.element(notes).toHaveValue('new tyres');
    await notes.click();
    await userEvent.keyboard('{Control>}{End}{/Control}{Enter}');
    await expect.element(notes).toHaveValue('new tyres\n');
    c.others();
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await expect.element(notes).toHaveValue('sold');
  });

  it('sets an optional choice back to nothing', async () => {
    const c = client();
    const dialog = await rename(c);
    const door = dialog.getByRole('combobox', { name: 'Door' });
    await expect.element(door).toHaveValue('Roller');
    await userEvent.selectOptions(door, 'Choose …');
    await expectAccessible();
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]?.body).toMatchObject({ door: null });
  });

  it('saves the second time after somebody else changed the record', async () => {
    const c = client();
    const dialog = await rename(c);
    const name = dialog.getByRole('textbox', { name: /^Name/ });
    await expect.element(name).toHaveValue('T-17');
    await name.fill('T-17b');
    c.others();
    const save = dialog.getByRole('button', { name: 'Rename' });
    await save.click();
    await expect.element(dialog.getByText(/^Someone else changed this/)).toBeInTheDocument();
    await expect.element(dialog.getByRole('combobox', { name: 'Door' })).toHaveValue('Swing');
    await save.click();
    await expect.poll(() => c.versions).toEqual([1, 2]);
    expect(c.changes.at(-1)?.body).toMatchObject({ name: 'T-17b', door: 'Swing' });
    await expect.poll(() => page.getByRole('dialog', { name: 'Rename' }).query()).toBeNull();
  });
});

describe('reference pickers (Tarol Atlas 11, 13)', () => {
  it("shows a pre-filled reference's name in its text box", async () => {
    render(client().client, '#/trailers/t1');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const probe = page.getByRole('dialog', { name: 'Rename' }).getByRole('combobox', { name: /^Probe/ });
    await expect.element(probe).toHaveValue('Door switch');
  });

  it("names the options through a label that is itself a reference, else by the label's value (S-19)", async () => {
    render(client().client, '#/trailers/t1', false, false, undefined, undefined, undefined, true);
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const probe = page.getByRole('dialog', { name: 'Rename' }).getByRole('combobox', { name: /^Probe/ });
    await expect.element(probe).toHaveValue('T-17');
    await probe.click();
    await expect.element(page.getByRole('option', { name: 'T-17' })).toBeInTheDocument();
    await expect.element(page.getByRole('option', { name: 'p1' })).toBeInTheDocument();
  });

  it('does not mark a yes/no as required: off is an answer', async () => {
    render(client().client, '#/trailers');
    await page.getByRole('button', { name: 'Define trailer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Define trailer' });
    const cooled = dialog.getByRole('checkbox', { name: /^Cooled/ });
    await expect.element(cooled).toBeInTheDocument();
    expect(cooled.element().getAttribute('aria-required')).toBeNull();
    expect(cooled.element().closest('.t-form-field')?.textContent).not.toContain('required');
  });

  it('lists the chosen references after the label, and an empty list is not required', async () => {
    render(client().client, '#/trailers');
    await page.getByRole('button', { name: 'Define trailer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Define trailer' });
    const spares = dialog.getByRole('combobox', { name: 'Spares' });
    await expect.element(spares).toBeInTheDocument();
    expect(spares.element().getAttribute('aria-required')).toBeNull();
    await spares.click();
    await dialog.getByRole('option', { name: 'Door switch' }).click();
    const chosen = dialog.getByRole('list', { name: 'Spares' });
    await expect.element(chosen).toBeInTheDocument();
    expect(
      chosen
        .getByRole('listitem')
        .elements()
        .map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Door switch ×Remove Door switch']);
    await expect.element(spares).toHaveValue('');
    const label = dialog.getByText('Spares', { exact: true }).element();
    expect(label.compareDocumentPosition(chosen.element()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectAccessible();
  });
});
