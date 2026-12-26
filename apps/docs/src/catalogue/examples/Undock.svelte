<script lang="ts">
  import { Button, Undock } from '@clorat/tarol-design';
  let undocked = $state(false);
  // outside the part, so both windows show the same and it survives the move
  let bids = $state(0);
</script>

<Undock title="Bids" bind:undocked width={480} height={320}>
  {#snippet children(out)}
    <p>{bids} bids, shown in {out ? 'a window of their own' : 'the page'}.</p>
    <Button onclick={() => bids++}>Bid</Button>
    {#if !out}
      <Button variant="secondary" onclick={() => (undocked = true)}>Open in its own window</Button>
    {/if}
  {/snippet}
</Undock>
