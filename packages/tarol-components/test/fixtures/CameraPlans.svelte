<!-- ScreenApp over cameras on the plans of buildings. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { de, en, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ScreenApp, type ScreenPlans } from '../../src/lib/index.js';
  import { api, app, texts } from './camera-plans.js';

  interface Props {
    client: TarolClient;
    plans?: ScreenPlans | undefined;
    locale?: string;
    theme?: 'light' | 'dark';
  }
  const { client, plans, locale = 'en', theme = 'light' }: Props = $props();
  setTarol(untrack(() => client));
</script>

<ThemeRoot {theme} motion="reduce" {locale} messages={[locale === 'de' ? de : en]}>
  <ScreenApp {app} {api} {texts} roles={[]} title="Site" navLabel="Screens" {plans} />
</ThemeRoot>
