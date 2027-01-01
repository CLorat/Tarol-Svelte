<!--
  @component
  A menu button (WAI-ARIA APG menu button) on the native `popover`: Enter, Space or Arrow Down open the menu on its first
  item, Arrow Up on its last; Arrow keys move (wrapping), Home/End, a letter moves to the next item that begins with it, Enter
  or Space choose, Escape closes and returns focus to the button, Tab closes. A click outside closes it (light dismiss). Use it
  for actions, not for choosing a value; an item with `checked` is a box that is on or off. Further attributes (`title`,
  `aria-label`, `tabindex`) go to the button.
-->
<!--
  How it looks, said here because a comment in a style is sent to every page: it takes the room beside the button, or opens on
  the other side where that is less than a few items; one of the two always has as much as `max-height` says first. It is as
  wide as its longest item, 30rem at most; where neither side of the button has that, it takes the width of the window. Where it is
  cut, `::after` fades its last item into its own colour, and isn't seen where nothing scrolls. The sign of a box that is off is
  `hidden`, not without a colour: a theme of the system gives every border its own.
-->
<script module lang="ts">
  /** One action. */
  export interface MenuItem {
    /** A stable id, passed to `onselect`. */
    id: string;
    /** The item's text (already translated). */
    label: string;
    /** Shown but not choosable. */
    disabled?: boolean | undefined;
    /** On or off: the item is a box to tick then (`menuitemcheckbox`). */
    checked?: boolean | undefined;
    /** Its shortcut (`Ctrl+B`), shown beside it. It isn't part of its name. */
    hint?: string | undefined;
    /** A line above it: another sort of items begins. */
    separator?: true | undefined;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLButtonAttributes, 'onselect' | 'children' | 'type' | 'onmousedown' | 'onkeydown'> {
    /** The actions, in order. */
    items: readonly MenuItem[];
    /** The button's content (text, or an icon with a `VisuallyHidden` text). */
    children: Snippet;
    /** Called with the chosen item's id; the menu is closed by then. */
    onselect: (id: string) => void;
    /** `secondary` (default) or `ghost`. */
    variant?: 'secondary' | 'ghost' | undefined;
    /**
     * Opened with a pointer the menu leaves the focus where it is, for a toolbar over a text: the caret stays and a phone keeps
     * its keyboard. Opened by a key it takes the focus as always.
     */
    keepFocus?: boolean | undefined;
    /** Draws an item instead of its `label`, for example in the look it stands for. The words have to be the same. */
    item?: Snippet<[MenuItem]> | undefined;
  }

  let {
    items,
    children,
    onselect,
    variant = 'secondary',
    keepFocus = false,
    item: draw,
    onclick,
    ...rest
  }: Props = $props();
  const id = $props.id();
  let button = $state<HTMLButtonElement>();
  let menu = $state<HTMLDivElement>();
  let open = $state(false);
  const entries: HTMLElement[] = $state([]);
  /** Whether a pointer opened it and the focus stays where it is. */
  let kept = false;
  const off = $derived(rest['aria-disabled'] === true || rest['aria-disabled'] === 'true');

  // the pointer takes no focus: neither the button's press nor an item's
  function pressed(e: MouseEvent): void {
    if (keepFocus) e.preventDefault();
  }

  const enabled = (): number[] => items.flatMap((item, i) => (item.disabled ? [] : [i]));

  /** The focus goes in at once: `toggle` comes a moment later, and the next key could be quicker. */
  function show(at: 'first' | 'last'): void {
    if (!menu?.matches(':popover-open')) menu?.showPopover(button ? { source: button } : {});
    const list = enabled();
    if (!kept) entries[(at === 'first' ? list[0] : list.at(-1)) ?? 0]?.focus();
  }

  // `popovertarget` stays on the button: without it a click would close the menu first, as one outside, and open it again
  function clicked(e: MouseEvent & { currentTarget: EventTarget & HTMLButtonElement }): void {
    onclick?.(e);
    if (e.defaultPrevented) return;
    e.preventDefault();
    if (off) return;
    // a click that no pointer made has no count
    kept = keepFocus && e.detail > 0;
    if (menu?.matches(':popover-open')) menu.hidePopover();
    else show('first');
  }

  function close(focusButton: boolean): void {
    if (menu?.matches(':popover-open')) menu.hidePopover();
    if (focusButton && !kept) button?.focus();
  }

  function choose(index: number): void {
    const item = items[index];
    if (!item || item.disabled) return;
    close(true);
    onselect(item.id);
  }

  function buttonKey(e: KeyboardEvent): void {
    kept = false;
    if (!off && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      show(e.key === 'ArrowDown' ? 'first' : 'last');
    }
  }

  function menuKey(e: KeyboardEvent, index: number): void {
    const list = enabled();
    const at = list.indexOf(index);
    let next: number | undefined;
    if (e.key === 'ArrowDown') next = list[(at + 1) % list.length];
    else if (e.key === 'ArrowUp') next = list[(at - 1 + list.length) % list.length];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list.at(-1);
    else if (e.key === 'Enter' || e.key === ' ') choose(index);
    else if (e.key === 'Escape') close(true);
    else {
      if (e.key === 'Tab') close(false);
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
        next = [...list, ...list]
          .slice(at + 1)
          .find((i) => items[i]?.label.toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()));
      if (next === undefined) return; // the browser's own
    }
    e.preventDefault();
    if (next !== undefined) entries[next]?.focus();
  }
