<!-- ScreenApp over the sites fixture: an overview of figures and the sites list with its "open" tab. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { en as ui, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ScreenApp } from '../../src/lib/index.js';
  import { app, requests, shapes, texts } from './sites.js';

  const props: { client: TarolClient } = $props();
  setTarol(untrack(() => props.client));
  const api = { requests, rules: {}, shapes };
</script>

<ThemeRoot messages={[texts, ui]}>
  <ScreenApp {app} {api} roles={[]} {texts} title="Atlas" navLabel="Screens" locale="en" />
</ThemeRoot>
