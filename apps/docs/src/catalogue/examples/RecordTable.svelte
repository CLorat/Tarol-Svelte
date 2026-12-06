<script lang="ts">
  import { RecordTable, ScreenApp, type FieldShape } from '@clorat/tarol-components';
  import { firstAuction } from '../demo.js';
  import { api, app, texts } from '../screens-demo.js';

  // a list of records as a detail shows it: one row per entry, the members labelled `field.<Record>.<member>`
  const lots: FieldShape = {
    type: 'list',
    of: {
      type: 'record',
      record: 'Lot',
      fields: { name: { type: 'text' }, estimate: { type: 'number' }, auction: { type: 'id', id: 'Auction' } },
    },
  };
  const value = [
    { name: 'Frame', estimate: 120, auction: firstAuction },
    { name: 'Certificate', estimate: 40, auction: firstAuction },
  ];
  const messages = { ...texts, 'field.Lot.estimate': 'Estimate (EUR)' };
  // a reference shows its record's name, as the detail reads it from the picker list
  const names = (aggregate: string, id: string) => (aggregate === 'Auction' && id === firstAuction ? 'Irises 1' : undefined);
</script>

{#snippet page()}
  <RecordTable {value} shape={lots} label="Lots" {names} />
{/snippet}

<ScreenApp
  {app}
  {api}
  roles={['seller']}
  texts={messages}
  title="Auctions"
  navLabel="Screens"
  base="/components/RecordTable"
  screens={{ AuctionsScreen: page }}
/>
