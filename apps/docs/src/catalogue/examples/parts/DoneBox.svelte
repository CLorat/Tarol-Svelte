<!-- An own kind of the demo: the box of an item that can be ticked off. -->
<script lang="ts">
  import type { Drawn } from '@clorat/tarol-richtext/editor';

  const drawn: Drawn = $props();
</script>

<input
  type="checkbox"
  aria-label="Done"
  tabindex="-1"
  disabled={!drawn.editing}
  checked={drawn.data['done'] === true}
  onchange={(e) => {
    drawn.set(e.currentTarget.checked ? { done: true } : null);
  }}
/>
