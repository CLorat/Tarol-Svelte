<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { ListScreen, type Column, type ListFilter } from '../../src/lib/index.js';

  interface System {
    id: string;
    name: string;
    frameworks: string[];
    components: number;
  }
  const props: { rows: System[] } = $props();
  let chosen = $state<Record<string, string | null>>({});
  const columns: Column<System>[] = [
    { key: 'name', header: 'Name', text: (r) => r.name, sortBy: (r) => r.name },
    { key: 'frameworks', header: 'Frameworks', text: (r) => r.frameworks.join(', '), wrap: true },
    {
      key: 'components',
      header: 'Components',
      align: 'end',
      text: (r) => String(r.components),
      sortBy: (r) => r.components,
      sortFirst: 'descending',
    },
  ];
  const filters: ListFilter<System>[] = [
    { key: 'framework', label: 'Framework', values: (r) => r.frameworks, textOf: (v) => v.toUpperCase() },
  ];
</script>

<ThemeRoot locale="en">
  <main>
    <ListScreen title="Systems" rows={props.rows} {columns} {filters} rowKey={(r) => r.id} csv="systems" bind:chosen />
    <output data-testid="chosen">{JSON.stringify(chosen)}</output>
  </main>
</ThemeRoot>
