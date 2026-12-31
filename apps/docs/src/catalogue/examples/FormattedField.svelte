<script lang="ts">
  import { ChangeForm, FormattedField, ScreenApp } from '@clorat/tarol-components';
  import { changeForm } from '@clorat/tarol-svelte';
  import { api, app, texts } from '../screens-demo.js';
  import { guide, names, search } from '../texts-demo.js';

  // CommandForm puts it for the hint `formatted`; here it stands in a form of one's own
  const form = changeForm((i: { text: typeof guide }) => ({ method: 'POST', path: '/guides', body: i }), {
    text: { v: 1, parts: guide.parts.slice(0, 3) },
  });
  let busy = $state(false);
</script>

{#snippet page()}
  <ChangeForm {form} {busy} submitLabel="Save">
    <FormattedField
      {form}
      path="text"
      label="Steps"
      rules={{ headings: [1, 2], lists: true, bold: true, targets: ['role', 'asset'], textStyles: ['term'], webLinks: true }}
      bind:busy
    />
  </ChangeForm>
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/FormattedField"
  screens={{ AuctionsScreen: page }}
  richtext={{ search, names }}
/>
