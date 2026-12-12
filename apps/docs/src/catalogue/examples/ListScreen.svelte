<script lang="ts">
  import { ListScreen, type ChosenValue, type Column, type ListFilter } from '@clorat/tarol-components';

  // rows the app computed (a join, a count): ListScreen filters, searches, sorts and exports them in the browser
  interface Painter {
    id: string;
    name: string;
    movements: string[];
    works: number;
  }
  const rows: Painter[] = [
    { id: 'p1', name: 'Claude Monet', movements: ['Impressionism'], works: 2500 },
    { id: 'p2', name: 'Berthe Morisot', movements: ['Impressionism'], works: 850 },
    { id: 'p3', name: 'Mary Cassatt', movements: ['Impressionism'], works: 1100 },
    { id: 'p4', name: 'Paul Cézanne', movements: ['Impressionism', 'Post-Impressionism'], works: 1300 },
    { id: 'p5', name: 'Édouard Manet', movements: ['Realism', 'Impressionism'], works: 430 },
  ];
  const columns: Column<Painter>[] = [
    { key: 'name', header: 'Name', text: (r) => r.name, sortBy: (r) => r.name },
    { key: 'movements', header: 'Movements', text: (r) => r.movements.join(', '), wrap: true },
    {
      key: 'works',
      header: 'Works',
      align: 'end',
      text: (r) => String(r.works),
      sortBy: (r) => r.works,
      sortFirst: 'descending',
    },
  ];
  const filters: ListFilter<Painter>[] = [{ key: 'movement', label: 'Movement', values: (r) => r.movements }];
  let chosen = $state<Record<string, ChosenValue>>({});
  let sort = $state<string | undefined>('works');
</script>

<ListScreen
  title="Painters"
  {rows}
  {columns}
  {filters}
  rowKey={(r: Painter) => r.id}
  csv="painters"
  bind:chosen
  bind:sort
/>
