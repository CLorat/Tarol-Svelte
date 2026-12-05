<script lang="ts">
  import { Select, ThemeRoot } from '../../src/lib/index.js';

  let region = $state<string | null>('SH');
  let changes = $state<string[]>([]);
  const states = [
    { value: 'HH', label: 'Hamburg' },
    { value: 'SH', label: 'Schleswig-Holstein' },
  ];
</script>

<ThemeRoot locale="en">
  <main>
    <Select
      label="State"
      options={states}
      anyLabel="All states"
      bind:value={region}
      onchange={(e) => (changes = [...changes, e.currentTarget.value])}
    />
    <output data-testid="values">{JSON.stringify({ state: region, changes })}</output>
  </main>
</ThemeRoot>
