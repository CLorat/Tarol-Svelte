<script lang="ts">
  import { PageWindows, ScreenApp } from '@clorat/tarol-components';
  import { api, app, texts } from '../screens-demo.js';
</script>

<!-- the button in the page's corner opens the page in its own window; a link followed there leads this one -->
<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/PageWindows"
  windows={PageWindows}
/>
