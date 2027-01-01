<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { AppShell } from '../../src/lib/index.js';

  interface Props {
    navPosition?: 'side' | 'bottom' | undefined;
    /** Further entries of the menu, the first of them one long word. */
    more?: number | undefined;
    /** Lines of the page. */
    lines?: number | undefined;
    foot?: boolean | undefined;
  }
  const { navPosition, more = 0, lines = 40, foot = false }: Props = $props();
  const items = $derived([
    ...['Today', 'Children', 'Attendance', 'Messages', 'More'],
    ...Array.from({ length: more }, (_, i) => (i === 0 ? 'Kindertagespflegeperson'.repeat(3) : `Entry ${String(i)}`)),
  ]);
</script>

{#snippet user()}<span>Ada</span>{/snippet}

<ThemeRoot>
  <AppShell title="Tatalu" navLabel="Main" {navPosition} navFoot={foot ? user : undefined}>
    {#snippet nav()}
      <ul>
        {#each items as item, i (item)}<li>
            <a href="#{item}" aria-current={i === 0 ? 'page' : undefined}>{item}</a>
          </li>{/each}
      </ul>
    {/snippet}
    <h1>Today</h1>
    {#each { length: lines } as _, i (i)}<p>
        Line {i}: a long word Kindertagespflegeperson stays inside the page.
      </p>{/each}
    <p data-testid="last">The last line</p>
  </AppShell>
</ThemeRoot>
