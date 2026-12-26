<!--
  @component
  Tabs whose panels can be opened in windows of their own (see Undock): beside the tabs stands a button for the selected
  panel. A panel in its own window stays there while another tab is selected. The button is hidden on touch screens, which
  show one window at a time.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getMessages } from './messages.js';
  import type { TabItem } from './tab-item.js';
  import Tabs from './Tabs.svelte';
  import Undock from './Undock.svelte';

  interface Props {
    /** The tabs, in order. A tab's label is also its window's title. */
    tabs: readonly TabItem[];
    /** The selected tab's id (bindable). Default: the first tab. */
    selected?: string | undefined;
    /** The ids of the tabs that are in windows of their own (bindable). Add one in a click handler only. */
    undocked?: readonly string[] | undefined;
    /** The tab list's accessible name (already translated). */
    label: string;
    /** The windows' width in pixels when they open. Default 960. */
    width?: number | undefined;
    /** The windows' height in pixels when they open. Default 720. */
    height?: number | undefined;
    /** Renders a panel; receives the tab's id and whether it is drawn in its own window. */
    children: Snippet<[string, boolean]>;
    /** Called after the selection changed. */
    onchange?: ((id: string) => void) | undefined;
  }

  let {
    tabs,
    selected = $bindable(),
    undocked = $bindable([]),
    label,
    width,
    height,
    children: panel,
    onchange,
  }: Props = $props();
  const t = getMessages();

  const labelOf = (id: string): string => tabs.find((x) => x.id === id)?.label ?? id;

  function set(id: string, out: boolean): void {
    if (out !== undocked.includes(id)) undocked = out ? [...undocked, id] : undocked.filter((x) => x !== id);
  }
</script>

<Tabs {tabs} bind:selected {label} {onchange} keep={undocked}>
  {#snippet actions(id: string)}
    {const out = $derived(undocked.includes(id))}
    {const text = $derived(t(out ? 'ui.dock' : 'ui.undockName', { name: labelOf(id) }))}
    <button
      type="button"
      class="t-undock-tab"
      aria-label={text}
      title={text}
      onclick={() => {
        set(id, !out);
      }}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path
          d={out ? 'M13 3L7.5 8.5M7 4.5v4h4M7 4H3v9h9V9' : 'M9 3h4v4M13 3L7.5 8.5M7 4H3v9h9V9'}
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
  {/snippet}
  {#snippet children(id: string)}
    <Undock
      title={labelOf(id)}
      {width}
      {height}
      bind:undocked={
        () => undocked.includes(id),
        (out) => {
          set(id, out);
        }
      }
    >
      {#snippet children(out: boolean)}{@render panel(id, out)}{/snippet}
    </Undock>
  {/snippet}
</Tabs>

<style>
  .t-undock-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--t-control-height);
    min-height: var(--t-control-height);
    padding: 0;
    border: 0;
    border-radius: var(--t-radius-1);
    background: none;
    color: var(--t-color-fg-muted);
    cursor: pointer;
  }
  .t-undock-tab:hover {
    color: var(--t-color-fg);
  }
  @media (hover: none) and (pointer: coarse) {
    .t-undock-tab {
      display: none;
    }
  }
</style>
