<!-- "Do the entries still fit?": the new drawing half transparent over the old one, with what stands there. -->
<script lang="ts">
  import { Button } from '@clorat/tarol-design';
  import { untrack } from 'svelte';
  import type { Drawing } from './drawing.js';
  import { PanZoom } from './pan-zoom.svelte.js';
  import {
    depth,
    letters,
    mostPins,
    nearTo,
    things,
    unit,
    ways,
    type PlanItem,
    type PlanSheet,
    type Spot,
  } from './plan.js';
  import type { Shows } from './pictures.js';
  import PlanMissing from './PlanMissing.svelte';
  import PlanPicture from './PlanPicture.svelte';
  import PlanZoom from './PlanZoom.svelte';
  import type { PlanSize } from './stored.js';
  import type { Say } from './words.js';

  let {
    name,
    before,
    old,
    drawing,
    items,
    say,
    onanswer,
  }: {
    /** The name of the sheet. */
    name: string;
    /** The sheet with the old picture. */
    before: PlanSheet;
    old: PlanSize;
    drawing: Drawing;
    /** What stands on the sheet. */
    items: readonly PlanItem[];
    say: Say;
    onanswer: (answer: 'yes' | 'no' | 'cancel') => void;
  } = $props();
  const id = $props.id();
  const deep = $derived(depth(old));
  const look = new PanZoom(
    () => deep,
    () => drawing.width,
    () => false,
  );
  let shows = $state<Shows>('loading');
  let again = $state.raw<() => void>();
  /** Which of the two is seen: where a wall moved, both of its lines are the same grey. */
  let shown = $state<'both' | 'onlyOld' | 'onlyNew'>('both');
  /** Where somebody has tapped, or with the keys what is in the middle: the entry there says its name. */
  let asks = $state.raw<Spot>();
  const rows = $derived(items.map((item) => ({ item, group: 'here' as const, spot: item.place })));
  const near = $derived(asks && nearTo(rows, asks)?.item);
  let view = $state<HTMLElement>();
  function tap(e: MouseEvent): void {
    const box = view?.getBoundingClientRect();
    if (!box || e.detail === 0) return;
    const [x, y] = look.at(e.clientX - box.left, e.clientY - box.top);
    asks = { x, y };
  }
  function keys(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = ways[e.key];
    if (way) look.pan(-60 * way[0], -60 * way[1]);
    else if (e.key === '+' || e.key === '=') look.by(1.5);
    else if (e.key === '-') look.by(1 / 1.5);
    else if (e.key === '0') look.fit();
    else return;
    asks = look.zoom > 1 ? { x: look.x, y: look.y } : undefined;
    e.preventDefault();
  }
  let question = $state<HTMLElement>();
  $effect(() => {
    untrack(() => question)?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="t-fits"
  role="group"
  aria-labelledby="{id}-q"
  aria-describedby="{id}-how"
  onkeydown={(e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    onanswer('cancel');
  }}
>
  <strong bind:this={question} id="{id}-q" tabindex="-1">{say('plan.fits')}</strong>
  <p id="{id}-how">
    {say('plan.fitsHow', { name })}
    {items.length > 0 ? say('plan.fitsSeen', { n: things(rows) }) : say('plan.fitsNone')}
  </p>
  <div class="t-fits-actions" role="group" aria-label={name}>
    {#each ['both', 'onlyOld', 'onlyNew'] as const as one (one)}
      <Button variant="secondary" aria-pressed={shown === one} onclick={() => (shown = one)}>
        {say(`plan.${one}`)}
      </Button>
    {/each}
  </div>
  <div class="t-fits-stage">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
    <div
      bind:this={view}
      {@attach look.attach}
      class={['t-fits-view', { 't-fits-moves': look.moves }]}
      style:aspect-ratio="{unit} / {deep}"
      role="application"
      tabindex="0"
      aria-label={name}
      onclick={tap}
      onkeydown={keys}
    >
      <div
        class="t-fits-sheet"
        style:width="{unit * look.scale}px"
        style:height="{deep * look.scale}px"
        style:transform="translate({look.left}px, {look.top}px)"
      >
        <div class={['t-fits-old', { 't-fits-off': shown === 'onlyNew' }]}>
          <PlanPicture sheet={before} {look} bind:shows bind:again />
        </div>
        <img
          class={{ 't-fits-new': shown === 'both', 't-fits-off': shown === 'onlyOld' }}
          src={drawing.url}
          alt=""
          draggable="false"
        />
        {#each items.slice(0, mostPins) as i (i.key)}
          <span
            aria-hidden="true"
            title={i.name}
            class={{ 't-fits-near': i === near }}
            style:left="{(i.place?.x ?? 0) / 100}%"
            style:top="{(100 * (i.place?.y ?? 0)) / deep}%"
            data-drawn={letters(undefined, i.name)}
          ></span>
        {/each}
      </div>
      {#if near}<p class="t-fits-over" role="status">{near.name}</p>{/if}
    </div>
    <PlanZoom {look} {say} />
  </div>
  <PlanMissing aloud {shows} {say} onagain={() => again?.()} back={() => view} />
  <div class="t-fits-actions">
    {#each [{ answer: 'yes', says: 'plan.fitsYes' }, { answer: 'no', says: 'plan.fitsNo' }, { answer: 'cancel', says: 'plan.cancel' }] as const as a (a.answer)}
      <Button
        variant={a.answer === 'yes' ? 'primary' : 'secondary'}
        onclick={() => {
          onanswer(a.answer);
        }}
      >
        {say(a.says)}
      </Button>
    {/each}
  </div>
</div>

<style>
  .t-fits {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
  }
  strong {
    outline: none;
  }
  p {
    margin: 0;
  }
  .t-fits-stage {
    position: relative;
    /* through its proportions the least height would be a least width too, and wider than a phone */
    contain: inline-size;
  }
  .t-fits-view {
    position: relative;
    inline-size: 100%;
    block-size: auto;
    min-block-size: min(12rem, 50vh);
    max-block-size: 60vh;
    overflow: hidden;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg-subtle);
    touch-action: pan-x pan-y;
    user-select: none;
    isolation: isolate;
  }
  .t-fits-moves {
    cursor: grab;
    touch-action: none;
  }
  .t-fits-sheet {
    position: absolute;
    left: 0;
    top: 0;
    background: #fff;
  }
  .t-fits-old,
  img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
  }
  .t-fits-new {
    opacity: 0.5;
  }
  .t-fits-off {
    visibility: hidden;
  }
  .t-fits-over {
    position: absolute;
    inset-block-end: var(--t-space-2);
    inset-inline-start: var(--t-space-2);
    max-inline-size: calc(100% - 4.5rem);
    padding: var(--t-space-1) var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    pointer-events: none;
  }
  span {
    position: absolute;
    display: grid;
    place-items: center;
    min-inline-size: 1.25rem;
    block-size: 1.25rem;
    border: 2px solid var(--t-color-accent);
    border-radius: 0.625rem;
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-bold);
    line-height: 1;
    translate: -50% -50%;
  }
  .t-fits-near {
    z-index: 1;
    background: var(--t-color-accent);
    color: var(--t-color-accent-fg);
  }
  .t-fits-actions :global([aria-pressed='true']) {
    border-color: var(--t-color-accent);
    background: color-mix(in srgb, var(--t-color-accent) 12%, var(--t-color-bg));
    box-shadow: inset 0 0 0 1px var(--t-color-accent);
  }
  span::before {
    content: attr(data-drawn);
  }
  .t-fits-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2);
  }
</style>
