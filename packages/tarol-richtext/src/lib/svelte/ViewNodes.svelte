<!-- The lists of a text: an item with all that belongs to it. Each line itself is drawn by whoever knows it. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { isOwn, type OutlineItem, type OutlineList, type OutlineNode } from '../form/lists.js';
  import Self from './ViewNodes.svelte';

  let { nodes, line }: { nodes: readonly OutlineNode[]; line: Snippet<[at: number]> } = $props();
</script>

{#snippet items(list: OutlineList)}
  {#each list.items as item, i (i)}
    {@render li(item)}
  {/each}
{/snippet}

{#snippet li(item: OutlineItem)}
  <li value={item.number || undefined}>
    {#if item.at >= 0}{@render line(item.at)}{/if}
    {#if item.under.length > 0}<Self nodes={item.under} {line} />{/if}
  </li>
{/snippet}

{#each nodes as node, i (i)}
  {#if typeof node === 'number'}{@render line(node)}
  {:else if node.list === 'number'}<ol type={node.type}>{@render items(node)}</ol>
  {:else}<ul data-kind={isOwn(node.list) ? node.list : undefined}>{@render items(node)}</ul>{/if}
{/each}
