<script lang="ts">
  import { ScreenApp } from '@clorat/tarol-components';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- the model's screens with no screen code; `base` keeps its routes below this page's (#/components/ScreenApp/auctions/…) -->
<ScreenApp {app} {api} roles={['seller']} {texts} title="Auctions" navLabel="Screens" base="/components/ScreenApp" />
