<!--
  ScreenApp over a small hand-written model whose screens are tabs of another one's page (`navigation.under`) and pages the
  app writes (`code`), with the groups folded when `navFold` is set.
-->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { en as ui, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ScreenApp, type ScreenAppModel, type ScreenModel } from '../../src/lib/index.js';

  const props: { client: TarolClient; roles: string[]; navFold?: boolean; navClosed?: boolean } = $props();
  setTarol(untrack(() => props.client));

  const list = (name: string, route: string, navigation: object, view = false): ScreenModel => ({
    name: `${name}Screen`,
    route,
    title: `screen.${name}Screen`,
    reads: [
      { kind: 'list', request: 'items', aggregate: 'Item', route },
      ...(view ? [{ kind: 'view' as const, request: 'item', aggregate: 'Item', route: `${route}/:id` }] : []),
    ],
    actions: [],
    navigation: { hidden: false, ...navigation },
  });
  const own = (name: string, route: string, navigation: object): ScreenModel => ({
    ...list(name, route, navigation),
    reads: [],
    code: true,
  });
  const screens: ScreenModel[] = [
    own('Home', '/home', {}),
    // declared before the screen it is under: the tabs start with that one all the same
    own('Map', '/map', { group: 'Business', under: 'ProcessesScreen' }),
    list('Processes', '/processes', { group: 'Business' }, true),
    list('Flows', '/flows', { group: 'Business', under: 'ProcessesScreen' }),
    list('Sites', '/sites', { group: 'Business' }),
    list('Hosts', '/hosts', { group: 'Assets' }),
  ];
  const app: ScreenAppModel = {
    screens,
    reads: {
      items: { kind: 'list', aggregate: 'Item', columns: ['name'] },
      item: { kind: 'view', aggregate: 'Item' },
    },
    pickers: {},
    hints: {},
    errorFields: {},
    // a guest may not open the processes themselves
    navigation: (roles) => screens.filter((s) => roles.includes('clerk') || s.name !== 'ProcessesScreen'),
    actions: () => [],
  };
  const fields = { id: { type: 'uuid' }, name: { type: 'text' } };
  const api = {
    requests: {
      items: (query: object = {}) => ({ path: '/items', query }),
      item: ({ item }: { item: string }) => ({ path: `/items/${item}` }),
    },
    rules: {},
    shapes: {
      enums: {},
      changes: {},
      reads: {
        items: { kind: 'list', params: {}, fields },
        item: { kind: 'view', params: { item: { type: 'id', id: 'Item' } }, fields },
      },
    },
  };
  const texts = {
    'screen.HomeScreen': 'Home',
    'screen.MapScreen': 'Map',
    'screen.ProcessesScreen': 'Processes',
    'screen.FlowsScreen': 'Inputs and outputs',
    'screen.SitesScreen': 'Sites',
    'screen.HostsScreen': 'Hosts',
    'nav.Business': 'The business',
    'nav.Assets': 'The assets',
  };
</script>

{#snippet map()}<h1>The map</h1>{/snippet}
{#snippet region(params: Readonly<Record<string, string>>)}<h1>Region {params['id']}</h1>{/snippet}
{#snippet home()}<h1>Welcome</h1>{/snippet}
{#snippet table()}<h1>As a table</h1>{/snippet}

<ThemeRoot messages={[texts, ui]}>
  <ScreenApp
    {app}
    {api}
    roles={props.roles}
    {texts}
    title="Plant"
    navLabel="Menu"
    navFold={props.navFold}
    navClosed={props.navClosed}
    screens={{ HomeScreen: home }}
    routes={{ '/map': map, '/map/:id': region, '/processes/table': table }}
  />
</ThemeRoot>
