<script lang="ts">
  import { ThemeRoot, Undock } from '@clorat/tarol-design';
  import { ListScreen } from '../../src/lib/index.js';

  let undocked = $state(false);
  let rows = $state.raw([
    { id: 's1', name: 'Billing', language: 'dotnet' },
    { id: 's2', name: 'Atlas', language: 'svelte' },
    { id: 's3', name: 'Search', language: 'dotnet' },
  ]);
</script>

<ThemeRoot motion="reduce">
  <button type="button" onclick={() => (undocked = true)}>Open</button>
  <button type="button" onclick={() => (rows = rows.slice(0, -1))}>Remove the last</button>
  <Undock title="Systems" bind:undocked width={1000}>
    {#snippet children()}
      <ListScreen
        title="Systems"
        {rows}
        rowKey={(r) => r.id}
        columns={[
          { key: 'name', header: 'Name', text: (r) => r.name },
          { key: 'language', header: 'Language', text: (r) => r.language },
        ]}
        filters={[{ key: 'language', label: 'Language', values: (r) => [r.language] }]}
      />
    {/snippet}
  </Undock>
</ThemeRoot>
