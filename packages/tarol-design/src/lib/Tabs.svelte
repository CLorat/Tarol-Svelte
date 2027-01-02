<!--
  @component
  Tabs (WAI-ARIA APG tabs, automatic activation): one tab stop for the tab list; Arrow Left/Right move and select (wrapping),
  Home/End go to the first and last tab. Only the selected panel is rendered; it is focusable so its content can be reached
  with Tab. A panel that goes is asked first, by a `t-leave` event: a form of tarol-components in it with something unsaved
  asks the person. More tabs than fit scroll inside the tab list; the focused tab scrolls into view. Panels named in `keep` stay
  alive (hidden) while another tab is selected. For panels in windows of their own see UndockTabs.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { TabItem } from './tab-item.js';

  interface Props {
    /** The tabs, in order. */
    tabs: readonly TabItem[];
    /** The selected tab's id (bindable). Default: the first tab. */
    selected?: string | undefined;
    /** The tab list's accessible name (already translated). */
    label: string;
    /** Renders the selected panel; receives the selected id. */
    children: Snippet<[string]>;
    /**
     * The ids of the panels that keep their state while they are not selected: they stay rendered, hidden. With `keep` each
     * tab has a panel of its own; without it one panel shows the selected tab's content. Give an array from the start.
     */
    keep?: readonly string[] | undefined;
    /** Buttons beside the tabs, for the selected panel; receives the selected id. */
    actions?: Snippet<[string]> | undefined;
    /** Called after the selection changed. */
    onchange?: ((id: string) => void) | undefined;
  }

  let { tabs, selected = $bindable(), label, children, keep, actions, onchange }: Props = $props();
  const id = $props.id();
  const current = $derived(tabs.some((t) => t.id === selected) ? selected : tabs[0]?.id);
  const buttons: HTMLButtonElement[] = $state([]);

  function select(index: number): void {
    const tab = tabs[index];
    if (!tab) return;
    const button = buttons[index];
    const go = (): void => {
      selected = tab.id;
      button?.focus();
      onchange?.(tab.id);
    };
    // the panel's content goes, unless it is kept: what is in it may prevent that, to ask first, and calls `detail` then
    const goes =
      tab.id === current || keep?.includes(current ?? '')
        ? undefined
        : button?.closest('.t-tabs')?.querySelector(':scope > .t-tabpanel:not([hidden])');
    if (goes?.dispatchEvent(new CustomEvent('t-leave', { bubbles: true, cancelable: true, detail: go })) ?? true) go();
  }

  function keydown(e: KeyboardEvent, index: number): void {
    const last = tabs.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : e.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : -1;
    if (next < 0) return;
    e.preventDefault();
    select(next);
  }
</script>

{#snippet panel(tab: string, i: number, panelId: string)}
  <div
    role="tabpanel"
    id={panelId}
    class="t-tabpanel"
    tabindex="0"
    aria-labelledby="{id}-tab-{i}"
    hidden={tab !== current}
  >
    {@render children(tab)}
  </div>
{/snippet}

<div class="t-tabs">
  <div class="t-tabbar">
    <div role="tablist" aria-label={label} class="t-tablist">
      {#each tabs as tab, i (tab.id)}
        <button
          bind:this={buttons[i]}
          type="button"
          role="tab"
          id="{id}-tab-{i}"
          class="t-tab"
          aria-selected={tab.id === current}
          aria-controls="{id}-panel{keep ? `-${String(i)}` : ''}"
          tabindex={tab.id === current ? 0 : -1}
          onclick={() => {
            select(i);
          }}
          onkeydown={(e) => {
            keydown(e, i);
          }}
        >
          {tab.label}
        </button>
      {/each}
    </div>
    {#if actions && current !== undefined}{@render actions(current)}{/if}
  </div>
  {#if keep}
    {#each tabs as tab, i (tab.id)}
      {#if tab.id === current || keep.includes(tab.id)}{@render panel(tab.id, i, `${id}-panel-${String(i)}`)}{/if}
    {/each}
  {:else if current !== undefined}
    {@render panel(
      current,
      tabs.findIndex((t) => t.id === current),
      `${id}-panel`,
    )}
  {/if}
</div>

<style>
  .t-tabbar {
    display: flex;
    /* the line under the tabs as a shadow: a border with the tabs' -1px overlap would scroll the list vertically */
    box-shadow: inset 0 -1px 0 var(--t-color-border);
  }
  /* many tabs on a narrow screen: the list scrolls in itself (the focused tab is scrolled into view), never the page (TS-18) */
  .t-tablist {
    display: flex;
    flex: 1;
    min-width: 0;
    gap: var(--t-space-1);
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .t-tab {
    flex: none;
    white-space: nowrap;
    min-height: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--t-color-fg-muted);
    font: inherit;
    font-size: var(--t-text-sm);
    cursor: pointer;
  }
  /* inside the tab: the scrolling list would clip a ring drawn outside it */
  .t-tab:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  .t-tab[aria-selected='true'] {
    border-bottom-color: var(--t-color-accent);
    color: var(--t-color-fg);
    font-weight: var(--t-weight-medium);
  }
  .t-tabpanel {
    padding: var(--t-space-4) 0;
  }
</style>
