// ThermoSphere's requests S-8, S-13 to S-16 (Tarol-Language docs/framework-changes.md) over a small hand-written model
// (fixtures/Deviations.svelte) and a client double: values in the app's locale and notation, users by name, a detail
// headed by its record's title, the findings entry's icon, the menu's head, foot and closed state.
import type { ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import { usersFrom, type Notation, type UserResolver } from '../src/lib/index.js';
import Deviations from './fixtures/Deviations.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  findingsTotal = 0;
  location.hash = '';
  await page.viewport(1280, 800);
});

const ok = <T>(value: T): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
});

const rows = [
  {
    id: 'd1',
    reason: 'Door left open',
    raisedBy: 'qa-2',
    raisedAt: '2026-12-07T13:05:00Z',
    decidedOn: '2026-12-07',
    used: '01:10:00',
    reviewers: ['qa-2', 'qa-3'],
    qualityEvent: 'q1',
  },
  {
    id: 'd2',
    reason: null,
    raisedBy: 'qa-9',
    raisedAt: '2026-12-08T07:00:00Z',
    decidedOn: null,
    used: '2.03:00:00',
    reviewers: [],
    qualityEvent: 'q2',
  },
];

/** What the backend counts for the findings entry in the navigation. */
let findingsTotal = 0;

function client() {
  const reads: { path: string; query: Readonly<Record<string, unknown>> }[] = [];
  const c: TarolClient = {
    read<T>(path: string, o?: ReadOptions) {
      reads.push({ path, query: o?.query ?? {} });
      if (path === '/deviations') return Promise.resolve(ok({ items: rows, next: null }) as Result<T>);
      if (path === '/quality-events')
        return Promise.resolve(
          ok({
            items: [
              { id: 'q1', goods: 'g1', actionTaken: null },
              { id: 'q2', goods: 'g9', actionTaken: null },
            ],
            next: null,
          }) as Result<T>,
        );
      if (path === '/goods')
        return Promise.resolve(ok({ items: [{ id: 'g1', reference: 'DN-1001' }], next: null }) as Result<T>);
      if (path === '/findings')
        return Promise.resolve(ok({ items: [], next: null, total: findingsTotal }) as Result<T>);
      if (path === '/users') {
        const ids = o?.query?.['id'];
        const known: Readonly<Record<string, string>> = { 'qa-2': 'Quinn Weber', 'qa-3': 'Quentin Roy' };
        const items = (Array.isArray(ids) ? ids : []).flatMap((id) =>
          typeof id === 'string' && known[id] ? [{ id, name: known[id] }] : [],
        );
        return Promise.resolve(ok({ items }) as Result<T>);
      }
      const row = rows.find((r) => path === `/deviations/${r.id}`);
      return Promise.resolve(ok(row) as Result<T>);
    },
    change: () => Promise.reject(new Error('no changes here')),
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: () => () => undefined,
    position: null,
  };
  return { client: c, reads };
}

function render(hash: string, props: Record<string, unknown> = {}) {
  const c = client();
  location.hash = hash;
  app = mount(Deviations, { target: document.body, props: { client: c.client, ...props } });
  flushSync();
  return c;
}

const cells = async (n: number): Promise<string[]> => {
  const row = page.getByRole('row').nth(n);
  await expect.element(row).toBeVisible();
  return [...row.element().querySelectorAll('td')].map((td) => td.textContent.trim());
};

