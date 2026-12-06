<script lang="ts">
  import { ChangeForm, RecordFields, ScreenApp, type FieldShape } from '@clorat/tarol-components';
  import { changeForm } from '@clorat/tarol-svelte';
  import { api, app, texts } from '../screens-demo.js';

  // a list of records in a form: one row per entry with Remove, and Add below; a reference member is a picker
  const lots: FieldShape = {
    type: 'list',
    of: {
      type: 'record',
      record: 'Lot',
      fields: { name: { type: 'text' }, estimate: { type: 'number' }, auction: { type: 'id', id: 'Auction' } },
    },
  };
  const form = changeForm(
    (i: { lots: unknown[] }) => ({ method: 'POST', path: '/lots', body: i }),
    { lots: [{ name: 'Frame', estimate: 120, auction: null }] },
  );
  const messages = { ...texts, 'field.Lot.estimate': 'Estimate (EUR)' };
</script>

{#snippet page()}
  <ChangeForm {form} submitLabel="Save lots">
    <RecordFields {form} path="lots" label="Lots" shape={lots} multiple />
  </ChangeForm>
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  texts={messages}
  title="Auctions"
  navLabel="Screens"
  base="/components/RecordFields"
  screens={{ AuctionsScreen: page }}
/>
