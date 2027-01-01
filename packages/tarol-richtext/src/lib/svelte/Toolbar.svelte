<!--
  The toolbar: as many buttons as have a place, the rest under "More" in the same order. One Tab stop, the arrows go on. A
  pointer takes no focus: the caret stays in the text and a phone keeps its keyboard.
-->
<script lang="ts">
  import { MenuButton, type MenuItem } from '@clorat/tarol-design';
  import Icon from './Icon.svelte';
  import { icons } from './icons.js';
  import { measured, uses } from './measured.js';
  import type { Say } from './say.js';
  import { underMore, type Tool, type ToolItem } from './tools.js';

  interface Props {
    tools: readonly Tool[];
    more: readonly ToolItem[];
    say: Say;
    /** The order and the size of a phone. */
    compact: boolean;
    /** It stands below the text: the menus open upwards. */
    below: boolean;
    /** The name of the root whose styles the items show. */
    look: string | undefined;
    /** Back to the text. */
    onescape: () => void;
  }

  let { tools, more, say, compact, below, look, onescape }: Props = $props();
  let bar = $state<HTMLDivElement>();
  let width = $state(0);
  let current = $state<string>();

  /** The width of a place in pixels: a finger's, or one that grows with the text. */
  const place = $derived.by(() => {
    uses(width); // the text may have grown with the window
    const text = bar ? parseFloat(getComputedStyle(bar.ownerDocument.documentElement).fontSize) : 16;
    return compact ? Math.max(40, 2.5 * text) : 2.25 * text;
  });
  const fitting = $derived.by(() => {
    // one place is always for "More"
    let left = Math.floor((width - (compact ? 4 : 8)) / place) - 1;
    let n = 0;
    for (const tool of tools) {
      left -= tool.places ?? 1;
      if (left < 0) break;
      n++;
    }
    return n;
  });
  const separated = (items: readonly ToolItem[], yes: boolean): ToolItem[] =>
    items.map((x, i) => (i || !yes ? x : { ...x, separator: true }));
  const shown = $derived(tools.slice(0, fitting));
  const rest = $derived.by(() => {
    const all = [
      ...tools.slice(fitting).flatMap((t) => underMore(t, onescape)),
      ...separated(more, fitting < tools.length),
    ];
    // a phone has bold within "Text look", and as a tool of its own beside it while letters are selected
    return all.filter(({ id }, i) => all.findIndex((x) => x.id === id) === i);
  });
  const stop = $derived(shown.some((t) => t.id === current) || current === 'more' ? current : shown[0]?.id);

  const choose = (items: readonly ToolItem[], id: string): void => items.find((x) => x.id === id)?.run();
  const lookOf = (items: readonly ToolItem[], { id }: MenuItem): ToolItem['look'] =>
    items.find((x) => x.id === id)?.look;
  const buttons = (): HTMLElement[] => [...(bar?.querySelectorAll<HTMLElement>('[data-tool] > button') ?? [])];
  const toolOf = (button: Element | null | undefined): string | undefined =>
    button?.closest<HTMLElement>('[data-tool]')?.dataset['tool'];

  /** Puts the focus where it was last. */
  export function focus(): void {
    buttons()
      .find((b) => b.tabIndex === 0)
      ?.focus();
  }
  /** Opens the menu of a tool by a key, or "More" if the tool has no place. */
  export function open(id: string): void {
    const all = buttons();
    (all.find((b) => toolOf(b) === id) ?? all.at(-1))?.click();
  }
  /** What a panel of a tool stands beside. */
  export function placeOf(id: string): HTMLElement | undefined {
    const all = buttons();
    return all.find((b) => toolOf(b) === id) ?? all.at(-1);
  }

  function key(e: KeyboardEvent): void {
    // a menu has its own keys
    if (
      !(e.target instanceof Element) ||
      !e.target.matches('[data-tool] > button') ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    )
      return;
    if (e.key === 'Escape') {
      e.preventDefault();
      onescape();
      return;
    }
    const all = buttons();
    const at = all.indexOf(e.target as HTMLElement);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[(to + all.length) % all.length]?.focus();
  }
  const title = (t: Tool): string => (t.hint ? `${t.name} (${t.hint})` : t.name);
</script>