describe("values in the app's locale and notation (S-13)", () => {
  it("writes dates, instants and durations in ThemeRoot's locale, not the browser's", async () => {
    render('#/deviations', { theme: 'de' });
    await expect.element(page.getByText('Door left open')).toBeVisible();
    const [, , at, on, used] = await cells(1);
    expect(at).toBe(new Date(rows[0]?.raisedAt ?? '').toLocaleString('de'));
    expect(on).toBe('7.12.2026');
    expect(used).toBe('1 Std. 10 Min.');
  });

  it("takes ScreenApp's locale and notation: the date written out, 24-hour time", async () => {
    const notation: Notation = {
      date: { dateStyle: 'long' },
      dateTime: { dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23', timeZone: 'UTC' },
      duration: 'long',
    };
    render('#/deviations', { locale: 'en-GB', notation });
    await expect.element(page.getByText('Door left open')).toBeVisible();
    const [, , at, on, used] = await cells(1);
    expect([at, on, used]).toEqual(['7 December 2026 at 13:05', '7 December 2026', '1 hour, 10 minutes']);
    expect((await cells(2))[4]).toBe('2 days, 3 hours');
  });
});

describe('users by name (S-15)', () => {
  it("names the page's users in one call, keeps an unknown one's id, and names them on the detail", async () => {
    const calls: (readonly string[])[] = [];
    const c = client();
    const resolve: UserResolver = (ids, signal) => {
      calls.push(ids);
      return usersFrom(c.client)(ids, signal);
    };
    location.hash = '#/deviations';
    app = mount(Deviations, { target: document.body, props: { client: c.client, users: resolve } });
    flushSync();
    await expect.element(page.getByText('Quinn Weber', { exact: true })).toBeVisible();
    expect(await cells(1)).toContain('Quinn Weber, Quentin Roy');
    expect((await cells(2))[1]).toBe('qa-9');
    expect(calls).toEqual([['qa-2', 'qa-3', 'qa-9']]);
    expect(c.reads.filter((r) => r.path === '/users').map((r) => r.query)).toEqual([{ id: ['qa-2', 'qa-3', 'qa-9'] }]);

    location.hash = '#/deviations/d1';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Door left open' })).toBeVisible();
    await expect.element(page.getByText('Quinn Weber, Quentin Roy')).toBeVisible();
    // the names are kept for the app: the detail asked for no one again
    expect(calls).toHaveLength(1);
    await expectAccessible();
  });

  it("reads Tarol-Net's GET /users 50 ids at a time (usersFrom)", async () => {
    const c = client();
    const ids = Array.from({ length: 120 }, (_, i) => `u${String(i)}`);
    await usersFrom(c.client)([...ids, 'qa-2'], new AbortController().signal).then((names) => {
      expect(names.get('qa-2')).toBe('Quinn Weber');
      expect(names.size).toBe(1);
    });
    expect(c.reads.map((r) => (r.query['id'] as string[]).length)).toEqual([50, 50, 21]);
  });

  it('shows the ids without a resolver, as before', async () => {
    const c = render('#/deviations');
    await expect.element(page.getByText('Door left open')).toBeVisible();
    expect((await cells(1))[1]).toBe('qa-2');
    expect(c.reads.some((r) => r.path === '/users')).toBe(false);
  });
});

describe('a detail headed by what names its record (S-16)', () => {
  it("is headed by the view's title member, and by the screen's title when that is empty", async () => {
    render('#/deviations/d1');
    await expect.element(page.getByRole('heading', { level: 1, name: 'Door left open' })).toBeVisible();
    location.hash = '#/deviations/d2';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Deviations' })).toBeVisible();
  });
});

describe('a reference named through its picker label, itself a reference (S-19)', () => {
  it("names a quality event by its goods' reference, and by its own id when the goods are unknown, one read each", async () => {
    const c = render('#/deviations');
    await expect.element(page.getByText('Door left open')).toBeVisible();
    await expect.poll(async () => (await cells(1)).at(-1)).toBe('DN-1001');
    expect((await cells(2)).at(-1)).toBe('q2');
    expect(c.reads.filter((r) => r.path === '/quality-events')).toHaveLength(1);
    expect(c.reads.filter((r) => r.path === '/goods')).toHaveLength(1);

    location.hash = '#/deviations/d1';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Door left open' })).toBeVisible();
    await expect.element(page.getByText('DN-1001', { exact: true })).toBeVisible();
    await expectAccessible();
  });
});

describe('the menu (S-8, S-14)', () => {
  it("gives the findings entry its icon, as a screen's", async () => {
    render('#/deviations');
    const link = page.getByRole('navigation', { name: 'Portal' }).getByRole('link', { name: 'Needs attention' });
    await expect.element(link).toBeVisible();
    expect(link.element().querySelector('.t-nav-icon svg')).not.toBeNull();
  });

  it('has a head and a foot, and no toggle without navClosed', async () => {
    render('#/deviations', { menu: true });
    await expect.element(page.getByTestId('head')).toHaveTextContent('ThermoSphere');
    await expect.element(page.getByTestId('foot')).toHaveTextContent('Quinn Weber');
    expect(page.getByRole('button', { name: 'Menu' }).query()).toBeNull();
    const nav = page.getByRole('navigation', { name: 'Portal' }).element();
    // the foot at the menu's bottom
    const foot = page.getByTestId('foot').element().getBoundingClientRect();
    expect(nav.getBoundingClientRect().bottom - foot.bottom).toBeLessThan(40);
  });

  it('closes to its icons and opens again; the links keep their names, a group is a line', async () => {
    render('#/deviations', { menu: true, navClosed: false });
    const nav = page.getByRole('navigation', { name: 'Portal' });
    const wide = nav.element().getBoundingClientRect().width;
    const toggle = page.getByRole('button', { name: 'Menu' });
    await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    await expect.element(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect.element(page.getByTestId('head')).toHaveTextContent('TS');
    await expect.element(page.getByTestId('foot')).toHaveTextContent('QW');
    expect(nav.element().getBoundingClientRect().width).toBeLessThan(wide / 2);
    const link = nav.getByRole('link', { name: 'Deviations' });
    await expect.element(link).toBeVisible();
    expect(link.element().querySelector('.t-nav-label')?.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    await expectAccessible();
    await userEvent.click(toggle);
    await expect.element(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(nav.element().getBoundingClientRect().width).toBe(wide);
  });

  it('is the site menu on a phone, never closed to icons; a count in it is a dot on the menu button', async () => {
    await page.viewport(375, 700);
    findingsTotal = 2;
    render('#/deviations', { menu: true, navClosed: true });
    const button = page.getByRole('button', { name: 'Menu' });
    await expect.element(button).toBeVisible();
    expect(document.querySelector('a[href="#/deviations"]')?.checkVisibility()).toBe(false);
    await expect.poll(() => document.querySelector('.t-nav-count')).not.toBeNull();
    expect(getComputedStyle(button.element(), '::after').content).toBe('""');
    await userEvent.click(button);
    const nav = page.getByRole('navigation', { name: 'Portal' });
    const label = nav.getByRole('link', { name: 'Deviations' }).element().querySelector('.t-nav-label')!;
    expect(label.getBoundingClientRect().width).toBeGreaterThan(20);
    await expect.element(page.getByTestId('head')).toHaveTextContent('ThermoSphere');
    await expect.element(page.getByTestId('foot')).toHaveTextContent('Quinn Weber');
    await expectAccessible();
  });
});
