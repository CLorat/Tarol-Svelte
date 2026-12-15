<script lang="ts">
  import { ScreenApp, type ScreenAppModel, type ScreenModel } from '@clorat/tarol-components';
  import { api, app, texts } from '../screens-demo.js';

  // a start page of figures, as Tarol-Language writes `figures { count Auctions … }`: each counted by the backend
  // (`count`, and with `by` the `facets` of one filter), so it stays right past the list's 200 rows
  const overview: ScreenModel = {
    name: 'OverviewScreen',
    route: '/overview',
    title: 'screen.OverviewScreen',
    reads: [],
    actions: [],
    navigation: { hidden: false },
    figures: [
      { key: 'auctions', label: 'figure.OverviewScreen.auctions', request: 'auctionSearch' },
      { key: 'by-seller', label: 'figure.OverviewScreen.by-seller', request: 'auctionSearch', by: 'seller' },
      {
        key: 'open',
        label: 'figure.OverviewScreen.open',
        request: 'auctionSearch',
        query: { settled: false },
        by: 'seller',
      },
    ],
  };
  const screens = [overview, ...app.screens];
  const withOverview: ScreenAppModel = { ...app, screens, navigation: () => screens };
  const messages = {
    ...texts,
    'screen.OverviewScreen': 'Overview',
    'figure.OverviewScreen.auctions': 'Auctions',
    'figure.OverviewScreen.by-seller': 'Auctions by seller',
    'figure.OverviewScreen.open': 'Open auctions by seller',
  };
</script>

<!-- the figures link to the list that shows them; a figure with `by` lists its values, the most frequent first -->
<ScreenApp
  app={withOverview}
  {api}
  roles={['seller']}
  texts={messages}
  title="Auctions"
  navLabel="Screens"
  base="/components/Figures"
/>
