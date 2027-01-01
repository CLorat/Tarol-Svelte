<!-- How large a new table is: a grid for a pointer and the arrows, two numbers where there is no room for one. -->
<script lang="ts">
  import { Button, Checkbox, NumberField } from '@clorat/tarol-design';
  import { limits } from '../form/check.js';
  import type { Say } from './say.js';

  interface Props {
    say: Say;
    /** The button that it belongs to. */
    beside: HTMLElement | undefined;
    /** Two numbers, for a finger. */
    numbers: boolean;
    onpick: (table: { readonly rows: number; readonly columns: number; readonly head: boolean }) => void;
    onclose: () => void;
  }

  let { say, beside, numbers, onpick, onclose }: Props = $props();
  const most = 8;
  let panel = $state<HTMLDivElement>();
  let rows = $state<number | null>(3);
  let columns = $state<number | null>(3);
  let head = $state(true);
  /** It stands above its button, where there is more room. */
  let up = $state(false);
  let picked: Parameters<Props['onpick']>[0] | undefined;
  const cells = Array.from({ length: most * most }, (_, i) => [Math.floor(i / most) + 1, (i % most) + 1] as const);

  $effect(() => {
    if (!panel || !beside) return;
    const at = beside.getBoundingClientRect();
    const above = at.top > innerHeight / 2;
    panel.style.setProperty('--x', `${String(Math.max(8, Math.min(at.left, innerWidth - 300)))}px`);
    panel.style.setProperty('--y', `${String(above ? innerHeight - at.top + 4 : at.bottom + 4)}px`);
    up = above;
    panel.showPopover();
    if (!numbers) at_()?.focus();
  });

  const at_ = (): HTMLElement | null | undefined =>
    panel?.querySelector<HTMLElement>(`[data-size="${String(rows)}x${String(columns)}"]`);
  const fits = (n: number | null, limit: number): n is number =>
    n !== null && Number.isInteger(n) && n >= 1 && n <= limit;
  function pick(): void {
    if (!fits(rows, limits.rows) || !fits(columns, limits.columns)) return;
    picked = { rows, columns, head };
    panel?.hidePopover();
  }
  function key(e: KeyboardEvent): void {
    const by = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault();
    const within = (n: number): number => Math.min(most, Math.max(1, n));
    rows = within((rows ?? 1) + (by[0] ?? 0));
    columns = within((columns ?? 1) + (by[1] ?? 0));
    at_()?.focus();
  }
</script>

<div
  bind:this={panel}
  class={['t-pick', { 't-up': up }]}
  popover="auto"
  role="dialog"
  aria-label={say('table')}
  ontoggle={(e) => {
    if (e.newState !== 'closed') return;
    onclose();
    if (picked) onpick(picked);
  }}
>
  {#if numbers}
    <div class="t-two">
      <NumberField label={say('rows')} min={1} max={limits.rows} step={1} bind:value={rows} />
      <NumberField label={say('columns')} min={1} max={limits.columns} step={1} bind:value={columns} />
    </div>
  {:else}
    <!-- the keys come from the buttons in it -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="t-grid" role="group" aria-label={say('table')} onkeydown={key}>
      {#each cells as [r, c] (`${String(r)}x${String(c)}`)}
        <button
          type="button"
          data-size="{r}x{c}"
          class={{ 't-in': r <= (rows ?? 0) && c <= (columns ?? 0) }}
          aria-label={say('size', { rows: r, columns: c })}
          tabindex={r === rows && c === columns ? 0 : -1}
          onpointerenter={() => {
            [rows, columns] = [r, c];
          }}
          onclick={pick}
        ></button>
      {/each}
    </div>
    <p aria-hidden="true">{rows} × {columns}</p>
  {/if}
  <Checkbox label={say('head')} bind:checked={head} />
  {#if numbers}<Button onclick={pick}>{say('insert')}</Button>{/if}
</div>

<style>
  .t-pick {
    position: fixed;
    inset: auto;
    top: var(--y);
    left: var(--x);
    inline-size: max-content;
    max-inline-size: calc(100vw - 1rem);
    margin: 0;
    padding: var(--t-space-3);
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    box-shadow: var(--t-shadow-3);
    font-size: var(--t-text-sm);
  }
  .t-up {
    top: auto;
    bottom: var(--y);
  }
  .t-pick:popover-open {
    display: grid;
    gap: var(--t-space-3);
  }
  .t-two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--t-space-3);
  }
  .t-two :global(input) {
    inline-size: 100%;
    min-inline-size: 6rem;
  }
  .t-grid {
    display: grid;
    grid-template-columns: repeat(8, 1.5rem);
    justify-content: center;
  }
  /* the box is smaller than what can be hit: no place between two */
  .t-grid button {
    block-size: 1.5rem;
    padding: 2px;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .t-grid button::before {
    content: '';
    display: block;
    block-size: 100%;
    border: 1px solid var(--t-color-border-strong);
    border-radius: 2px;
  }
  .t-grid .t-in::before {
    border: 2px solid var(--t-color-accent);
    background: color-mix(in srgb, var(--t-color-accent) 25%, var(--t-color-bg));
  }
  .t-grid button:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -1px;
  }
  p {
    margin: 0;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
</style>
