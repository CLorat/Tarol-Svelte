<!-- ScreenApp over a guide with a formatted text. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import type { TextRules } from '@clorat/tarol-richtext/check';
  import { en, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ScreenApp, type ScreenAppModel, type ScreenRichText } from '../../src/lib/index.js';
  import { api, texts } from './guides.js';

  interface Props {
    client: TarolClient;
    app: ScreenAppModel;
    richtext?: ScreenRichText;
    rules?: Record<string, TextRules>;
  }
  const { client, app, richtext, rules }: Props = $props();
  setTarol(untrack(() => client));
</script>

<ThemeRoot theme="light" motion="reduce" locale="en" messages={[en]}>
  <ScreenApp {app} {api} {texts} roles={[]} title="Workshop" navLabel="Screens" {richtext} {rules} />
</ThemeRoot>
