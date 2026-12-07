<script lang="ts">
  import { ScreenApp } from '@clorat/tarol-components';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- an icon per screen: any inline svg (stroke and fill from the text colour), sized by AppShell -->
{#snippet gavel()}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
    ><path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10" /><path d="m16 16 6-6" /><path d="m8 8 6-6" /><path
      d="m9 7 8 8"
    /></svg
  >{/snippet}

<!-- the model's screens with no screen code; `base` keeps its routes below this page's (#/components/ScreenApp/auctions/…) -->
<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/ScreenApp"
  icons={{ AuctionsScreen: gavel }}
/>
