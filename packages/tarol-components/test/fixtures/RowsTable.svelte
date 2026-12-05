<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { DataTable, type Column } from '../../src/lib/index.js';

  interface System {
    id: string;
    name: string;
    components: number;
    owners: string;
  }
  const props: { rows: System[] } = $props();
  let sort = $state<string | undefined>(undefined);
  let direction = $state<'ascending' | 'descending' | undefined>(undefined);
  const columns: Column<System>[] = [
    { key: 'name', header: 'Name', text: (r) => r.name, sortBy: (r) => r.name },
    {
      key: 'components',
      header: 'Components',
      align: 'end',
      text: (r) => String(r.components),
      sortBy: (r) => r.components,
      sortFirst: 'descending',
    },
    { key: 'owners', header: 'Owners', text: (r) => r.owners, wrap: true },
  ];
</script>

<ThemeRoot>
  <main>
    <DataTable
      rows={props.rows}
      {columns}
      caption="Systems"
      rowKey={(r) => r.id}
      bind:sort
      bind:sortDirection={direction}
    />
    <output data-testid="sort">{sort} {direction}</output>
  </main>
</ThemeRoot>
