<!--
  @component
  Where one thing stands: a small piece of the sheet around its pin, and below it the words, e.g. "Building 2, Ground
  floor". For the thing's own page; it links to the plan, which opens at it (`at` of PlanView). It loads the small picture
  where there is one; where a function fetches it, that is called once the cutout is in view. A place that doesn't count any more
  is said, not drawn.
-->
<script module lang="ts">
  import type { PlanKind, PlanPlace, PlanSheet, PlanTone } from './plan.js';

  /** The props of PlanCutout. */
  export interface PlanCutoutProps {
    /** The name of the thing, e.g. "Camera 12". */
    name: string;
    /** The sheet its place names; `undefined` if the plan has it no more. */
    sheet: PlanSheet | undefined;
    /** Its place. */
    place: PlanPlace;
    /** The name of the plan, e.g. "Building 2". */
    plan?: string | undefined;
    /** Its kind, for the symbol in the pin. */
    kind?: PlanKind | undefined;
    /** The colour and sign of its state. */
    tone?: PlanTone | undefined;
    /** The address of the plan at this entry. */
    href?: string | undefined;
    /** Opens the plan at this entry, where there is no address. */
    onopen?: (() => void) | undefined;
    /** How much larger than the whole sheet, if that were as wide as the cutout. Default 4. */
    zoom?: number | undefined;
  }
</script>

<script lang="ts">
  import { depth, isOn, letters, unit } from './plan.js';
  import { addressOf, pictureOf, picturesHere, sizeOf, type Shows } from './pictures.js';
  import PlanMissing from './PlanMissing.svelte';
  import PlanSign from './PlanSign.svelte';
  import { words } from './words.js';

  let { name, sheet, place, plan, kind, tone, href, onopen, zoom = 4 }: PlanCutoutProps = $props();
  const say = words();
  const on = $derived(sheet && isOn(place, sheet) ? sheet : undefined);
  const size = $derived(on ? sizeOf(on) : 'src');
  const key = $derived(on && pictureOf(on, size));
  const pictures = picturesHere();
  /** The picture that there is, and the one that couldn't be had. */
  let drawn = $state.raw<unknown>();
  let broken = $state.raw<unknown>();
  let tries = $state(0);
  const shows = $derived<Shows>(
    !on || drawn === key || (tries === 0 && broken !== key) ? 'picture' : broken === key ? 'nothing' : 'again',
  );
  let link = $state<HTMLElement>();
  const where = $derived([plan, on ? on.name : say('plan.gone')].filter((s) => s !== undefined).join(', '));
</script>

{#snippet content()}
  {#if on}
    <span class="t-cutout-view">
      {#key tries}
        <img
          src={addressOf(on[size])}
          {@attach pictures.draw(on, size, true)}
          alt=""
          draggable="false"
          decoding="async"
          style:width="{zoom * 100}%"
          style:aspect-ratio="{unit} / {depth(on)}"
          style:translate="{-place.x / 100}% {(-100 * place.y) / depth(on)}%"
          onload={() => (drawn = key)}
          onerror={() => (broken = key)}
        />
      {/key}
      <!-- drawn by the style: a letter is no part of the link's name -->
      <span class="t-cutout-pin" data-drawn={letters(kind, name)}>
        <PlanSign {tone} />
      </span>
    </span>
  {/if}
  <span class="t-cutout-where">{where}</span>
{/snippet}

{#if href !== undefined}
  <a bind:this={link} class="t-cutout" {href} aria-label="{say('plan.where', { name })}: {where}">
    {@render content()}
  </a>
{:else if onopen}
  <button
    bind:this={link}
    type="button"
    class="t-cutout"
    aria-label="{say('plan.where', { name })}: {where}"
    onclick={onopen}
  >
    {@render content()}
  </button>
{:else}
  <div class="t-cutout" role="group" aria-label={say('plan.where', { name })}>{@render content()}</div>
{/if}
<!-- beside it: what stands in a link is read as its name -->
<PlanMissing
  {shows}
  {name}
  {say}
  onagain={() => {
    drawn = broken = undefined;
    if (on) pictures.again(on);
    tries++;
  }}
  back={() => link}
/>

<style>
  .t-cutout {
    display: block;
    inline-size: 100%;
    max-inline-size: 20rem;
    padding: 0;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
    text-align: start;
    text-decoration: none;
    overflow: hidden;
  }
  a.t-cutout,
  button.t-cutout {
    cursor: pointer;
  }
  a.t-cutout .t-cutout-where,
  button.t-cutout .t-cutout-where {
    color: var(--t-color-accent);
    text-decoration: underline;
  }
  .t-cutout-view {
    position: relative;
    display: block;
    aspect-ratio: 2 / 1;
    background: var(--t-color-bg-muted);
    overflow: hidden;
  }
  /* the middle of the view is the spot: the picture's corner there, and back by the spot's share of its size */
  img {
    position: absolute;
    left: 50%;
    top: 50%;
    max-inline-size: none;
    background: #fff;
  }
  .t-cutout-pin {
    position: absolute;
    left: 50%;
    top: 50%;
    display: inline-grid;
    place-items: center;
    min-inline-size: 1.75rem;
    block-size: 1.75rem;
    border: 2px solid var(--t-color-accent);
    border-radius: 0.875rem;
    background: var(--t-color-bg);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-bold);
    line-height: 1;
    translate: -50% -50%;
  }
  .t-cutout-pin::before {
    content: attr(data-drawn);
  }
  .t-cutout-pin > :global(.t-plan-sign) {
    position: absolute;
    top: -0.5rem;
    right: -0.5rem;
  }
  .t-cutout-where {
    display: block;
    padding: var(--t-space-2) var(--t-space-3);
    font-size: var(--t-text-sm);
    overflow-wrap: anywhere;
  }
</style>