</script>

<button
  {...rest}
  bind:this={button}
  type="button"
  class="t-menubutton t-menubutton-{variant}"
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls="{id}-menu"
  popovertarget={off ? undefined : `${id}-menu`}
  style:anchor-name="--{id}"
  onmousedown={pressed}
  onkeydown={buttonKey}
  onclick={clicked}
>
  {@render children()}
</button>
<div
  bind:this={menu}
  id="{id}-menu"
  role="menu"
  popover="auto"
  class="t-menu"
  style:position-anchor="--{id}"
  ontoggle={(e) => {
    open = e.newState === 'open';
  }}
>
  {#each items as item, i (item.id)}
    {#if item.separator && i > 0}<hr />{/if}
    <div
      bind:this={entries[i]}
      role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={item.checked}
      tabindex="-1"
      class="t-menuitem"
      aria-disabled={item.disabled ? 'true' : undefined}
      onmousedown={pressed}
      onclick={() => {
        choose(i);
      }}
      onkeydown={(e) => {
        menuKey(e, i);
      }}
    >
      <span>
        {#if draw}{@render draw(item)}{:else}{item.label}{/if}
      </span>
      {#if item.hint}<kbd aria-hidden="true">{item.hint}</kbd>{/if}
    </div>
  {/each}
</div>

<style>
  .t-menubutton {
    display: inline-flex;
    align-items: center;
    gap: var(--t-space-2);
    min-height: var(--t-control-height);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
    font-size: var(--t-text-sm);
    cursor: pointer;
  }
  .t-menubutton-ghost {
    border-color: transparent;
    background: none;
  }
  .t-menu {
    position: fixed;
    inset: auto;
    position-area: block-end span-inline-end;
    position-try-fallbacks:
      flip-block,
      flip-inline,
      flip-block flip-inline,
      block-end span-all,
      block-start span-all;
    width: max-content;
    max-width: min(30rem, 100vw - 2 * var(--t-space-2));
    min-width: max(10rem, anchor-size(width));
    box-sizing: border-box;
    max-height: max(min(10rem, 50vh - var(--t-control-height)), 100% - var(--t-space-2));
    overflow-y: auto;
    overflow-wrap: anywhere;
    margin: var(--t-space-1) 0;
    padding: var(--t-space-1);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    box-shadow: var(--t-shadow-3);
  }
  .t-menu::after {
    content: '';
    display: block;
    position: sticky;
    bottom: calc(var(--t-space-1) * -1);
    height: 3rem;
    margin-top: -3rem;
    background: linear-gradient(transparent, var(--t-color-bg));
    pointer-events: none;
    opacity: 0;
    animation: t-menu-more linear;
    animation-timeline: scroll(nearest);
  }
  @keyframes t-menu-more {
    0%,
    95% {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }
  hr {
    margin: var(--t-space-1) 0;
    border: 0;
    border-top: 1px solid var(--t-color-border);
  }
  .t-menuitem span {
    flex: 1;
  }
  /* a drawn sign, no letter: it isn't part of the name, `aria-checked` says it; the others keep its place free */
  .t-menu:has(> [aria-checked]) > .t-menuitem::before {
    content: '';
    width: 0.35em;
    height: 0.7em;
    margin: 0 0.25em 0.15em;
    border: solid currentColor;
    border-width: 0 2px 2px 0;
    rotate: 45deg;
    visibility: hidden;
  }
  .t-menu > .t-menuitem[aria-checked='true']::before {
    visibility: visible;
  }
  kbd {
    padding-inline-start: var(--t-space-4);
    font: inherit;
    color: var(--t-color-fg-muted);
  }
  .t-menuitem {
    display: flex;
    align-items: center;
    gap: var(--t-space-2);
    padding: var(--t-space-2) var(--t-space-3);
    border-radius: var(--t-radius-1);
    font-size: var(--t-text-sm);
    cursor: pointer;
  }
  .t-menuitem:hover,
  .t-menuitem:focus {
    background: var(--t-color-bg-muted);
  }
  .t-menuitem:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  .t-menuitem[aria-disabled='true'] {
    color: var(--t-color-fg-muted);
    cursor: default;
  }
  @media (forced-colors: active) {
    .t-menuitem[aria-disabled='true'] {
      color: GrayText;
    }
  }
</style>
