<script lang="ts">
  import { Button, Dialog, ThemeRoot } from '../../src/lib/index.js';

  // what a test doesn't say stays the dialog's own default
  let { dismissible, closeOnBackdrop }: { dismissible?: boolean; closeOnBackdrop?: boolean } = $props();
  let open = $state(false);
  let closedCount = $state(0);
</script>

<ThemeRoot>
  <main>
    <Button onclick={() => (open = true)}>Open</Button>
    <output data-testid="closed">{closedCount}</output>
    <Dialog bind:open title="Delete auction" {dismissible} {closeOnBackdrop} onclose={() => closedCount++}>
      <p>The auction is deleted for everyone.</p>
      <input type="file" aria-label="Proof" />
      {#snippet footer()}
        <Button variant="secondary" onclick={() => (open = false)}>Keep</Button>
        <Button variant="danger">Delete</Button>
      {/snippet}
    </Dialog>
  </main>
</ThemeRoot>
