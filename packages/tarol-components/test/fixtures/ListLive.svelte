<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { ThemeRoot } from '@clorat/tarol-design';
  import { list, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { ListScreen, type Column, type ListFilter } from '../../src/lib/index.js';
  import type { Row } from '../fake.js';

  const props: { client: TarolClient; searchIn?: readonly string[] } = $props();
  setTarol(untrack(() => props.client));
  let chosen = $state<Record<string, string | null>>({});
  let search = $state('');
  let sort = $state<string | undefined>('Title');
  const auctions = list<Row>(
    () => ({
      path: '/auctions',
      query: { sort, q: search || undefined, status: chosen['status'] ?? undefined, limit: 2 },
    }),
    { revalidateOnFocus: false },
  );
  const columns: Column<Row>[] = [
    { key: 'title', header: 'Title', text: (r) => r.title, sort: { value: 'Title', direction: 'ascending' } },
    { key: 'bids', header: 'Bids', text: (r) => String(r.bids), sortBy: (r) => -r.bids },
  ];
  const filters: ListFilter<Row>[] = [
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'Open', label: 'Open' },
        { value: 'Closed', label: 'Closed' },
      ],
    },
  ];
</script>

<ThemeRoot locale="en">
  <main>
    <ListScreen
      title="Auctions"
      list={auctions}
      {columns}
      {filters}
      rowKey={(r) => r.id}
      csv="auctions"
      searchIn={props.searchIn}
      bind:search
      bind:chosen
      bind:sort
    />
  </main>
</ThemeRoot>
