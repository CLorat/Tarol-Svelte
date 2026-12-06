<script lang="ts">
  import { ScreenApp, ScreenList, type ScreenModel } from '@clorat/tarol-components';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- a screen of its own (the `screens` override) that keeps the default list of its first read -->
{#snippet auctions(screen: ScreenModel)}
  {#if screen.reads[0]}<ScreenList {screen} read={screen.reads[0]} />{/if}
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/ScreenList"
  screens={{ AuctionsScreen: auctions }}
/>
