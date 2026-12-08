<script lang="ts">
  import { ScreenActions, ScreenApp, type ScreenModel } from '@clorat/tarol-components';
  import { firstAuction } from '../demo.js';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- a page of one's own (the `screens` override) that offers the model's commands: the list's creating buttons and the
     "Actions" menu of one auction's changes -->
{#snippet auctions(screen: ScreenModel)}
  <h2>Auctions</h2>
  <ScreenActions {screen} read="auctionSearch" />
  <h2>The first auction</h2>
  <ScreenActions {screen} read="auctionView" id={firstAuction} />
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/ScreenActions"
  screens={{ AuctionsScreen: auctions }}
/>
