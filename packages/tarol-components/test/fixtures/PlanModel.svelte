<!-- ScreenApp over a model that says everything about its plans itself. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { de, en, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ScreenApp, type ScreenAppModel, type ScreenPlans, type ValueSnippet } from '../../src/lib/index.js';
  import { api, app as model, texts } from './plan-model.js';

  interface Props {
    client: TarolClient;
    app?: ScreenAppModel;
    plans?: ScreenPlans | undefined;
    roles?: readonly string[];
    /** The app shows this field of a view itself. */
    own?: string;
    locale?: string;
    theme?: 'light' | 'dark';
  }
  const { client, app = model, plans, roles = [], own, locale = 'en', theme = 'light' }: Props = $props();
  setTarol(untrack(() => client));
</script>

{#snippet mine()}The app’s own{/snippet}
<ThemeRoot {theme} motion="reduce" {locale} messages={[locale === 'de' ? de : en]}>
  <ScreenApp
    {app}
    {api}
    {texts}
    {roles}
    title="Site"
    navLabel="Screens"
    {plans}
    values={own === undefined ? {} : { [own]: mine as ValueSnippet }}
  />
</ThemeRoot>
