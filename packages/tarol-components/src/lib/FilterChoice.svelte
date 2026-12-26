<!--
  @component
  Internal (ListScreen's filter chips): the values of one filter as a menu ("All" first), each with the number of rows it
  keeps; a value that keeps none is disabled. One value: choosing closes the menu. `multiple`: a checkbox per value that
  toggles and keeps the menu open; "All" clears them. Arrow keys, Home and End move; Enter or Space choose. Above 8 values
  a field narrows them.
-->
<script lang="ts">
  import { getMessages } from '@clorat/tarol-design';

  interface Props {
    /** The filter's name, the menu's accessible name. */
    label: string;
    /** The values, their texts and how many rows each keeps (absent: not known, e.g. over a backend list). */
    options: readonly { readonly value: string; readonly label: string; readonly count?: number | undefined }[];
    /** The chosen values, `[]` for "All" (bindable). */
    value: readonly string[];
    /** Several values: checkboxes that toggle. */
    multiple?: boolean | undefined;
    /** Called after a single value or "All" was chosen. */
    onchosen?: (() => void) | undefined;
  }

  let { label, options, value = $bindable(), multiple = false, onchosen }: Props = $props();
  const role = $derived(multiple ? 'menuitemcheckbox' : 'menuitemradio');
  const t = getMessages();
  let find = $state('');
  let menu = $state<HTMLDivElement>();
  const needle = $derived(find.trim().toLocaleLowerCase());
  const shown = $derived(needle === '' ? options : options.filter((o) => o.label.toLocaleLowerCase().includes(needle)));

  function choose(v: string | null): void {
    if (multiple && v !== null) {
      value = value.includes(v) ? value.filter((x) => x !== v) : [...value, v];
      return;
    }
    value = v === null ? [] : [v];
    onchosen?.();
  }

  function keydown(e: KeyboardEvent): void {
    const items = [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const at = items.indexOf(menu?.ownerDocument.activeElement as HTMLElement);
    const to =
      e.key === 'ArrowDown'
        ? (at + 1) % items.length
        : e.key === 'ArrowUp'
          ? (at - 1 + items.length) % items.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : undefined;
    if (to === undefined) return;
    e.preventDefault();
    items[to]?.focus();
  }
</script>

{#if options.length > 8}
  <input
    class="t-fc-find"
    type="search"
    placeholder={t('ui.findValue')}
    aria-label={t('ui.findValue')}
    bind:value={find}
    onkeydown={(e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        menu?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
      }
    }}
  />
{/if}
<div bind:this={menu} class="t-fc" role="menu" aria-label={label} tabindex="-1" onkeydown={keydown}>
  {#if needle === ''}
    <button
      type="button"
      {role}
      aria-checked={value.length === 0}
      onclick={() => {
        choose(null);
      }}
    >
      <span>{t('ui.any')}</span>
    </button>
  {/if}
  {#each shown as o (o.value)}
    <button
      type="button"
      {role}
      aria-checked={value.includes(o.value)}
      disabled={o.count === 0 && !value.includes(o.value)}
      onclick={() => {
        choose(o.value);
      }}
    >
      <span>{o.label}</span>
      {#if o.count !== undefined}<span class="t-fc-count">{o.count}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .t-fc {
    display: flex;
    flex-direction: column;
  }
  .t-fc-find {
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: var(--t-control-height);
    margin-block-end: var(--t-space-2);
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
  }
  button {
    display: flex;
    align-items: center;
    gap: var(--t-space-3);
    min-block-size: 2.75rem;
    padding: 0 var(--t-space-3) 0 2rem;
    border: 0;
    border-radius: var(--t-radius-2);
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
    position: relative;
  }
  button:hover:not(:disabled),
  button:focus-visible {
    background: var(--t-color-bg-subtle);
  }
  button:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  button:disabled {
    color: var(--t-color-fg-muted);
    cursor: default;
  }
  button[aria-checked='true'] {
    font-weight: var(--t-weight-medium);
  }
  button[role='menuitemcheckbox']::before {
    content: '';
    position: absolute;
    inset-inline-start: 0.6rem;
    inline-size: 0.75rem;
    block-size: 0.75rem;
    border: 1.5px solid var(--t-color-border-strong);
    border-radius: 3px;
  }
  button[role='menuitemcheckbox'][aria-checked='true']::before {
    border-color: var(--t-color-accent);
    background: var(--t-color-accent);
  }
  button[role='menuitemradio'][aria-checked='true']::before {
    content: '';
    position: absolute;
    inset-inline-start: 0.75rem;
    inline-size: 0.5rem;
    block-size: 0.5rem;
    border-radius: 50%;
    background: var(--t-color-accent);
  }
  .t-fc-count {
    margin-inline-start: auto;
    color: var(--t-color-fg-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
