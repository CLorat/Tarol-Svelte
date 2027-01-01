<!-- The lines of a cell. -->
<script lang="ts">
  import { outline } from '../form/lists.js';
  import type { Line } from '../form/types.js';
  import type { Drawing } from './drawing.js';
  import type { Say } from './say.js';
  import ViewNodes from './ViewNodes.svelte';
  import ViewRuns from './ViewRuns.svelte';

  let { lines, part, say, look }: { lines: readonly Line[]; part: string; say: Say; look: Drawing } = $props();
</script>

<ViewNodes nodes={outline(lines)}>
  {#snippet line(at: number)}
    <p dir="auto" data-style={lines[at]?.style}><ViewRuns runs={lines[at]?.runs ?? []} {part} {say} {look} /></p>
  {/snippet}
</ViewNodes>
