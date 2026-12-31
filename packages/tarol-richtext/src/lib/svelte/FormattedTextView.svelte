<!--
  @component
  A formatted text to be read: headings, lists with their numbers, tables, pictures, links and the application's own kinds, in
  the same look as in the editor, without loading it. Nothing in a text becomes markup, and only a checked web address a link.
  What a target is called comes from `names`, where it leads from `href`; without a name it is said as its kind in brackets.
  A picture opens as large as the window. It can be printed.
-->
<script module lang="ts">
  import type { Extension } from '../extension.js';
  import type { FormattedText, Names } from '../form/types.js';
  import type { Picture } from '../pictures.js';
  import type { Styles } from '../view/style.js';

  /** The props of FormattedTextView. */
  export interface FormattedTextViewProps {
    /** The text. */
    text: FormattedText;
    /** What the targets are called for this reader, and as `image` the pictures without a description. */
    names?: Names | undefined;
    /** The application's own kinds; one that isn't given shows its words. */
    kinds?: readonly Extension[] | undefined;
    /** What the styles look like, by their key. */
    styles?: Styles | undefined;
    /** The rank of the first heading, for a text below a heading of the page: 2 (the default) makes `h2` to `h4`. */
    rank?: 1 | 2 | 3 | 4 | undefined;
    /** Where a picture is. Without it only its description is shown. */
    image?: ((id: string) => Promise<Picture>) | undefined;
    /** Where a target leads (`#/assets/a1`); without an answer it is words. */
    href?: ((target: string, id: string) => string | undefined) | undefined;
    /** The language of the text. */
    lang?: string | undefined;
    /** Whether a picture opens as large as the window. Default: true. */
    enlarge?: boolean | undefined;
  }
</script>

<script lang="ts">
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
      {#snippet line(at)}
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
