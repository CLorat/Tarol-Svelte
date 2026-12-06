<script lang="ts">
  import { ChangeForm, ReferenceField, ScreenApp } from '@clorat/tarol-components';
  import { changeForm } from '@clorat/tarol-svelte';
  import { api, app, texts } from '../screens-demo.js';

  // a form with a reference to an auction: picked from the model's picker list (auctionSearch, named by title)
  const watch = changeForm(
    (i: { auction: string | null }) => ({ method: 'POST', path: '/watches', body: i }),
    { auction: null },
  );
</script>

{#snippet form()}
  <ChangeForm form={watch} submitLabel="Watch">
    <ReferenceField form={watch} path="auction" label="Auction" aggregate="Auction" required />
  </ChangeForm>
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  {texts}
  title="Auctions"
  navLabel="Screens"
  base="/components/ReferenceField"
  screens={{ AuctionsScreen: form }}
/>
