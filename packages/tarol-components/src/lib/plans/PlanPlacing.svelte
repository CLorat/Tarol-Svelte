<!--
  @component
  Puts an entry on a sheet, moves it or takes it off. A cross stands in the middle and the sheet moves under it: by mouse,
  finger, the arrows, or by typing how far from the left and the top, or whose spot it is. A click or a tap puts the entry
  there at once. The application saves (`onplace`); what it refuses, or a lost connection, is said and the spot is kept.
  After saving there is "Undo" and the next entry without a place. PlanView loads it when somebody places; on the page of
  one thing it stands alone.
-->
<script module lang="ts">
  import type { PlanItem, PlanKind, PlanPlace, PlanSheet, SavePlace } from './plan.js';

  /** The props of PlanPlacing. */
  export interface PlanPlacingProps {
    /** The plan's sheets, in their order. */
    sheets: readonly PlanSheet[];
    /** The plan's entries, with the one that is placed: as in PlanView. */
    items: readonly PlanItem[];
    /** The `key` of the entry that is placed (bindable): "Next" changes it. */
    item: string;
    /** The kinds of entries, for their letters. */
    kinds?: readonly PlanKind[] | undefined;
    /** The sheet to begin with, for an entry without a place. Default: the first. */
    sheet?: string | undefined;
    /** Saves. */
    onplace: SavePlace;
    /** Whether somebody may place an entry: only those come next. Default: all. */
    mayPlace?: ((item: PlanItem) => boolean) | undefined;
    /** Whether an entry can be taken off. Default `true`. */
    takeOff?: boolean | undefined;
    /** Somebody is done, or leaves. */
    onclose: () => void;
  }
</script>

