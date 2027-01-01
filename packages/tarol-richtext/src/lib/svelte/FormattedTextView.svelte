<!--
  @component
  A formatted text to be read: headings, lists with their numbers, tables, pictures, links and the application's own kinds, in
  the same look as in the editor, without loading it. Nothing in a text becomes markup, and only a checked web address a link.
  What a target is called comes from `names`, where it leads from `href`; without a name it is said as its kind in brackets.
  A picture opens as large as the window. It can be printed.
-->
<script lang="ts">
  import type { FormattedTextViewProps } from './props.js';
  import { outline } from '../form/lists.js';
  import { style } from '../view/style.js';
  import { wordsOf } from './say.js';
  import TextLook from './TextLook.svelte';
  import ViewNodes from './ViewNodes.svelte';
  import ViewPart from './ViewPart.svelte';
  import { viewWords } from './words-view.js';

  let {
    text,
    names = {},
    kinds = [],
    styles = {},
    rank = 2,
    image,
    href,
    lang,
    enlarge = true,
  }: FormattedTextViewProps = $props();
  const say = wordsOf(viewWords);
  const id = $props.id();
  const look = $derived({ names, kinds, styles, rank, image, href, enlarge });
  const nodes = $derived(outline(text.parts));
  let root = $state<HTMLDivElement>();
  $effect.pre(() => {
    if (root) return style(root, styles);
    return undefined;
  });
</script>

{#if text.v === 1}
  <TextLook still data-richtext={id} {lang} bind:element={root}>
    <ViewNodes {nodes}>
      {#snippet line(at: number)}
        {const part = $derived(text.parts[at])}
        {#if part}<ViewPart {part} {say} {look} />{/if}
      {/snippet}
    </ViewNodes>
  </TextLook>
{:else}
  <p class="t-newer">{say('newerText')}</p>
{/if}

<style>
  .t-newer {
    margin: 0;
    color: var(--t-color-fg-muted);
  }
</style>
