<!-- How a formatted text looks: the same while it is written, read and compared. The engine draws its own elements, so all of it is global below the root. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    children?: Snippet | undefined;
    /** Drawn by a component of ours, not by the engine: the blanks of its template are no text. */
    still?: boolean | undefined;
    element?: HTMLDivElement | undefined;
  }

  let { children, still = false, element = $bindable(), ...rest }: Props = $props();
</script>

<div {...rest} class={['t-rich', { 't-still': still }]} bind:this={element}>{@render children?.()}</div>

<style>
  .t-rich {
    line-height: 1.6;
    overflow-wrap: break-word;
  }
  .t-rich.t-still {
    inline-size: 100%;
    white-space: normal;
  }
  .t-rich.t-still :global(:is(p, h1, h2, h3, h4, h5, h6)) {
    white-space: break-spaces;
  }
  .t-rich :global(:is(p, h1, h2, h3, h4, h5, h6, ol, ul, figure, [data-part]:not(p))) {
    margin-block: 0;
  }
  /* the space stands between two things, so a text begins and ends without any */
  .t-rich :global(:is(p, ol, ul, li, figure, [data-part]) + :is(p, ol, ul, li, figure, [data-part])) {
    margin-block-start: 0.5em;
  }
  .t-rich :global(:is(h1, h2, h3, h4, h5, h6)) {
    line-height: 1.3;
    font-weight: var(--t-weight-bold);
  }
  .t-rich :global(:is(h2:not([data-level]), [data-level='1'])) {
    font-size: 1.5em;
  }
  .t-rich :global(:is(h3:not([data-level]), [data-level='2'])) {
    font-size: 1.25em;
  }
  .t-rich :global(:is(h4:not([data-level]), [data-level='3'])) {
    font-size: 1.05em;
  }
  .t-rich :global(* + :is(h1, h2, h3, h4, h5, h6)) {
    margin-block-start: 1.1em;
  }
  .t-rich :global(:is(ol, ul)) {
    padding-inline-start: 1.75em;
  }
  /* said again, because the reset of an application often takes the signs of all lists away */
  .t-rich :global(ol) {
    list-style: decimal;
  }
  .t-rich :global(ol[type='a']) {
    list-style: lower-alpha;
  }
  .t-rich :global(ol[type='i']) {
    list-style: lower-roman;
  }
  .t-rich :global(li::marker) {
    color: var(--t-color-fg-muted);
    font-variant-numeric: tabular-nums;
  }
  .t-rich :global(:is(strong, th)) {
    font-weight: var(--t-weight-bold);
  }
  .t-rich :global(a:not([data-target])) {
    color: var(--t-color-accent);
    text-decoration: underline;
    text-underline-offset: 0.15em;
  }
  .t-rich :global(:is([data-target], [data-inline])) {
    border-color: var(--t-color-border-strong);
    background: var(--t-color-bg-subtle);
    color: inherit;
    text-decoration: none;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  .t-rich :global(a[data-target]) {
    color: var(--t-color-accent);
  }
  .t-rich :global(a[data-target]:hover) {
    text-decoration: underline;
  }
  .t-rich :global(table) {
    font-size: 0.95em;
    line-height: 1.5;
  }
  /* where more of it is: the engine's in the colour of the text looks like a smear */
  .t-rich :global(div:has(> table)) {
    animation-name: t-richtext-more;
  }
  @keyframes -global-t-richtext-more {
    0% {
      box-shadow: inset -0.7em 0 0.5em -0.5em var(--t-color-border-strong);
    }
    1%,
    99% {
      box-shadow:
        inset 0.7em 0 0.5em -0.5em var(--t-color-border-strong),
        inset -0.7em 0 0.5em -0.5em var(--t-color-border-strong);
    }
    to {
      box-shadow: inset 0.7em 0 0.5em -0.5em var(--t-color-border-strong);
    }
  }
  .t-rich :global(:is(td, th)) {
    min-inline-size: 5rem;
    padding: 0.35em 0.6em;
    border-color: var(--t-color-border);
  }
  .t-rich :global(th) {
    background: var(--t-color-bg-subtle);
  }
  .t-rich :global(img) {
    display: block;
    block-size: auto;
    border-radius: var(--t-radius-1);
    background: var(--t-color-bg-muted);
  }
  .t-rich :global(figcaption) {
    margin-block-start: 0.25em;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-rich :global([data-newer]) {
    padding: var(--t-space-2) var(--t-space-3);
    border: 1px dashed var(--t-color-border-strong);
    border-radius: var(--t-radius-1);
    color: var(--t-color-fg-muted);
  }
  @media print {
    .t-rich :global(:is(h1, h2, h3, h4, h5, h6)) {
      break-after: avoid;
    }
    /* a step isn't left alone above its picture or its table */
    .t-rich :global(li > p:first-child:not(:last-child)) {
      break-after: avoid;
    }
    .t-rich :global(:is(figure, tr)) {
      break-inside: avoid;
    }
    .t-rich :global(p) {
      orphans: 2;
      widows: 2;
    }
  }
</style>
