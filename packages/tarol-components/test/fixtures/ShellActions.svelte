<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { AppShell } from '../../src/lib/index.js';
</script>

<!-- an app's own search in the header, as Tarol Atlas has it: a label and a field with a placeholder -->
<ThemeRoot locale="en">
  <AppShell title="Landscape catalogue" navLabel="Main">
    {#snippet actions()}
      <label>Find <input type="search" size="40" placeholder="A system, component, account …" /></label>
    {/snippet}
    {#snippet nav()}<a href="#/systems">Systems</a>{/snippet}
    <p>Content</p>
  </AppShell>
</ThemeRoot>
