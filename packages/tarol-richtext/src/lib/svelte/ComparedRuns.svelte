<!-- The words of a line that was changed, marked by an element and a word for who can't see it, not only by a colour. -->
<script lang="ts">
  import { VisuallyHidden } from '@clorat/tarol-design';
  import type { TextRunChange } from '../form/comparison.js';
  import type { Drawing } from './drawing.js';
  import type { Say } from './say.js';
  import ViewRuns from './ViewRuns.svelte';

  let { words, part, say, look }: { words: readonly TextRunChange[]; part: string; say: Say; look: Drawing } = $props();
  /** The word before the first of several of the same sort. */
  const first = (i: number): boolean => words[i - 1]?.op !== words[i]?.op;
</script>

{#snippet marked({ op, run }: TextRunChange, i: number)}{#if first(i)}<VisuallyHidden>
      {say(`compare.word.${op}`)}&nbsp;
    </VisuallyHidden>{/if}<ViewRuns
    runs={[run]}
    {part}
    {say}
    {look}
  />{#if run.link !== undefined && op !== 'look'}<small>
      &nbsp;({say('compare.leads', { address: run.link })})
    </small>{/if}{/snippet}

{#each words as change, i (i)}{#if change.op === 'added'}<ins>
      {@render marked(change, i)}
    </ins>{:else if change.op === 'removed'}<del>{@render marked(change, i)}</del>{:else if change.op === 'look'}<span
      class="t-other"
    >
      {@render marked(change, i)}
    </span>{:else}<ViewRuns runs={[change.run]} {part} {say} {look} />{/if}{/each}

<style>
  small {
    font-size: 0.8em;
  }
  .t-other {
    text-decoration: underline dotted;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.2em;
  }
</style>
