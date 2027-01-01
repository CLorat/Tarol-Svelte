<!-- What a plan shows, as a list in groups: the entries of each sheet, then those without a spot of their own. -->
<script module lang="ts">
  import type { PlanRow } from './plan.js';

  /** Entries under one heading; `sheet` if they stand on one. */
  export interface PlanListGroup {
    key: string;
    title: string;
    rows: readonly PlanRow[];
    sheet?: string | undefined;
    /** How many belong here, if somebody knows it. */
    all?: number | undefined;
  }
</script>

<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { reveal, type PlanItem, type PlanTone } from './plan.js';
  import PlanSign from './PlanSign.svelte';
  import type { Say } from './words.js';

  let {
    groups,
    sheet,
    at,
    say,
    share,
    tone,
    about,
    opens,
    onpick,
    onpoint,
  }: {
    groups: readonly PlanListGroup[];
    /** The sheet in view: its group is open. */
    sheet: string | undefined;
    /** The entry that is shown: its group is open, and it is scrolled to. */
    at: string | undefined;
    say: Say;
    /** How many are here, of all of them. */
    share: (n: number, all: number | undefined) => string;
    tone: (item: PlanItem) => PlanTone | undefined;
    /** What an entry is besides its name. */
    about: (row: PlanRow) => readonly string[];
    /** The way to the page of an entry. */
    opens: Snippet<[PlanItem]>;
    onpick: (row: PlanRow) => void;
    /** An entry has the focus or is under the pointer, or none is any more. */
    onpoint: (row: PlanRow | undefined, focused?: boolean) => void;
  } = $props();

  let list = $state<HTMLDivElement>();
  const atGroup = $derived(groups.find((g) => g.rows.some((r) => r.item.key === at))?.key);
  /** The groups somebody opened or closed; the others follow the sheet in view and the entry that is shown. */
  let folds = $state.raw<Readonly<Record<string, boolean>>>({});
  /** How many entries of a group are in the page: a thousand would take it a while. */
  let lengths = $state.raw<Readonly<Record<string, number>>>({});
  const page = 100;

  // the entry that was chosen on the plan comes into view here, without moving the page. Its sheet can turn after it: the
  // group of the one before closes then, and everything below it moves
  $effect(() => {
    if (at === undefined || sheet === undefined) return;
    const box = untrack(() => list);
    reveal(box, box?.querySelector('[aria-current]')?.closest('li'));
  });
</script>

<div class="t-plan-list" bind:this={list}>
  {#each groups as g (g.key)}
    {const missing = $derived((g.all ?? 0) - g.rows.length)}
    {#if g.rows.length > 0 || missing > 0}
      {const limit = $derived(
        Math.max(lengths[g.key] ?? page, g.key === atGroup ? g.rows.findIndex((r) => r.item.key === at) + 1 : 0),
      )}
      {const open = $derived(folds[g.key] ?? (g.key === atGroup || (g.sheet !== undefined && g.sheet === sheet)))}
      <details
        {open}
        ontoggle={(e) => {
          // the browser tells this late: a narrow view has taken the list away by then
          if (e.currentTarget.isConnected && e.currentTarget.open !== open) folds = { ...folds, [g.key]: !open };
        }}
      >
        <summary>{g.title} <span>{share(g.rows.length, g.all)}</span></summary>
        <ul>
          {#each open ? g.rows.slice(0, limit) : [] as r (r.item.key)}
            <li class={{ 't-plan-at': r.item.key === at }}>
              <button
                type="button"
                class="t-plan-row"
                aria-current={r.item.key === at ? 'true' : undefined}
                onclick={() => {
                  onpick(r);
                }}
                onfocus={() => {
                  onpoint(r, true);
                }}
                onblur={() => {
                  onpoint(undefined);
                }}
                onpointerenter={() => {
                  onpoint(r);
                }}
                onpointerleave={() => {
                  onpoint(undefined);
                }}
              >
                <PlanSign tone={tone(r.item)} />
                <span><strong>{r.item.name}</strong><small>{about(r).join(' · ')}</small></span>
              </button>
              {@render opens(r.item)}
            </li>
          {/each}
        </ul>
        {#if open && g.rows.length > limit}
          <button type="button" class="t-plan-more" onclick={() => (lengths = { ...lengths, [g.key]: limit + page })}>
            {say('plan.more', { n: Math.min(page, g.rows.length - limit) })}
          </button>
        {:else if open && missing > 0}<p>{say('plan.notListed', { n: missing })}</p>{/if}
      </details>
    {/if}
  {/each}
</div>

<style>
  .t-plan-list {
    max-block-size: var(--t-plan-list, none);
    overflow: auto;
  }
  summary {
    padding-block: var(--t-space-2);
    font-weight: var(--t-weight-medium);
    cursor: pointer;
  }
  summary span {
    font-size: var(--t-text-sm);
    font-variant-numeric: tabular-nums;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--t-space-2);
    padding-inline-end: var(--t-space-2);
    border-block-end: 1px solid var(--t-color-border);
  }
  li:hover,
  .t-plan-at {
    background: var(--t-color-bg-subtle);
  }
  .t-plan-at {
    box-shadow: inset 3px 0 0 var(--t-color-accent);
  }
  .t-plan-row {
    display: flex;
    flex: 1;
    align-items: baseline;
    gap: var(--t-space-2);
    min-inline-size: 0;
    min-block-size: 2.75rem;
    padding: var(--t-space-1) var(--t-space-2);
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: var(--t-text-sm);
    text-align: start;
    cursor: pointer;
  }
  .t-plan-row:focus-visible {
    outline-offset: -2px;
  }
  .t-plan-row span {
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }
  strong {
    font-weight: var(--t-weight-medium);
  }
  small {
    display: block;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-xs);
  }
  p {
    margin: 0;
    padding: var(--t-space-2);
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-plan-more {
    min-block-size: 2.75rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--t-color-accent);
    font: inherit;
    font-size: var(--t-text-sm);
    text-decoration: underline;
    cursor: pointer;
  }
  @media print {
    .t-plan-list {
      max-block-size: none;
    }
  }
</style>
