<!-- A whole page in a window of its own, with a part that goes into another one from there. -->
<script lang="ts">
  import { Button, ThemeRoot, Undock, UndockTabs } from '../../src/lib/index.js';

  let undocked = $state(false);
</script>

<ThemeRoot motion="reduce">
  <main>
    <Button onclick={() => (undocked = true)}>Open page</Button>
    <Undock title="Auction" bind:undocked>
      <UndockTabs label="Auction" tabs={[{ id: 'bids', label: 'Bids' }]}>
        {#snippet children(id, out)}<p data-testid={id} data-out={out}><a href="#/bids/1">First bid</a></p>{/snippet}
      </UndockTabs>
    </Undock>
  </main>
</ThemeRoot>
