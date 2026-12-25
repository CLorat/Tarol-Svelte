// ScreenApp's menu: screens as tabs of another one's page (Tarol-Language D-81), pages the app writes (D-82) and groups that
// fold (`navFold`), over a small hand-written model.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { menuOf, screenAt, type ScreenModel } from '../src/lib/screens.js';
import { expectAccessible } from './axe.js';
import { fakeClient } from './fake.js';
import Menu from './fixtures/Menu.svelte';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1024, 768));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

function render(hash: string, props: { roles?: string[]; navFold?: boolean; navClosed?: boolean } = {}): void {
  location.hash = hash;
  app = mount(Menu, { target: document.body, props: { client: fakeClient().client, roles: ['clerk'], ...props } });
  flushSync();
}

const menu = () => page.getByRole('navigation', { name: 'Menu' });
const tabs = () => page.getByRole('navigation', { name: 'Processes', exact: true });
const names = (links: Element[]) => links.map((a) => a.textContent.trim());

describe('screens under another one', () => {
  it('are one entry in the menu and a row of tabs above the page, the entry first', async () => {
    render('#/processes');
    await expect.element(tabs().getByRole('link', { name: 'Processes' })).toHaveAttribute('aria-current', 'page');
    expect(names(tabs().getByRole('link').elements())).toEqual(['Processes', 'Map', 'Inputs and outputs']);
    expect(names(menu().getByRole('link').elements())).toEqual(['Home', 'Processes', 'Sites', 'Hosts']);
    await expectAccessible();
  });

  it('mark the entry in the menu and the tab, on a list and on a page of the app', async () => {
    render('#/flows');
    await expect.element(menu().getByRole('link', { name: 'Processes' })).toHaveAttribute('aria-current', 'true');
    await expect
      .element(tabs().getByRole('link', { name: 'Inputs and outputs' }))
      .toHaveAttribute('aria-current', 'page');
    location.hash = '#/map';
    await expect.element(page.getByRole('heading', { name: 'The map' })).toBeInTheDocument();
    await expect.element(tabs().getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
    // a page below the app's page is still its
    location.hash = '#/map/ham';
    await expect.element(page.getByRole('heading', { name: 'Region ham' })).toBeInTheDocument();
    await expect.element(tabs().getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
  });

  it("show no tabs on one record's page, on an app's page below a list, and on a screen without any", async () => {
    render('#/processes/i1');
    await expect.element(menu().getByRole('link', { name: 'Processes' })).toHaveAttribute('aria-current', 'page');
    expect(tabs().elements()).toHaveLength(0);
    location.hash = '#/processes/table';
    await expect.element(page.getByRole('heading', { name: 'As a table' })).toBeInTheDocument();
    expect(tabs().elements()).toHaveLength(0);
    location.hash = '#/sites';
    await expect.element(menu().getByRole('link', { name: 'Sites' })).toHaveAttribute('aria-current', 'page');
    expect(document.querySelector('.t-screen-tabs')).toBeNull();
  });

  it('open on the first tab for a caller who may not open the entry itself', async () => {
    render('#/flows', { roles: ['guest'] });
    await expect.element(menu().getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'true');
    const row = page.getByRole('navigation', { name: 'Map', exact: true });
    expect(names(row.getByRole('link').elements())).toEqual(['Map', 'Inputs and outputs']);
  });
});

describe('a screen the app writes', () => {
  it('is rendered by its `screens` entry at its route', async () => {
    render('#/home');
    await expect.element(page.getByRole('heading', { name: 'Welcome' })).toBeInTheDocument();
    await expect.element(menu().getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('groups that fold', () => {
  const fold = (name: string) => menu().getByRole('button', { name });

  it("open the shown page's group only, and by its heading", async () => {
    render('#/sites', { navFold: true });
    await expect.element(fold('The business')).toHaveAttribute('aria-expanded', 'true');
    await expect.element(fold('The assets')).toHaveAttribute('aria-expanded', 'false');
    expect(names(menu().getByRole('link').elements())).toEqual(['Home', 'Processes', 'Sites']);
    await expectAccessible();
    await fold('The assets').click();
    await expect.element(menu().getByRole('link', { name: 'Hosts' })).toBeVisible();
    await expect.element(menu().getByRole('link', { name: 'Sites' })).toBeVisible();
    await fold('The business').click();
    expect(names(menu().getByRole('link').elements())).toEqual(['Home', 'Hosts']);
  });

  it('follow the page: its group opens, the one left folds', async () => {
    render('#/sites', { navFold: true });
    await expect.element(fold('The business')).toHaveAttribute('aria-expanded', 'true');
    location.hash = '#/hosts';
    await expect.element(fold('The assets')).toHaveAttribute('aria-expanded', 'true');
    await expect.element(fold('The business')).toHaveAttribute('aria-expanded', 'false');
    // folded by hand, then gone to again from elsewhere: open
    await fold('The assets').click();
    await expect.element(fold('The assets')).toHaveAttribute('aria-expanded', 'false');
    location.hash = '#/flows';
    await expect.element(fold('The business')).toHaveAttribute('aria-expanded', 'true');
    location.hash = '#/hosts';
    await expect.element(fold('The assets')).toHaveAttribute('aria-expanded', 'true');
  });

  it('work by keyboard', async () => {
    render('#/home', { navFold: true });
    (fold('The assets').element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(menu().getByRole('link', { name: 'Hosts' })).toBeVisible();
  });

  it('show every entry while the menu is closed to its icons', async () => {
    render('#/home', { navFold: true, navClosed: true });
    await expect.element(menu().getByRole('link', { name: 'Hosts' })).toBeInTheDocument();
    expect(names(menu().getByRole('link').elements())).toEqual(['Home', 'Processes', 'Sites', 'Hosts']);
  });

  it('are all open without `navFold`, as before', async () => {
    render('#/home');
    await expect.element(menu().getByRole('list', { name: 'The assets' })).toBeInTheDocument();
    expect(menu().getByRole('button').elements()).toHaveLength(0);
    expect(names(menu().getByRole('link').elements())).toEqual(['Home', 'Processes', 'Sites', 'Hosts']);
  });
});

describe('menuOf and screenAt', () => {
  const screen = (name: string, route: string, under?: string): ScreenModel => ({
    name,
    route,
    title: name,
    reads: [],
    actions: [],
    navigation: { hidden: false, ...(under ? { under } : {}) },
  });

  it('keeps the place of the first screen of an entry', () => {
    const entries = menuOf([screen('B', '/b', 'A'), screen('C', '/c'), screen('A', '/a')]);
    expect(entries.map((e) => [e.screen.name, e.tabs.map((s) => s.name)])).toEqual([
      ['A', ['A', 'B']],
      ['C', ['C']],
    ]);
  });

  it('finds the longest route, by whole segments', () => {
    const screens = [screen('Net', '/net'), screen('Plan', '/net/plan'), screen('Netplan', '/net-plan')];
    expect(screenAt(screens, '/net/ham')?.name).toBe('Net');
    expect(screenAt(screens, '/net/plan/a')?.name).toBe('Plan');
    expect(screenAt(screens, '/net-plan')?.name).toBe('Netplan');
    expect(screenAt(screens, '/network')).toBeUndefined();
  });
});
