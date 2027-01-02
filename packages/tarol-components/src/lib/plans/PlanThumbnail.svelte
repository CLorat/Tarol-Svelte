<!--
  @component
  The small picture of a whole sheet, and below it its name: for a row of a thing's drawings, each of which opens its plan at that
  sheet (`sheet` of PlanView). It loads the small picture where there is one, and where a function fetches it, that is called once
  the picture is in view; several that show the same sheet share it below a component that calls `sharePlanPictures()`. It fills
  the element around it, up to 20rem.
-->
<script module lang="ts">
  import type { PlanSheet } from './plan.js';

  /** The props of PlanThumbnail. */
  export interface PlanThumbnailProps {
    /** The sheet. */
    sheet: PlanSheet;
    /** The name of the plan, e.g. "Building 2": it stands before that of the sheet. */
    plan?: string | undefined;
    /** The address of the plan at this sheet. */
    href?: string | undefined;
    /** Opens the plan at this sheet, where there is no address. */
    onopen?: (() => void) | undefined;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import SheetPicture from './SheetPicture.svelte';
  import { words } from './words.js';

  let { sheet, plan, href, onopen }: PlanThumbnailProps = $props();
  const say = words();
  const name = $derived(plan === undefined ? sheet.name : `${plan}, ${sheet.name}`);
  let link = $state<HTMLElement>();
</script>

<!-- one element, whatever it has to say: a cell of a grid -->
<div class="t-thumbnail-all">
  <SheetPicture {sheet} {name} {say} back={() => link}>
    {#snippet around(picture: Snippet)}
      {#snippet content()}
        <!-- a long strip is no thread, and a high one isn't as high as the window -->
        <span class="t-thumbnail-view" style:aspect-ratio={Math.min(4, Math.max(0.5, sheet.width / sheet.height))}>
          {@render picture()}
        </span>
        <span class="t-thumbnail-name">{name}</span>
      {/snippet}
      {#if href !== undefined}
        <a bind:this={link} class="t-thumbnail" {href} aria-label={say('plan.openNamed', { name })}>
          {@render content()}
        </a>
      {:else if onopen}
        <button
          bind:this={link}
          type="button"
          class="t-thumbnail"
          aria-label={say('plan.openNamed', { name })}
          onclick={onopen}
        >
          {@render content()}
        </button>
      {:else}<div class="t-thumbnail">{@render content()}</div>{/if}
    {/snippet}
  </SheetPicture>
</div>

<style>
  .t-thumbnail-all {
    position: relative;
    display: grid;
    gap: var(--t-space-2);
    align-content: start;
    inline-size: 100%;
    max-inline-size: 20rem;
  }
  .t-thumbnail {
    display: block;
    inline-size: 100%;
    padding: 0;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
    text-align: start;
    text-decoration: none;
    overflow: hidden;
  }
  :is(a, button).t-thumbnail {
    cursor: pointer;
  }
  :is(a, button) > .t-thumbnail-name {
    color: var(--t-color-accent);
    text-decoration: underline;
  }
  .t-thumbnail-view {
    display: block;
    background: #fff;
  }
  .t-thumbnail-name {
    display: block;
    padding: var(--t-space-2) var(--t-space-3);
    font-size: var(--t-text-sm);
    overflow-wrap: anywhere;
  }
</style>
