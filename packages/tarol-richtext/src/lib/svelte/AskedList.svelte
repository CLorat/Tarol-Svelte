<!-- What was found for "@". The focus stays in the text, which says by `aria-activedescendant` which one is meant. -->
<script lang="ts">
  import type { Asking, Found } from './found.svelte.js';
  import type { Say } from './say.js';

  interface Props {
    id: string;
    asking: Asking;
    say: Say;
    /** A strip above the toolbar of a phone, not a list beside the sign. */
    strip: boolean;
    /** Where the sign stands in the window. */
    at: DOMRect | undefined;
    onchoose: (found: Found) => void;
  }

  let { id, asking, say, strip, at, onchoose }: Props = $props();
  let list = $state<HTMLDivElement>();
  let height = $state(0);
  let width = $state(0);

  $effect(() => {
    if (!strip) list?.showPopover();
  });
  $effect(() => {
    list?.querySelector(`#${CSS.escape(id)}-${String(asking.active)}`)?.scrollIntoView({ block: 'nearest' });
  });
  /** Below the line, or above it where there is no room; never beside the window. */
  const place = $derived.by(() => {
    if (strip || !at) return {};
    const below = at.bottom + 4;
    const top = below + height > innerHeight - 8 && at.top > height + 4 ? at.top - height - 4 : below;
    return { top: `${String(top)}px`, left: `${String(Math.max(8, Math.min(at.left, innerWidth - width - 8)))}px` };
  });
  const words = $derived(asking.words ?? '');
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={list}
  bind:offsetHeight={height}
  bind:offsetWidth={width}
  class={['t-asked', strip ? 't-strip' : 't-beside']}
  popover={strip ? undefined : 'manual'}
  style:top={place.top}
  style:left={place.left}
  onmousedown={(e) => {
    e.preventDefault();
  }}
>
  {#if asking.state === 'searching'}
    <p>{say('asked.searching')}</p>
  {:else if asking.state === 'failed'}
    <p>
      {say('asked.failed')}
      <button
        type="button"
        onclick={() => {
          asking.again();
        }}
      >
        {say('retry')}
      </button>
    </p>
  {:else if asking.state === 'found' && asking.found.length === 0}
    <p>{words.trim() ? say('asked.nothing', { words: words.trim() }) : say('asked.nothingYet')}</p>
  {/if}
  <div role="listbox" {id} aria-label={say('asked')} hidden={asking.found.length === 0}>
    {#each asking.found as found, i (`${found.target}:${found.id}`)}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
      <div
        role="option"
        id="{id}-{i}"
        aria-selected={i === asking.active}
        onclick={() => {
          onchoose(found);
        }}
      >
        <span class="t-name">{found.name}</span>
        <span class="t-what">{say.own('target', found.target)}{found.hint ? ` · ${found.hint}` : ''}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .t-asked {
    padding: var(--t-space-1);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font-size: var(--t-text-sm);
  }
  .t-beside {
    position: fixed;
    inset: auto;
    inline-size: max-content;
    min-inline-size: 14rem;
    max-inline-size: min(26rem, calc(100vw - 1rem));
    margin: 0;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    box-shadow: var(--t-shadow-3);
  }
  .t-beside:not(:popover-open) {
    display: none;
  }
  .t-strip {
    /* three lines, and the half of a fourth says that there are more */
    max-block-size: 9.5rem;
    overflow-y: auto;
    border-block-start: 1px solid var(--t-color-border-strong);
  }
  p {
    margin: 0;
    padding: var(--t-space-2) var(--t-space-3);
    color: var(--t-color-fg-muted);
    overflow-wrap: anywhere;
  }
  p button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--t-color-accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  [role='option'] {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--t-space-4);
    padding: var(--t-space-2) var(--t-space-3);
    border-radius: var(--t-radius-1);
    cursor: pointer;
  }
  .t-strip [role='option'] {
    min-block-size: 2.75rem;
    align-items: center;
  }
  [role='option']:hover {
    background: var(--t-color-bg-subtle);
  }
  [role='option'][aria-selected='true'] {
    background: var(--t-color-bg-muted);
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  .t-name {
    overflow-wrap: anywhere;
  }
  .t-what {
    flex: none;
    max-inline-size: 50%;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-xs);
    text-align: end;
  }
</style>
