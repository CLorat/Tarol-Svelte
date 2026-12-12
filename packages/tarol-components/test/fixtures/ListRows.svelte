<script lang="ts">
  import { en, ThemeRoot } from '@clorat/tarol-design';
  import {
    filterChoices,
    ListQuery,
    ListScreen,
    type ChosenValue,
    type Column,
    type ListFilter,
    type ListTabModel,
  } from '../../src/lib/index.js';

  interface System {
    id: string;
    name: string;
    frameworks: string[];
    components: number;
  }
  const props: { rows: System[]; tabs?: ListTabModel[]; multiple?: boolean; query?: boolean } = $props();
  let chosen = $state<Record<string, ChosenValue>>({});
  let tab = $state('*');
  let search = $state<string | null>('');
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
  const filters: ListFilter<System>[] = $derived([
    {
      key: 'framework',
      label: 'Framework',
      values: (r) => r.frameworks,
      textOf: (v) => v.toUpperCase(),
      multiple: props.multiple,
    },
    {
      key: 'size',
      label: 'Size',
      values: (r) => [r.components >= 5 ? 'large' : 'small'],
      textOf: (v) => (v === 'large' ? 'Large' : 'Small'),
    },
  ]);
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
      bind:search
      bind:tab
      query={props.query ? bar : undefined}
    />
    {#snippet bar()}
      <ListQuery
        filters={filters.map((f) => ({ ...f, choices: filterChoices(props.rows, f) }))}
        bind:chosen
        bind:search
      />
    {/snippet}
    <output data-testid="chosen">{JSON.stringify(chosen)}</output>
    <output data-testid="tab">{tab}</output>
    <output data-testid="search">{search}</output>
  </main>
</ThemeRoot>
