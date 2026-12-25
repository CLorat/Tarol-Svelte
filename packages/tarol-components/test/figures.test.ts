// Figures (a start page, Tarol Atlas 47) and a list's tab in the route (Tarol Atlas 48), over a client double that answers
// counts and facet counts as Tarol-Net does (queries.md §28). No figure reads a row.
import type { ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { figureQuery, hashPath, hashQuery, listRoute } from '../src/lib/index.js';
import { expectAccessible } from './axe.js';
import Sites from './fixtures/Sites.svelte';
import { app, office, store } from './fixtures/sites.js';

let mounted: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (mounted) await unmount(mounted);
  mounted = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

const ok = <T>(value: T): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
});

/** 250 open sites (more than one page of 200) and 3 closed; 180 in the office category, 120 in the store category. */
function sitesClient(fail = false) {
  const reads: { path: string; query: Record<string, unknown> }[] = [];
  const client: TarolClient = {
    read<T>(path: string, o?: ReadOptions) {
      const query = (o?.query ?? {}) as Record<string, unknown>;
      reads.push({ path, query });
      if (fail && path === '/teams')
        return Promise.resolve({ ok: false, status: 500, violation: { kind: 'error', code: 'X' } } as Result<T>);
      if (path === '/site-categories')
        return Promise.resolve(
          ok({
            items: [
              { id: office, name: 'Office' },
              { id: store, name: 'Store' },
            ],
            next: null,
          }) as Result<T>,
        );
      if (path === '/teams') return Promise.resolve(ok({ items: [{ id: 't' }], next: null, total: 7 }) as Result<T>);
      const open = query['state'] === 'Open';
      const facets = (query['facets'] as string[] | undefined) ?? [];
      const counted: Record<string, unknown> = {};
      if (facets.includes('categories'))
        counted['categories'] = [
          { value: office, count: 180 },
          { value: store, count: 120 },
          { value: null, count: 20 },
        ];
      if (facets.includes('state'))
        counted['state'] = [
          { value: 'Open', count: 250 },
          { value: 'Closed', count: 3 },
        ];
      return Promise.resolve(
        ok({
          items: [{ id: 's1', name: 'Berlin', state: 'Open' }],
          next: 'c1',
          total: open ? 250 : 253,
          ...(facets.length ? { facets: counted, facetsCapped: [] } : {}),
        }) as Result<T>,
      );
    },
    change: () => Promise.resolve(ok(undefined) as never),
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: () => () => undefined,
    position: null,
  };
  return { client, reads };
}

function render(client: TarolClient, hash: string): void {
  location.hash = hash;
  mounted = mount(Sites, { target: document.body, props: { client } });
  flushSync();
}

describe('Figures', () => {
  it('counts each figure by the backend, past 200 rows, reading one row', async () => {
    const c = sitesClient();
    render(c.client, '#/overview');
    const figures = page.getByRole('region', { name: 'Overview' });
    await expect.element(figures.getByRole('link', { name: '250 Open sites' })).toBeInTheDocument();
    await expect.element(figures.getByRole('link', { name: '253 Sites by state' })).toBeInTheDocument();
    await expect.element(figures.getByText('7')).toBeInTheDocument();
    const sites = c.reads.filter((r) => r.path === '/sites');
    expect(sites.map((r) => r.query)).toEqual([
      { state: 'Open', count: true, limit: 1, facets: ['categories'] },
      { count: true, limit: 1, facets: ['state'] },
    ]);
    await expectAccessible();
  });

  it('marks a screen of figures alone in the menu', async () => {
    // beside the page: on a phone the menu is behind its button
    await page.viewport(1024, 768);
    render(sitesClient().client, '#/overview');
    const entry = page.getByRole('navigation').getByRole('link', { name: 'Overview' });
    await expect.element(entry).toHaveAttribute('aria-current', 'page');
  });

  it('names the values as the list does: a referenced record by its name, an enum by its text, none for null', async () => {
    const c = sitesClient();
    render(c.client, '#/overview');
    const open = page.getByRole('list', { name: 'Open sites' });
    await expect.element(open).toHaveTextContent('Office 180Store 120None 20');
    await expect
      .element(page.getByRole('list', { name: 'Sites by state' }))
      .toHaveTextContent('In operation 250Closed 3');
  });

  it('links a figure to its list on its tab, and the list opens on it', async () => {
    const c = sitesClient();
    render(c.client, '#/overview');
    const link = page.getByRole('link', { name: '250 Open sites' });
    await expect.element(link).toHaveAttribute('href', '#/sites?tab=open');
    await expect.element(page.getByRole('link', { name: '253 Sites by state' })).toHaveAttribute('href', '#/sites');
    await link.click();
    await expect.element(page.getByRole('tab', { name: 'Open' })).toHaveAttribute('aria-selected', 'true');
    expect(c.reads.at(-1)?.query).toMatchObject({ state: 'Open' });
  });

  it('opens a list on "All" for an unknown tab', async () => {
    const c = sitesClient();
    render(c.client, '#/sites?tab=nope');
    await expect.element(page.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows a failed figure as such, the others still', async () => {
    const c = sitesClient(true);
    render(c.client, '#/overview');
    await expect.element(page.getByRole('alert')).toHaveTextContent('Something went wrong.');
    await expect.element(page.getByRole('link', { name: '250 Open sites' })).toBeInTheDocument();
  });
});

describe('the figure and route helpers', () => {
  it('asks the backend for the count and the facet, not for rows', () => {
    expect(figureQuery({ key: 'k', label: 'l', request: 'sites', query: { state: 'Open' }, by: 'categories' })).toEqual(
      {
        state: 'Open',
        count: true,
        limit: 1,
        facets: ['categories'],
      },
    );
    expect(figureQuery({ key: 'k', label: 'l', request: 'teams' })).toEqual({ count: true, limit: 1 });
  });

  it('reads the tab from the hash and leaves it out of the path', () => {
    expect(hashPath('#/sites?tab=open')).toBe('/sites');
    expect(hashPath('#/admin/sites?tab=open', '/admin')).toBe('/sites');
    expect(hashQuery('#/sites?tab=open').get('tab')).toBe('open');
    expect(hashQuery('#/sites').get('tab')).toBeNull();
  });

  it('routes to a list on one of its own tabs only', () => {
    expect(listRoute(app.screens, 'sites', 'open')).toBe('/sites?tab=open');
    expect(listRoute(app.screens, 'sites', 'closed')).toBe('/sites');
    expect(listRoute(app.screens, 'teams')).toBeUndefined();
  });
});
