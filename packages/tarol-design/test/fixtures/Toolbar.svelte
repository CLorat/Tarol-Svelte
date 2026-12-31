<!-- A menu over a text (keepFocus), with boxes to tick, shortcuts, a line and an item drawn by the application. -->
<script lang="ts">
  import { MenuButton, ThemeRoot } from '../../src/lib/index.js';

  let { disabled = false }: { disabled?: boolean } = $props();
  let bold = $state(true);
  let chosen = $state<string[]>([]);
</script>

<ThemeRoot>
  <main>
    <h1>A text</h1>
    <MenuButton
      keepFocus
      aria-label="Look"
      title="How the letters look"
      aria-disabled={disabled}
      items={[
        { id: 'bold', label: 'Bold', checked: bold, hint: 'Ctrl+B' },
        { id: 'italic', label: 'Italic', checked: false },
        { id: 'plain', label: 'Without', separator: true },
      ]}
      onselect={(id) => {
        chosen = [...chosen, id];
        if (id === 'bold') bold = !bold;
      }}
    >
      Aa
      {#snippet item(it)}{#if it.id === 'bold'}<b>{it.label}</b>{:else}{it.label}{/if}{/snippet}
    </MenuButton>
    <textarea aria-label="Text"></textarea>
    <output data-testid="chosen">{chosen.join()}</output>
  </main>
</ThemeRoot>
