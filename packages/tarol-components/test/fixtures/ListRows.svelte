<script lang="ts">
  import { en, ThemeRoot } from '@clorat/tarol-design';
  import { ListScreen, type Column, type ListFilter, type ListTabModel } from '../../src/lib/index.js';

  interface System {
    id: string;
    name: string;
    frameworks: string[];
    components: number;
  }
  const props: { rows: System[]; tabs?: ListTabModel[] } = $props();
  let chosen = $state<Record<string, string | null>>({});
  let tab = $state('*');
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
    {
      key: 'size',
      label: 'Size',
      values: (r) => [r.components >= 5 ? 'large' : 'small'],
      textOf: (v) => (v === 'large' ? 'Large' : 'Small'),
    },
  ];
</script>

<ThemeRoot locale="en" messages={[{ 'tab.SystemsScreen.svelte': 'On Svelte' }, en]}>
  <main>
    <ListScreen
      title="Systems"
      rows={props.rows}
      {columns}
      {filters}
      rowKey={(r) => r.id}
      csv="systems"
      tabs={props.tabs}
      bind:chosen
      bind:tab
    />
    <output data-testid="chosen">{JSON.stringify(chosen)}</output>
    <output data-testid="tab">{tab}</output>
  </main>
</ThemeRoot>
