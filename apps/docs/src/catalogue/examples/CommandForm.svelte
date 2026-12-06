<script lang="ts">
  import { CommandForm, ScreenApp } from '@clorat/tarol-components';
  import { firstAuction } from '../demo.js';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- the form of placeBid from its body's shape; the demo backend refuses a bid below 100 (400 amount: Range) -->
{#snippet bid()}
  <CommandForm command="placeBid" ids={{ auction: firstAuction }} />
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/CommandForm"
  screens={{ AuctionsScreen: bid }}
/>
