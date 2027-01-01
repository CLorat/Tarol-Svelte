<!--
  Says that a picture can't be had, or only the small one, with the way to ask for it again. It is there as long as that
  takes: what somebody has pressed keeps the focus, and gives it to `back` once the picture is there.
-->
<script lang="ts">
  import { Button } from '@clorat/tarol-design';
  import { untrack } from 'svelte';
  import type { Shows } from './pictures.js';
  import type { Say } from './words.js';

  let {
    shows,
    name,
    over = false,
    say,
    onagain,
    back,
  }: {
    shows: Shows;
    /** What the picture is of, where several stand side by side. */
    name?: string | undefined;
    /** It stands on the picture, in the corner. */
    over?: boolean;
    say: Say;
    onagain: () => void;
    /** What gets the focus. */
    back?: (() => HTMLElement | null | undefined) | undefined;
  } = $props();
  let root = $state<HTMLElement>();
  const seen = $derived(shows !== 'picture' && shows !== 'loading');
  $effect.pre(() => {
    if (seen) return;
    untrack(() => {
      if (root?.contains(root.ownerDocument.activeElement)) back?.()?.focus({ preventScroll: true });
    });
  });
</script>

<!-- of several in a list nobody wants to hear each -->
<div
  bind:this={root}
  class={['t-plan-missing', { 't-plan-missing-over': over, 't-plan-missing-none': !seen }]}
  role={over ? 'status' : undefined}
>
  {#if seen}
    <small>{say(shows === 'again' ? 'plan.loading' : shows === 'coarse' ? 'plan.coarse' : 'plan.noPicture')}</small>
    <Button
      variant="secondary"
      loading={shows === 'again'}
      aria-label={name === undefined ? undefined : `${say('plan.again')}: ${name}`}
      onclick={onagain}
    >
      {say('plan.again')}
    </Button>
  {/if}
</div>

<style>
  .t-plan-missing {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
    font-size: var(--t-text-sm);
  }
  small {
    font-size: inherit;
  }
  .t-plan-missing-over {
    position: absolute;
    inset-block-start: var(--t-space-2);
    inset-inline-start: var(--t-space-2);
    max-inline-size: calc(100% - 4.5rem);
    padding: var(--t-space-1) var(--t-space-1) var(--t-space-1) var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
  }
  /* it takes no room, and no gap between its neighbours */
  .t-plan-missing-none {
    position: absolute;
    padding: 0;
    border: 0;
  }
  @media print {
    .t-plan-missing > :global(button) {
      display: none;
    }
  }
</style>
