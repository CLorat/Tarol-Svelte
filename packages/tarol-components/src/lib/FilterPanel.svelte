<!--
  @component
  Internal (ListScreen's filter chips): a button that opens a panel on the native `popover` (light dismiss, Escape). On a
  wide screen the panel hangs below its button; below 40rem it is a sheet at the bottom of the screen. Focus moves into
  the panel when it opens and back to the button when it closes.
-->
<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { on } from 'svelte/events';

  interface Props {
    /** The panel's heading, its accessible name. */
    title: string;
    /** The button's content. */
    trigger: Snippet;
    /** The panel's content; `close()` closes it and returns focus to the button. */
    children: Snippet<[() => void]>;
    /** The button's accessible name when its content is no text (an icon). */
    triggerLabel?: string | undefined;
    /** Classes of the button. */
    triggerClass?: string | undefined;
    /** Marks the button as standing for an active filter. */
    active?: boolean | undefined;
    /** The panel's width on a wide screen. Default `18rem`. */
    width?: string | undefined;
  }

  let { title, trigger, children, triggerLabel, triggerClass, active = false, width = '18rem' }: Props = $props();
  const id = $props.id();
  let button = $state<HTMLButtonElement>();
  let panel = $state<HTMLDivElement>();
  let open = $state(false);

  function place(): void {
    // the window the panel is in: a list can stand in a window of its own (Undock)
    const view = panel?.ownerDocument.defaultView;
    if (!button || !panel || !view) return;
    if (view.matchMedia('(max-width: 40rem)').matches) {
      panel.style.removeProperty('top');
      panel.style.removeProperty('left');
      return;
    }
    const r = button.getBoundingClientRect();
    const w = panel.offsetWidth;
    panel.style.top = `${String(Math.round(r.bottom + 4))}px`;
    panel.style.left = `${String(Math.round(Math.max(8, Math.min(r.left, view.innerWidth - w - 8))))}px`;
  }

  $effect(() => {
    const view = panel?.ownerDocument.defaultView;
    return open && view ? on(view, 'resize', place) : undefined;
  });

  async function toggled(e: ToggleEvent): Promise<void> {
    open = e.newState === 'open';
    if (open) {
      place();
      await tick(); // the content renders once open
      // the first of these, in this order: a selector list would pick the first in the document ("All" before the chosen)
      const first = ['[data-autofocus]', 'input', '[aria-checked="true"]', 'button', 'select']
        .map((q) => panel?.querySelector<HTMLElement>(q))
        .find((e) => e != null);
      first?.focus();
    } else {
      const at = button?.ownerDocument.activeElement ?? null;
      if (panel?.contains(at) || at?.localName === 'body') button?.focus();
    }
  }

  function close(): void {
    if (panel?.matches(':popover-open')) panel.hidePopover();
    button?.focus();
  }
</script>

<button
  bind:this={button}
  type="button"
  class={['t-fp-trigger', triggerClass]}
  class:t-fp-active={active}
  aria-haspopup="dialog"
  aria-expanded={open}
  aria-controls="{id}-panel"
  aria-label={triggerLabel}
  onclick={() => panel?.togglePopover()}
>
  {@render trigger()}
</button>
<div
  bind:this={panel}
  id="{id}-panel"
  class="t-fp"
  style:--t-fp-width={width}
  popover="auto"
  role="dialog"
  tabindex="-1"
  aria-labelledby="{id}-title"
  ontoggle={(e) => void toggled(e)}
  onkeydown={(e) => {
    // keys inside the panel are its own, not a surrounding grid's (DataTable's arrow keys in a column header)
    if (e.key !== 'Escape') e.stopPropagation();
  }}
>
  <p id="{id}-title" class="t-fp-title">{title}</p>
  {#if open}{@render children(close)}{/if}
</div>

<style>
  .t-fp-trigger {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  .t-fp {
    position: fixed;
    inset: auto;
    margin: 0;
    box-sizing: border-box;
    inline-size: var(--t-fp-width);
    max-block-size: min(28rem, 70vh);
    overflow: auto;
    padding: var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    box-shadow: var(--t-shadow-3);
  }
  .t-fp-title {
    margin: 0 0 var(--t-space-2);
    font-weight: var(--t-weight-medium);
  }
  @media (max-width: 40rem) {
    .t-fp {
      inset: auto 0 0 0;
      inline-size: 100%;
      max-block-size: 75vh;
      border-radius: var(--t-radius-3) var(--t-radius-3) 0 0;
      padding: var(--t-space-4);
      padding-block-end: max(var(--t-space-4), env(safe-area-inset-bottom));
    }
    .t-fp::backdrop {
      background: var(--t-color-backdrop);
    }
  }
</style>
