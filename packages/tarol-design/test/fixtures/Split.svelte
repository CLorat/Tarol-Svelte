<script lang="ts">
  import { SplitPane, ThemeRoot } from '../../src/lib/index.js';

  let {
    size = 50,
    direction = 'row',
    width = '800px',
    min,
    max,
    stackBelow,
    only,
    dir = 'ltr',
    onresized,
  }: {
    size?: number;
    direction?: 'row' | 'column';
    width?: string;
    min?: number;
    max?: number;
    stackBelow?: number;
    only?: 'start' | 'end' | undefined;
    dir?: 'ltr' | 'rtl';
    onresized?: (size: number) => void;
  } = $props();
</script>

<ThemeRoot motion="reduce">
  <main {dir}>
    <div data-testid="box" style:width style:height="400px">
      <SplitPane label="Width of the list" bind:size {direction} {min} {max} {stackBelow} {only} {onresized}>
        {#snippet start()}
          <div data-testid="start">
            <h1>List</h1>
            <input aria-label="Search" />
          </div>
        {/snippet}
        {#snippet end()}<div data-testid="end"><p>Detail</p></div>{/snippet}
      </SplitPane>
    </div>
    <output data-testid="size">{Math.round(size)}</output>
  </main>
</ThemeRoot>
