<!-- The buttons that zoom, over a corner of the sheet: for who places, and who compares two drawings. -->
<script lang="ts">
  import { Button } from '@clorat/tarol-design';
  import type { PanZoom } from './pan-zoom.svelte.js';
  import type { Say } from './words.js';

  let { look, say }: { look: PanZoom; say: Say } = $props();
</script>

<div>
  {#each [{ says: 'plan.zoomIn', by: 1.5 }, { says: 'plan.zoomOut', by: 1 / 1.5 }, { says: 'plan.fit', by: 0 }] as const as z (z.says)}
    <Button
      variant="secondary"
      aria-label={say(z.says)}
      title={say(z.says)}
      onclick={() => {
        if (z.by > 0) look.by(z.by);
        else look.fit();
      }}
    >
      {#if z.by > 1}+{:else if z.by > 0}−{:else}<span></span>{/if}
    </Button>
  {/each}
</div>

<style>
  div {
    position: absolute;
    inset-block-start: var(--t-space-2);
    inset-inline-end: var(--t-space-2);
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
  }
  /* a sheet in its frame */
  span {
    inline-size: 0.8em;
    block-size: 0.6em;
    border: 2px solid;
  }
</style>
