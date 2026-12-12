<script lang="ts">
  import {
    filterChoices,
    ListQuery,
    ListScreen,
    type ChosenValue,
    type Column,
    type ListFilter,
  } from '@clorat/tarol-components';

  // the query bar in ListScreen's `query` snippet, bound to the same `chosen` and `search` as the chips:
  // try `movement:impressionism,realism works` or a chip
  interface Painter {
    id: string;
    name: string;
    movements: string[];
    country: string;
  }
  const rows: Painter[] = [
    { id: 'p1', name: 'Claude Monet', movements: ['Impressionism'], country: 'France' },
    { id: 'p2', name: 'Berthe Morisot', movements: ['Impressionism'], country: 'France' },
    { id: 'p3', name: 'Mary Cassatt', movements: ['Impressionism'], country: 'United States' },
    { id: 'p4', name: 'Paul Cézanne', movements: ['Impressionism', 'Post-Impressionism'], country: 'France' },
    { id: 'p5', name: 'Édouard Manet', movements: ['Realism', 'Impressionism'], country: 'France' },
    { id: 'p6', name: 'Winslow Homer', movements: ['Realism'], country: 'United States' },
  ];
  const columns: Column<Painter>[] = [
    { key: 'name', header: 'Name', text: (r) => r.name, sortBy: (r) => r.name },
    { key: 'movements', header: 'Movements', text: (r) => r.movements.join(', '), wrap: true },
    { key: 'country', header: 'Country', text: (r) => r.country, sortBy: (r) => r.country },
  ];
  const filters: ListFilter<Painter>[] = [
    { key: 'movement', label: 'Movement', values: (r) => r.movements, multiple: true },
    { key: 'country', label: 'Country', values: (r) => [r.country] },
  ];
  const choices = filters.map((f) => ({ ...f, choices: filterChoices(rows, f) }));
  let chosen = $state<Record<string, ChosenValue>>({ movement: ['Realism'] });
  let search = $state<string | null>('');
</script>

<ListScreen
  title="Painters"
  {rows}
  {columns}
  {filters}
  rowKey={(r: Painter) => r.id}
  bind:chosen
  bind:search
  {query}
/>

{#snippet query()}
  <ListQuery filters={choices} bind:chosen bind:search placeholder="movement:realism country:france" />
{/snippet}
