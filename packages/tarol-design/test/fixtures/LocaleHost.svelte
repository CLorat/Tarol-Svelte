<script lang="ts">
  import { ThemeRoot } from '../../src/lib/index.js';
  import Locale from './Locale.svelte';

  let { locale }: { locale: string } = $props();
</script>

<ThemeRoot {locale}><main><Locale /></main></ThemeRoot>