<script lang="ts">
  import { Button, Combobox, NumberField } from '@clorat/tarol-design';
  import { tick, untrack } from 'svelte';
  import { PanZoom } from './pan-zoom.svelte.js';
  import { arrange, depth, letters, mostPins, nearTo, unit, ways, type Spot } from './plan.js';
  import PlanPicture from './PlanPicture.svelte';
  import { placingDe, placingEn } from './words-placing.js';
  import { spotText, words } from './words.js';

  let {
    sheets,
    items,
    item = $bindable(),
    kinds = [],
    sheet,
    onplace,
    mayPlace = () => true,
    takeOff = true,
    onclose,
  }: PlanPlacingProps = $props();
  const say = words({ en: placingEn, de: placingDe });
  const id = $props.id();
  let root = $state<HTMLElement>();
  let view = $state<HTMLDivElement>();

  // ---- what stands where ----
  const json = (i: PlanItem): string => JSON.stringify(i.place ?? null);
  /** What was saved here, until the application gives the entry anew. */
  let saved = $state.raw<Readonly<Record<string, { before: string; place: PlanPlace | undefined }>>>({});
  const rows = $derived(
    arrange(
      sheets,
      items.map((i) => {
        const now = saved[i.key];
        return now?.before === json(i)
          ? { ...i, place: now.place, placed: undefined, above: undefined, gone: undefined }
          : i;
      }),
    ),
  );
  const row = $derived(rows.find((r) => r.item.key === item));
  /** Where it stands on this plan now. */
  const stands = $derived(row?.group === 'here' ? row.spot : undefined);
  let chosen = $state<string>();
  const current = $derived([chosen, sheet].flatMap((key) => sheets.find((s) => s.id === key) ?? [])[0] ?? sheets[0]);
  const deep = $derived(current ? depth(current) : unit);
  const here = $derived(rows.filter((r) => r.group === 'here' && r.spot?.sheet === current?.id));
  const others = $derived(here.filter((r) => r.item.key !== item));

  // ---- the cross ----
  const look = new PanZoom(
    () => deep,
    () => current?.width ?? 0,
    () => false,
    true,
  );
  let shows = $state<'loading' | 'picture' | 'nothing'>('loading');
  /** The spot under the cross, as it is stored. */
  const spot = $derived<Spot>({ x: Math.round(look.x), y: Math.round(look.y) });
  const near = $derived(nearTo(others, spot));

  interface Done {
    readonly name: string;
    readonly what: 'isPlaced' | 'isTaken' | 'isBack';
    /** What "Undo" brings back. Without it there is no way back: the entry stood on another plan. */
    readonly was?: { readonly place: PlanPlace | undefined } | undefined;
  }
  /** What was saved last. While it is shown, nothing can be moved. */
  let done = $state.raw<Done>();
  let saving = $state(false);
  let problem = $state<string>();
  const aims = $derived(done === undefined);

  function turn(to: string): void {
    chosen = to;
    look.fit();
    look.show(unit / 2, deep / 2);
  }
  /** The entry is taken up: the cross is where it stands, or stays where it is, near the one before. */
  let begun: string | undefined;
  function begin(key: string): void {
    const first = begun === undefined;
    begun = item = key;
    done = problem = undefined;
    if (stands) {
      if (stands.sheet !== current?.id) turn(stands.sheet);
      look.show(stands.x, stands.y);
    } else if (first && current) turn(current.id);
    void tick().then(() => {
      view?.focus({ preventScroll: true });
      root?.scrollIntoView({ block: 'nearest' });
    });
  }
  $effect.pre(() => {
    const key = item;
    if (key !== begun)
      untrack(() => {
        begin(key);
      });
  });
  function moveTo({ x, y }: Spot): void {
    if (!saving) look.show(x, y);
  }

  // ---- saving ----
  function reasonOf(r: Exclude<Awaited<ReturnType<typeof onplace>>, { ok: true }> | undefined): string {
    const v = r?.violation;
    const code = v?.kind === 'invalid' ? Object.values(v.errors)[0]?.[0] : v?.code;
    return say.code(code);
  }
  async function save(what: Done['what'], place: PlanPlace | undefined, was?: Done['was']): Promise<boolean> {
    const given = items.find((i) => i.key === item);
    if (saving || !given) return false;
    saving = true;
    problem = undefined;
    const before = json(given);
    let r: Awaited<ReturnType<typeof onplace>> | undefined;
    try {
      r = await onplace(given, place);
    } catch {
      r = undefined;
    }
    saving = false;
    if (!r?.ok) {
      problem = reasonOf(r);
      return false;
    }
    saved = { ...saved, [given.key]: { before, place } };
    done = { name: given.name, what, was };
    await tick();
    root?.querySelector<HTMLElement>('.t-placing-actions button')?.focus({ preventScroll: true });
    return true;
  }
  async function put(to: Spot): Promise<void> {
    if (!aims || !current || !row) return;
    const place = { sheet: current.id, x: to.x, y: to.y };
    // what stood on another plan can't be put back from here, and where there is no taking off, the first place has no way back
    const was = stands ? { place: stands } : row.mark === 'unplaced' && takeOff ? { place: undefined } : undefined;
    if (!(await save('isPlaced', place, was)) && problem !== undefined) {
      // the sheet can be moved while it is being saved
      chosen = place.sheet;
      look.show(place.x, place.y);
    }
  }
  const undo = (was: NonNullable<Done['was']>): Promise<boolean> => save(was.place ? 'isBack' : 'isTaken', was.place);

  /** What has no place yet: the first after this one, or else the first of all. */
  const todo = $derived(
    rows.filter((r) => (r.group === 'unplaced' || r.group === 'gone') && r.item.key !== item && mayPlace(r.item)),
  );
  const next = $derived.by(() => {
    const at = rows.findIndex((r) => r.item.key === item);
    return todo.find((r) => rows.indexOf(r) > at) ?? todo[0];
  });

  // ---- by pointer and keys ----
  function tap(e: MouseEvent): void {
    // a click that no pointer made has no spot
    if (!view || e.detail === 0) return;
    const box = view.getBoundingClientRect();
    const [x, y] = look.at(e.clientX - box.left - view.clientLeft, e.clientY - box.top - view.clientTop);
    if (x >= 0 && y >= 0 && x <= unit && y <= deep) void put({ x: Math.round(x), y: Math.round(y) });
  }
  function keys(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = ways[e.key];
    if (way && look.scale > 0) {
      // a step is never less than one of the unit
      const by = Math.max(1, (e.shiftKey ? 1 : 10) / look.scale);
      moveTo({ x: spot.x + way[0] * by, y: spot.y + way[1] * by });
    } else if (e.key === 'Enter') void put(spot);
    else if (e.key === '+' || e.key === '=') look.by(1.5);
    else if (e.key === '-') look.by(1 / 1.5);
    else if (e.key === '0') look.fit();
    else return;
    e.preventDefault();
  }
  // who still holds the key that opened this, or saved, must not put or press what has the focus now
  function held(e: KeyboardEvent): void {
    if (!e.repeat || e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
  }
  function escape(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    leave();
  }
  function leave(): void {
    // nobody would see what becomes of it
    if (!saving) onclose();
  }

  // ---- the bar ----
  /** What is being typed: the field keeps it, also "23." and what would be rounded. */
  let typed = $state.raw<{ readonly axis: 'x' | 'y'; readonly value: number | null }>();
  const measure = (axis: 'x' | 'y'): number | null =>
    typed?.axis === axis ? typed.value : Math.round((1000 * spot[axis]) / (axis === 'x' ? unit : deep)) / 10;
  function type(axis: 'x' | 'y', value: number | null): void {
    typed = { axis, value };
    if (value !== null && value >= 0 && value <= 100)
      moveTo({ ...spot, [axis]: (value / 100) * (axis === 'x' ? unit : deep) });
  }
  const spots = $derived(
    rows.flatMap((r) =>
      r.group === 'here' && r.item.key !== item ? [{ key: r.item.key, name: r.item.name, spot: r.spot }] : [],
    ),
  );
  let like = $state<string | null>(null);
  /** The entry whose spot was chosen, while the cross is still there. */
  const same = $derived.by(() => {
    const p = spots.find((s) => s.key === like)?.spot;
    return p?.sheet === current?.id && p?.x === spot.x && p.y === spot.y ? like : null;
  });
  function sameAs(key: string | null): void {
    const p = spots.find((s) => s.key === key)?.spot;
    if (!p || saving) return;
    like = key;
    if (p.sheet !== current?.id) turn(p.sheet);
    look.show(p.x, p.y);
  }
  /** What is read aloud: once, when the cross has rested for a moment. */
  let said = $state('');
  $effect(() => {
    const [s, all, d] = [spot, others, deep];
    if (!aims) {
      said = '';
      return;
    }
    const timer = setTimeout(() => {
      said = spotText(say, all, s, d);
    }, 500);
    return () => {
      clearTimeout(timer);
    };
  });
  const title = $derived(row && say(stands ? 'plan.moveNamed' : 'plan.placeNamed', { name: row.item.name }));
</script>

<!-- the keys are for the whole of it, whatever has the focus -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  bind:this={root}
  class="t-placing"
  aria-label={done ? done.name : title}
  onkeydowncapture={held}
  onkeydown={escape}
>
  {#if row && current}
    <p>
      <strong>{done ? row.item.name : title}</strong>
      {#if aims}<span class="t-placing-hint">{say('plan.crossHow')}</span>{/if}
    </p>
    {#if sheets.length > 1}
      <div class="t-placing-sheets" role="group" aria-label={say('plan.sheets')}>
        {#each sheets as s (s.id)}
          <button
            type="button"
            aria-pressed={s.id === current.id}
            disabled={saving}
            onclick={() => {
              if (s.id !== current.id) turn(s.id);
            }}
          >
            {#if s.small !== undefined}<img src={s.small} alt="" loading="lazy" decoding="async" />{/if}
            {s.name}
          </button>
        {/each}
      </div>
    {/if}
    <div class="t-placing-stage">
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
      <div
        bind:this={view}
        {@attach look.attach}
        class="t-placing-view"
        style:aspect-ratio="{unit} / {deep}"
        role="application"
        tabindex="0"
        aria-label={say('plan.cross', { name: row.item.name })}
        aria-describedby="{id}-keys"
        onclick={tap}
        onkeydown={keys}
      >
        <div
          class="t-placing-sheet"
          style:width="{unit * look.scale}px"
          style:height="{deep * look.scale}px"
          style:transform="translate({look.left}px, {look.top}px)"
        >
          {#key current.id}<PlanPicture sheet={current} {look} bind:shows />{/key}
          {#each here.slice(0, mostPins) as r (r.item.key)}
            <!-- who can't see them hears what is near -->
            <span
              aria-hidden="true"
              class={['t-placing-pin', { 't-placing-own': r.item.key === item, 't-placing-near': aims && r === near }]}
              style:left="{(r.spot?.x ?? 0) / 100}%"
              style:top="{(100 * (r.spot?.y ?? 0)) / deep}%"
              data-drawn={letters(
                kinds.find((k) => k.key === r.item.kind),
                r.item.name,
              )}
            ></span>
          {/each}
        </div>
        {#if aims}<span class="t-placing-cross"></span>{/if}
        {#if shows !== 'picture'}
          <span class={['t-placing-over', { 't-placing-late': shows === 'loading' }]}>
            {say(shows === 'nothing' ? 'plan.noPicture' : 'plan.loading')}
          </span>
        {/if}
      </div>
      <div class="t-placing-zoom">
        <Button
          variant="secondary"
          aria-label={say('plan.zoomIn')}
          title={say('plan.zoomIn')}
          onclick={() => {
            look.by(1.5);
          }}
        >
          +
        </Button>
        <Button
          variant="secondary"
          aria-label={say('plan.zoomOut')}
          title={say('plan.zoomOut')}
          onclick={() => {
            look.by(1 / 1.5);
          }}
        >
          −
        </Button>
      </div>
    </div>
    <span id="{id}-keys" hidden>{say('plan.crossKeys')}</span>
    <span class="t-placing-hidden" role="status">{said}</span>

    {#if problem !== undefined}
      <p class="t-placing-problem" role="alert">
        {[say('plan.notSaved', { reason: problem }), ...(aims ? [say('plan.spotKept')] : [])].join(' ')}
      </p>
    {/if}
    <p role="status">
      {#if done}
        {say(`plan.${done.what}`, { name: done.name })}
        {#if todo.length > 0}{say('plan.toGo', { n: todo.length })}{/if}
      {/if}
    </p>
    {#if done}
      {const was = $derived(done.was)}
      <div class="t-placing-actions">
        {#if next}
          <Button
            aria-disabled={saving}
            onclick={() => {
              if (!saving) begin(next.item.key);
            }}
          >
            {say('plan.next', { name: next.item.name })}
          </Button>
        {/if}
        <Button variant={next ? 'secondary' : 'primary'} onclick={leave}>{say('plan.done')}</Button>
        {#if was}<Button variant="secondary" loading={saving} onclick={() => undo(was)}>{say('plan.undo')}</Button>{/if}
        <Button
          variant="secondary"
          onclick={() => {
            if (!saving) begin(item);
          }}
        >
          {say(stands ? 'plan.move' : 'plan.place')}
        </Button>
      </div>
    {:else}
      {#if !stands && (row.item.above ?? row.item.placed)}
        <p class="t-placing-hint">
          {row.item.above ? say('plan.leaves', { name: row.item.above.name }) : say('plan.leavesOther')}
        </p>
      {/if}
      <div class="t-placing-bar">
        {#each ['x', 'y'] as const as axis (axis)}
          <!-- Enter in a form around it would send that -->
          <NumberField
            label={say(axis === 'x' ? 'plan.fromLeft' : 'plan.fromTop')}
            min="0"
            max="100"
            step="0.1"
            readonly={saving}
            bind:value={
              () => measure(axis),
              (v) => {
                type(axis, v);
              }
            }
            onblur={() => (typed = undefined)}
            onkeydown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              void put(spot);
            }}
          />
        {/each}
        {#if spots.length > 0}
          <div class="t-placing-same">
            <Combobox
              label={say('plan.sameSpot')}
              options={spots.map((s) => ({
                value: s.key,
                label:
                  sheets.length > 1
                    ? say('plan.onSheet', { name: s.name, sheet: sheets.find((x) => x.id === s.spot?.sheet)?.name })
                    : s.name,
              }))}
              bind:value={() => same, sameAs}
            />
          </div>
        {/if}
      </div>
      <div class="t-placing-actions">
        <Button loading={saving} onclick={() => put(spot)}>{say('plan.put')}</Button>
        <Button variant="secondary" aria-disabled={saving} onclick={leave}>{say('plan.cancel')}</Button>
        {#if stands && takeOff}
          {const was = $derived(stands)}
          <Button variant="secondary" aria-disabled={saving} onclick={() => save('isTaken', undefined, { place: was })}>
            {say('plan.takeOff')}
          </Button>
        {/if}
      </div>
    {/if}
  {:else}
    <p>{say(current ? 'plan.unknown' : 'plan.noSheet')}</p>
    <div class="t-placing-actions">
      <Button variant="secondary" onclick={leave}>{say('plan.close')}</Button>
    </div>
  {/if}
</section>

<style>
  .t-placing {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-3);
    inline-size: 100%;
    min-inline-size: 0;
    color: var(--t-color-fg);
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
  }
  p:empty {
    display: none;
  }
  .t-placing-hint {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-placing-problem {
    padding-inline-start: var(--t-space-2);
    border-inline-start: 3px solid var(--t-color-danger);
  }
  .t-placing-sheets {
    display: flex;
    gap: var(--t-space-2);
    padding: 2px;
    overflow-x: auto;
  }
  .t-placing-sheets button {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--t-space-2);
    max-inline-size: 14rem;
    min-block-size: 2.75rem;
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    color: inherit;
    font: inherit;
    font-size: var(--t-text-sm);
    cursor: pointer;
  }
  .t-placing-sheets [aria-pressed='true'] {
    border-color: var(--t-color-accent);
    background: color-mix(in srgb, var(--t-color-accent) 12%, var(--t-color-bg));
    box-shadow: inset 0 0 0 1px var(--t-color-accent);
  }
  .t-placing-sheets img {
    inline-size: 2.75rem;
    block-size: 2rem;
    object-fit: contain;
    background: #fff;
  }
  .t-placing-stage {
    position: relative;
    /* through its proportions the least height would be a least width too, and wider than a phone */
    contain: inline-size;
  }
  .t-placing-view {
    position: relative;
    inline-size: 100%;
    block-size: auto;
    min-block-size: min(14rem, 50vh);
    max-block-size: clamp(10rem, 55vh, 44rem);
    overflow: hidden;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg-subtle);
    cursor: crosshair;
    touch-action: none;
    user-select: none;
    isolation: isolate;
  }
  /* a spot of a picture is the same in every language: left and top, not start */
  .t-placing-sheet {
    position: absolute;
    left: 0;
    top: 0;
    background: #fff;
  }
  .t-placing-pin {
    position: absolute;
    display: grid;
    place-items: center;
    min-inline-size: 1.25rem;
    block-size: 1.25rem;
    border: 1px solid var(--t-color-border-strong);
    border-radius: 0.625rem;
    background: var(--t-color-bg);
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-bold);
    line-height: 1;
    translate: -50% -50%;
  }
  .t-placing-pin::before {
    content: attr(data-drawn);
  }
  .t-placing-near {
    border-width: 2px;
    border-color: var(--t-color-accent);
  }
  .t-placing-own {
    z-index: 1;
    border: 2px solid var(--t-color-accent);
    box-shadow: 0 0 0 2px var(--t-color-bg);
  }
  .t-placing-cross {
    position: absolute;
    left: 50%;
    top: 50%;
    z-index: 2;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    border: 2px solid var(--t-color-accent);
    border-radius: 50%;
    background:
      linear-gradient(var(--t-color-accent), var(--t-color-accent)) center / 2px 100% no-repeat,
      linear-gradient(var(--t-color-accent), var(--t-color-accent)) center / 100% 2px no-repeat;
    box-shadow: 0 0 0 2px var(--t-color-bg);
    translate: -50% -50%;
    pointer-events: none;
  }
  .t-placing-over {
    position: absolute;
    inset-block-start: var(--t-space-2);
    inset-inline-start: var(--t-space-2);
    max-inline-size: calc(100% - 4.5rem);
    padding: var(--t-space-1) var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    font-size: var(--t-text-sm);
    pointer-events: none;
  }
  /* most pictures are there at once: then nothing flashes */
  .t-placing-late {
    animation: t-placing-late 0s 0.5s backwards;
  }
  @keyframes t-placing-late {
    from {
      visibility: hidden;
    }
  }
  .t-placing-zoom {
    position: absolute;
    inset-block-start: var(--t-space-2);
    inset-inline-end: var(--t-space-2);
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
  }
  .t-placing-bar {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(8rem, 100%), 1fr));
    gap: var(--t-space-2) var(--t-space-3);
    align-items: end;
  }
  .t-placing-same {
    min-inline-size: 0;
  }
  .t-placing-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--t-space-2);
  }
  .t-placing-hidden {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (pointer: coarse) {
    .t-placing {
      --t-control-height: 2.75rem;
    }
  }
</style>
