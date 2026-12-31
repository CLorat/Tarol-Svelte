<!-- An own kind of the demo: the box of an item that can be ticked off. -->
<script lang="ts">
  import type { Drawn } from '@clorat/tarol-richtext/editor';

  let { data, editing, set }: Drawn = $props();
</script>

<input
  type="checkbox"
  aria-label="Done"
  tabindex="-1"
  disabled={!editing}
  checked={data['done'] === true}
  onchange={(e) => {
    set(e.currentTarget.checked ? { done: true } : null);
  }}
/>
