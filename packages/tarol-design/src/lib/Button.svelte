<!--
  @component
  A button. `type` defaults to `button` (never an accidental submit). While `loading` it shows a spinner (`aria-busy`) and does
  nothing (`aria-disabled`), but keeps the focus: a disabled one would lose it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Spinner from './Spinner.svelte';

  interface Props extends HTMLButtonAttributes {
    /** `primary` (default), `secondary`, `danger` or `ghost`. */
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | undefined;
    /** Shows a spinner; the button does nothing and keeps the focus. */
    loading?: boolean | undefined;
    children: Snippet;
  }

  let { variant = 'primary', loading = false, type = 'button', children, ...rest }: Props = $props();
</script>

<button
  {...rest}
  {type}
  class="t-button"
  data-variant={variant}
  aria-disabled={loading || rest['aria-disabled']}
  aria-busy={loading || undefined}
  onclickcapture={(e) => {
    if (loading) {
      // before anybody hears of the click: no submit, no handler of the app
      e.preventDefault();
      e.stopImmediatePropagation();
    } else rest.onclickcapture?.(e);
  }}
>
  {#if loading}<Spinner size="1em" />{/if}
  {@render children()}
</button>

<style>
  .t-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--t-space-2);
    min-height: var(--t-control-height);
    padding: 0 var(--t-space-4);
    border: 1px solid transparent;
    border-radius: var(--t-radius-2);
    font: inherit;
    font-size: var(--t-text-sm);
    font-weight: var(--t-weight-medium);
    cursor: pointer;
    background: var(--t-color-accent);
    color: var(--t-color-accent-fg);
    transition: background var(--t-duration-fast) var(--t-ease);
  }
  .t-button:hover:not(:disabled, [aria-busy]) {
    background: var(--t-color-accent-hover);
  }
  .t-button[data-variant='secondary'] {
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    border-color: var(--t-color-border-strong);
  }
  .t-button[data-variant='secondary']:hover:not(:disabled, [aria-busy]),
  .t-button[data-variant='ghost']:hover:not(:disabled, [aria-busy]) {
    background: var(--t-color-bg-muted);
  }
  .t-button[data-variant='danger'] {
    background: var(--t-color-danger);
    color: var(--t-color-danger-fg);
  }
  .t-button[data-variant='danger']:hover:not(:disabled, [aria-busy]) {
    background: var(--t-color-danger-hover);
  }
  .t-button[data-variant='ghost'] {
    background: transparent;
    color: var(--t-color-fg);
  }
  .t-button:is(:disabled, [aria-busy]) {
    opacity: 0.55;
    cursor: not-allowed;
  }
  /* the tokens are 0 here inside ThemeRoot; this also holds where an app sets its own durations */
  @media (prefers-reduced-motion: reduce) {
    .t-button {
      transition: none;
    }
  }
</style>
