<!--
  @component
  Internal (Undock): the content of the other window. Undock copies the attributes of the app's ThemeRoot onto the outer
  element. The app's notifications show here too: what somebody does in this window is answered in it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Toaster from './Toaster.svelte';

  interface Props {
    /** The part. */
    children: Snippet<[boolean]>;
    /** Whether a ThemeRoot is above the Undock. */
    themed: boolean;
  }

  const { children, themed }: Props = $props();
</script>

<div>
  <div class="t-undocked">{@render children(true)}</div>
  {#if themed}<Toaster />{/if}
</div>

<style>
  :global(body:has(> div > .t-undocked)) {
    margin: 0;
  }
  .t-undocked {
    box-sizing: border-box;
    min-height: 100vh;
    padding: var(--t-space-4);
  }
</style>
