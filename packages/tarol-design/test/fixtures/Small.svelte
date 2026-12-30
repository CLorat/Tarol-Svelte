<!-- Long lists and long words in a small window: a Combobox and a MenuButton of 40 entries, and a Dialog with a Combobox. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Button, Combobox, Dialog, MenuButton, ThemeRoot } from '../../src/lib/index.js';

  let {
    title = 'Filter',
    top = 0,
    initial = null,
  }: { title?: string; top?: number; initial?: string | null } = $props();
  const artists = Array.from({ length: 40 }, (_, i) => ({ value: String(i), label: `Artist ${String(i + 1)}` }));
  let artist = $state<string | null>(untrack(() => initial));
  let chosen = $state<string | undefined>();
  let open = $state(false);
</script>

<ThemeRoot>
  <main style:padding-top="{top}px" style:height="2000px">
    <Combobox label="Artist" options={artists} bind:value={artist} />
    <MenuButton items={artists.map((a) => ({ id: a.value, label: a.label }))} onselect={(id) => (chosen = id)}>
      Actions
    </MenuButton>
    <Button onclick={() => (open = true)}>Open</Button>
    <output data-testid="values">{JSON.stringify({ artist, chosen })}</output>
    <Dialog bind:open {title}>
      <Combobox label="Painter" options={artists} bind:value={artist} />
    </Dialog>
  </main>
</ThemeRoot>