{#snippet item_(items: readonly ToolItem[], x: MenuItem)}
  {const as = $derived(lookOf(items, x))}
  {#if typeof as === 'string'}
    <span data-richtext={look}><span data-style={as}>{x.label}</span></span>
  {:else}
    <span class="t-look-{as ?? 0}">{x.label}</span>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_interactive_supports_focus -->
<div
  bind:this={bar}
  {@attach measured((now) => (width = now))}
  class={['t-bar', { 't-compact': compact, 't-below': below }]}
  role="toolbar"
  aria-label={say('toolbar')}
  style:--place="{place}px"
  onkeydown={key}
  onfocusin={(e) => {
    current = toolOf(e.target as Element) ?? current;
  }}
>
  {#each shown as tool (tool.id)}
    <span
      data-tool={tool.id}
      class={{ 't-first': tool.first, 't-wide': !!tool.words }}
      style:--places={compact ? undefined : tool.places}
    >
      {#if tool.items}
        <MenuButton
          items={tool.items}
          variant="ghost"
          keepFocus
          title={title(tool)}
          aria-label={tool.name}
          aria-disabled={tool.off === true ? true : undefined}
          tabindex={tool.id === stop ? 0 : -1}
          onselect={(id) => {
            choose(tool.items ?? [], id);
          }}
        >
          {#if tool.words}<span class="t-words">{tool.words}</span>{:else}<Icon path={tool.icon} />{/if}
          {#if !compact}<Icon path={icons.down} size={14} />{/if}
          {#snippet item(x)}{@render item_(tool.items ?? [], x)}{/snippet}
        </MenuButton>
      {:else}
        <button
          type="button"
          title={title(tool)}
          aria-label={tool.name}
          aria-pressed={tool.on}
          aria-disabled={tool.off === true ? true : undefined}
          aria-keyshortcuts={tool.keys}
          tabindex={tool.id === stop ? 0 : -1}
          onmousedown={(e) => {
            e.preventDefault();
          }}
          onclick={() => {
            if (!tool.off) tool.run?.();
          }}
        >
          <Icon path={tool.icon} />
        </button>
      {/if}
    </span>
  {/each}
  <span data-tool="more" class="t-more">
    <MenuButton
      items={rest}
      variant="ghost"
      keepFocus
      title={say('more')}
      aria-label={say('more')}
      tabindex={stop === 'more' || shown.length === 0 ? 0 : -1}
      onselect={(id) => {
        choose(rest, id);
      }}
    >
      <Icon path={icons.more} />
      {#snippet item(x)}{@render item_(rest, x)}{/snippet}
    </MenuButton>
  </span>
</div>

<style>
  .t-bar {
    display: flex;
    align-items: center;
    padding: var(--t-space-1);
    background: var(--t-color-bg-subtle);
  }
  [data-tool] {
    position: relative;
    flex: none;
    inline-size: calc(var(--place) * var(--places, 1));
  }
  .t-compact {
    padding-inline: 2px;
  }
  .t-compact [data-tool] {
    flex: 1 0 var(--place);
  }
  .t-more {
    margin-inline-start: auto;
  }
  /* the line between two sorts of tools stands in the space of the button: it takes no place */
  .t-first:not(:first-child)::before {
    content: '';
    position: absolute;
    inset-block: 20%;
    inset-inline-start: -0.5px;
    border-inline-start: 1px solid var(--t-color-border-strong);
  }
  [data-tool] > :global(button) {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    inline-size: calc(100% - 2px);
    min-block-size: var(--t-control-height);
    margin-inline: 1px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--t-radius-1);
    background: none;
    color: inherit;
    font: inherit;
    font-size: var(--t-text-sm);
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .t-compact [data-tool] > :global(button) {
    min-block-size: 2.5rem;
  }
  .t-below [data-tool] > :global(button) {
    min-block-size: 2.75rem;
  }
  .t-wide > :global(button) {
    justify-content: space-between;
    padding-inline: var(--t-space-2) 2px;
  }
  .t-words {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (hover: hover) {
    [data-tool] > :global(button:hover:not([aria-disabled='true'])) {
      background: var(--t-color-bg-muted);
    }
  }
  [data-tool] > :global(button:focus-visible) {
    outline: 2px solid var(--t-color-focus);
    outline-offset: 0;
  }
  [data-tool] > :global(button[aria-expanded='true']) {
    background: var(--t-color-bg-muted);
  }
  [data-tool] > button:is([aria-pressed='true'], [aria-pressed='mixed']) {
    border-color: var(--t-color-accent);
    background: color-mix(in srgb, var(--t-color-accent) 14%, var(--t-color-bg));
    color: var(--t-color-accent);
  }
  [data-tool] > button[aria-pressed='mixed'] {
    border-style: dashed;
  }
  [data-tool] > :global(button[aria-disabled='true']) {
    color: var(--t-color-fg-muted);
    opacity: 0.55;
    cursor: default;
  }
  .t-look-1 {
    font-size: 1.4em;
    font-weight: var(--t-weight-bold);
  }
  .t-look-2 {
    font-size: 1.2em;
    font-weight: var(--t-weight-bold);
  }
  .t-look-3 {
    font-weight: var(--t-weight-bold);
  }
  [data-richtext] > span {
    display: block;
  }
  /* above the keyboard there is only room upwards, and a finger needs more of it */
  .t-below :global(.t-menu) {
    position-area: block-start span-inline-end;
    margin-block: 0 var(--t-space-2);
  }
  .t-below :global(.t-menuitem) {
    min-block-size: 2.75rem;
  }
  .t-below :global(kbd) {
    display: none;
  }
  @media (forced-colors: active) {
    [data-tool] > :global(button[aria-disabled='true']) {
      color: GrayText;
      opacity: 1;
    }
    [data-tool] > button:is([aria-pressed='true'], [aria-pressed='mixed']) {
      border-width: 2px;
      border-color: Highlight;
    }
  }
</style>
