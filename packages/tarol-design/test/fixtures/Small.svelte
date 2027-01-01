<!-- Long lists and long words in a small window: a Combobox and a MenuButton of 40 entries, and a Dialog with a Combobox. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Button, Combobox, Dialog, MenuButton, ThemeRoot } from '../../src/lib/index.js';

  let {
    title = 'Filter',
    top = 0,
    initial = null,
    left = 0,
    label = 'Artist',
    entries,
  }: {
    title?: string;
    top?: number;
    initial?: string | null;
    /** Where the menu's button begins. */
    left?: number;
    /** The label of the first box. */
    label?: string;
    /** The labels of the menu, instead of the 40. */
    entries?: readonly string[];
  } = $props();
  const artists = Array.from({ length: 40 }, (_, i) => ({ value: String(i), label: `Artist ${String(i + 1)}` }));
  let artist = $state<string | null>(untrack(() => initial));
  let chosen = $state<string | undefined>();
  let open = $state(false);
</script>

<ThemeRoot>
  <main style:padding-top="{top}px" style:height="2000px">
    <Combobox {label} options={artists} bind:value={artist} />
    <div style:margin-left="{left}px">
      <MenuButton
        items={entries?.map((e, i) => ({ id: String(i), label: e, disabled: e === 'Away' })) ??
          artists.map((a) => ({ id: a.value, label: a.label }))}
        onselect={(id) => (chosen = id)}
      >
        Actions
      </MenuButton>
    </div>
    <Button onclick={() => (open = true)}>Open</Button>
    <output data-testid="values">{JSON.stringify({ artist, chosen })}</output>
    <Dialog bind:open {title}>
      <Combobox label="Painter" options={artists} bind:value={artist} />
    </Dialog>
  </main>
</ThemeRoot>
