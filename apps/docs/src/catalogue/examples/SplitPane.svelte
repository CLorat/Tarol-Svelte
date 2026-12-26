<script lang="ts">
  import { SplitPane } from '@clorat/tarol-design';
  let size = $state(35);
</script>

<!-- it fills its container's height; store the size in `onresized` if it should last -->
<div style:height="12rem">
  <SplitPane label="Width of the list" bind:size min={20} max={70} stackBelow={320}>
    {#snippet start()}
      <ul>
        <li>Water Lilies</li>
        <li>The Cradle</li>
      </ul>
    {/snippet}
    {#snippet end()}<p>The list has {Math.round(size)} % of the width.</p>{/snippet}
  </SplitPane>
</div>
