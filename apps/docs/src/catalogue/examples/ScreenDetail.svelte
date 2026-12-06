<script lang="ts">
  import { ScreenApp, ScreenDetail, type ScreenModel } from '@clorat/tarol-components';
  import { firstAuction } from '../demo.js';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- the default detail of one auction: its fields and the changes in the "Actions" menu -->
{#snippet auction(screen: ScreenModel)}
  {#if screen.reads[1]}<ScreenDetail {screen} read={screen.reads[1]} id={firstAuction} />{/if}
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/ScreenDetail"
  screens={{ AuctionsScreen: auction }}
/>
