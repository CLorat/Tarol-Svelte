// A start page of figures over a sites list (Tarol Atlas 47, 48): the model as Tarol-Language's `figures` writes it
// (docs/migration/figures.md §4), the generated shapes and requests as tarol-codegen writes them for Tarol-Net's facets.
import type { ScreenAppModel, ScreenModel, Shapes } from '../../src/lib/index.js';

export const office = '0196f000-0000-7000-8000-0000000000c1';
export const store = '0196f000-0000-7000-8000-0000000000c2';

const overview: ScreenModel = {
  name: 'OverviewScreen',
  route: '/overview',
  title: 'screen.OverviewScreen',
  reads: [],
  actions: [],
  navigation: { hidden: false },
  figures: [
    {
      key: 'open-sites',
      label: 'figure.OverviewScreen.open-sites',
      request: 'sites',
      query: { state: 'Open' },
      by: 'categories',
      tab: 'open',
    },
    { key: 'sites-by-state', label: 'figure.OverviewScreen.sites-by-state', request: 'sites', by: 'state' },
    { key: 'teams', label: 'figure.OverviewScreen.teams', request: 'teams' },
  ],
};
const sites: ScreenModel = {
  name: 'SitesScreen',
  route: '/sites',
  title: 'screen.SitesScreen',
  reads: [
    {
      kind: 'list',
      request: 'sites',
      aggregate: 'Site',
      route: '/sites',
      tabs: [{ key: 'open', label: 'tab.SitesScreen.open', query: { state: 'Open' } }],
    },
  ],
  actions: [],
  navigation: { hidden: false },
};

export const app: ScreenAppModel = {
  screens: [overview, sites],
  reads: {
    sites: { kind: 'list', aggregate: 'Site', columns: ['name', 'state'], references: { categories: 'SiteCategory' } },
    siteCategories: { kind: 'list', aggregate: 'SiteCategory', columns: ['name'] },
  },
  pickers: { SiteCategory: { list: 'siteCategories', label: 'name' } },
  hints: {},
  errorFields: {},
  navigation: () => [overview, sites],
  actions: () => [],
};

export const shapes: Shapes = {
  enums: { SiteState: ['Open', 'Closed'] },
  changes: {},
  reads: {
    sites: {
      kind: 'list',
      params: {},
      fields: { id: { type: 'uuid' }, name: { type: 'text' }, state: { type: 'enum', enum: 'SiteState' } },
      filters: {
        // as tarol-codegen writes a query's enum: inline, without the enum's name (Tarol Atlas 56)
        state: { type: 'enum', values: ['Open', 'Closed'], optional: true },
        categories: { type: 'list', of: { type: 'uuid' }, optional: true },
      },
      sort: [],
      facets: ['state', 'categories'],
    },
    siteCategories: {
      kind: 'list',
      params: {},
      fields: { id: { type: 'uuid' }, name: { type: 'text' } },
      filters: {},
      sort: [],
    },
    teams: { kind: 'list', params: {}, fields: { id: { type: 'uuid' } }, filters: {}, sort: [] },
  },
};

export const requests = {
  sites: (query: object = {}) => ({ path: '/sites', query }),
  siteCategories: (query: object = {}) => ({ path: '/site-categories', query }),
  teams: (query: object = {}) => ({ path: '/teams', query }),
};

export const texts: Readonly<Record<string, string>> = {
  'screen.OverviewScreen': 'Overview',
  'screen.SitesScreen': 'Sites',
  'figure.OverviewScreen.open-sites': 'Open sites',
  'figure.OverviewScreen.sites-by-state': 'Sites by state',
  'tab.SitesScreen.open': 'Open',
  'enum.SiteState.Open': 'In operation',
  'enum.SiteState.Closed': 'Closed',
};
