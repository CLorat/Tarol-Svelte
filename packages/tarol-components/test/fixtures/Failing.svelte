<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ThemeRoot } from '@clorat/tarol-design';
  import { list, query, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { QueryState } from '../../src/lib/index.js';

  /** `rows`: a list instead of the view. */
  const props: { client: TarolClient; rows?: boolean } = $props();
  setTarol(untrack(() => props.client));
  const view = query<{ title: string }>(() => (props.rows ? null : { path: '/auctions/a' }));
  const rows = list<{ title: string }>(() => (props.rows ? { path: '/auctions' } : null));
</script>

<ThemeRoot>
  {#if props.rows}
    <QueryState state={rows}><p>{rows.items.length}</p></QueryState>
  {:else}
    <QueryState state={view}><p>{view.value?.title}</p></QueryState>
  {/if}
</ThemeRoot>
