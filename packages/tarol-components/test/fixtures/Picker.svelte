<!-- A box of an app's own over a list of the server, which is asked a moment after the last letter. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { Combobox, ThemeRoot } from '@clorat/tarol-design';
  import { list, setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';

  const props: { client: TarolClient; wait: number } = $props();
  setTarol(untrack(() => props.client));
  let typed = $state('');
  let asked = $state('');
  let chosen = $state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const found = list<{ id: string; name: string }>(() =>
    asked === '' ? null : { path: '/people', query: { q: asked } },
  );
</script>

<ThemeRoot locale="en">
  <Combobox
    label="Person"
    options={found.items.map((p) => ({ value: p.id, label: p.name }))}
    filter={false}
    more={false}
    loading={found.loading || typed !== asked}
    bind:value={chosen}
    onquery={(text) => {
      typed = text;
      clearTimeout(timer);
      timer = setTimeout(() => (asked = typed), props.wait);
    }}
  />
  <p data-testid="chosen">{chosen ?? 'nobody'}</p>
</ThemeRoot>
