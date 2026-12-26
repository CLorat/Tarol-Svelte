<script lang="ts">
  import { ThemeRoot, UndockTabs } from '../../src/lib/index.js';

  let selected = $state('details');
  let undocked = $state<readonly string[]>([]);
  let texts = $state<Record<string, string>>({});
</script>

<ThemeRoot motion="reduce">
  <main>
    <UndockTabs
      label="Auction"
      tabs={[
        { id: 'details', label: 'Details' },
        { id: 'bids', label: 'Bids' },
        { id: 'history', label: 'History' },
      ]}
      bind:selected
      bind:undocked
    >
      {#snippet children(id, out)}
        <p data-testid={id} data-out={out}>Panel {id}</p>
        <input aria-label="Note {id}" bind:value={texts[id]} />
      {/snippet}
    </UndockTabs>
    <output data-testid="values">{JSON.stringify({ selected, undocked, texts })}</output>
  </main>
</ThemeRoot>
