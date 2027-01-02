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
    /**
     * The plan's entries, with the one that is placed: as in PlanView. One that is no longer here while it is placed is kept as one
     * without a place, e.g. a further place of a thing that was taken off; if nobody did that here, it is said. So give those from
     * before while they are read again: an empty list says that all of them have gone.
     */
    items: readonly PlanItem[];
    /** The `key` of the entry that is placed (bindable): "Next" changes it. */
    item: string;
    /** The kinds of entries, for their letters. */
    kinds?: readonly PlanKind[] | undefined;
    /** The sheet to begin with, for an entry without a place. Default: the first. */
    sheet?: string | undefined;
    /**
     * Where the cross begins for an entry without a place, as close as `zoom` says. Default: the middle of the whole `sheet`. If a
     * pin of the same thing is there, nothing is put before somebody has chosen another spot.
     */
    start?: PlanPlace | undefined;
    /** Saves. */
    onplace: SavePlace;
    /** Whether somebody may place an entry: only those come next. Default: all. */
    mayPlace?: ((item: PlanItem) => boolean) | undefined;
    /** Whether an entry can be taken off: all, none, or as is said of each. Default `true`. */
    takeOff?: boolean | ((item: PlanItem) => boolean) | undefined;
    /** There are more entries than these: what has no place yet is then at least as many ("40+"). */
    more?: boolean | undefined;
    /** How much larger than the whole sheet an entry with a place, or `start`, is shown at first, from 1. PlanView passes its own. */
    zoom?: number | undefined;
    /**
     * Somebody is done, or leaves. Who doesn't wait until it is saved leaves too: then `unsaved` comes, a promise of the words why
     * it wasn't saved, or of nothing if it was. Show them, for nobody else does.
     */
    onclose: (unsaved?: Promise<string | undefined>) => void;
  }
</script>

<script lang="ts">
  import { Button, Combobox, NumberField } from '@clorat/tarol-design';
  import { tick, untrack } from 'svelte';
  import { PanZoom } from './pan-zoom.svelte.js';
  import { apart, arrange, depth, letters, mostPins, nearTo, thingOf, things, unit, ways, type Spot } from './plan.js';
  import { addressOf, picturesHere, type Shows } from './pictures.js';
  import PlanMissing from './PlanMissing.svelte';
  import PlanPicture from './PlanPicture.svelte';
  import PlanZoom from './PlanZoom.svelte';
  import { placingDe, placingEn } from './words-placing.js';
  import { pinName, spotText, words } from './words.js';

  let {
    sheets,
    items,
    item = $bindable(),
    kinds = [],
    sheet,
    start,
    onplace,
    mayPlace = () => true,
    takeOff = true,
    more = false,
    zoom = 1,
    onclose,
  }: PlanPlacingProps = $props();
  const say = words({ en: placingEn, de: placingDe });
  const pictures = picturesHere();
  const id = $props.id();
  let root = $state<HTMLElement>();
  let view = $state<HTMLDivElement>();

  // ---- what stands where ----
  const json = (i: PlanItem): string => JSON.stringify(i.place ?? null);
  /** The entry that is placed, as it was given last, and where among the others. */
  let kept = $state.raw<{ readonly item: PlanItem; readonly at: number }>();
  const bare = (i: PlanItem): PlanItem => ({
    ...i,
    place: undefined,
    placed: undefined,
    above: undefined,
    gone: undefined,
  });
  /** It had a place, which went without anything that was done here: who puts it there again should know that. */
  let theirs = $state(false);
  $effect.pre(() => {
    const key = item;
    const at = items.findIndex((i) => i.key === key);
    const given = items[at];
    untrack(() => {
      const before = kept?.item.key === key ? kept : undefined;
      const now = given ?? (before && bare(before.item));
      if (!now) return;
      if (now.place ?? now.above ?? now.placed) theirs = false;
      else if (before?.item.place) {
        const mine = saving ?? (saved[key]?.before === json(before.item) ? saved[key] : undefined);
        theirs = !mine || mine.place !== undefined;
      }
      kept = { item: now, at: given || !before ? at : before.at };
    });
  });
  /** The one that is placed isn't among the entries any more: until this is closed it is here, without a place. */
  const vanished = $derived(kept?.item.key === item && !items.some((i) => i.key === item));
  const all = $derived(kept && vanished ? items.toSpliced(kept.at, 0, bare(kept.item)) : items);
  /** What was saved here, until the application gives the entry anew. */
  let saved = $state.raw<Readonly<Record<string, { before: string; place: PlanPlace | undefined }>>>({});
  $effect.pre(() => {
    // once the application has given another place, only that counts, also when it is the one from before again
    const old = all.filter((i) => saved[i.key] && saved[i.key]?.before !== json(i)).map((i) => i.key);
    if (old.length > 0) saved = Object.fromEntries(Object.entries(saved).filter(([key]) => !old.includes(key)));
  });
  const rows = $derived(
    arrange(
      sheets,
      all.map((i) => {
        const now = saved[i.key];
        return now?.before === json(i)
          ? { ...i, place: now.place, placed: undefined, above: undefined, gone: undefined }
          : i;
      }),
    ),
  );
  const row = $derived(rows.find((r) => r.item.key === item));
  const takes = $derived(typeof takeOff === 'boolean' ? takeOff : row !== undefined && takeOff(row.item));
  /** Where it stands on this plan now. */
  const stands = $derived(row?.group === 'here' ? row.spot : undefined);
  /** Its thing has a place already, and this is a further one. */
  const isFurther = $derived(row?.mark === 'unplaced' && !row.without);
  let chosen = $state<string>();
  const current = $derived(sheets.find((s) => s.id === chosen) ?? sheets[0]);
  const deep = $derived(current ? depth(current) : unit);
  const others = $derived(
    rows.filter((r) => r.group === 'here' && r.spot?.sheet === current?.id && r.item.key !== item),
  );

  // ---- the cross ----
  const look = new PanZoom(
    () => deep,
    () => current?.width ?? 0,
    () => false,
    true,
  );
  let shows = $state<Shows>('loading');
  let again = $state.raw<() => void>();
  /** The spot under the cross, as it is stored. */
  const spot = $derived<Spot>({ x: Math.round(look.x), y: Math.round(look.y) });

  interface Done {
    readonly key: string;
    readonly name: string;
    readonly what: 'isPlaced' | 'isTaken' | 'isBack';
    /** Where it stands since then. */
    readonly place: PlanPlace | undefined;
    /** What "Undo" brings back. Without it there is no way back: the entry stood on another plan. */
    readonly was?: { readonly place: PlanPlace | undefined } | undefined;
  }
  /** What was saved last. While it is shown, nothing can be moved. */
  let done = $state.raw<Done>();
  /** What is being saved, and the words that come of it if it isn't. */
  let saving = $state.raw<{
    readonly place: PlanPlace | undefined;
    readonly unsaved: Promise<string | undefined>;
  }>();
  /** Whether that takes so long that somebody wonders. */
  let slow = $state(false);
  let problem = $state<string>();
  const aims = $derived(done === undefined);
  /** Whether that still holds. Once somebody else has put the entry elsewhere, "Undo" would undo what they did. */
  const holds = $derived.by(() => {
    const at = (p: PlanPlace | undefined) => p && [p.sheet, p.x, p.y].join();
    const now = row?.item;
    // what was taken off can have got a place on another plan
    return at(now?.place) === at(done?.place) && !!(now?.place ?? !(now?.above ?? now?.placed));
  });
  /** Somebody has clicked the sheet before going on to the next one. */
  let nudged = $state(false);
  /** The spot that counts: what is being saved, or else what is under the cross. */
  const aimed = $derived(saving?.place ?? spot);
  const near = $derived(nearTo(others, aimed));
  /** Whose pin that is: who sees it has only its letters. And how many there are, if not all are drawn. */
  const tag = $derived.by(() => {
    if (slow) return say('plan.saving');
    if (!aims) return '';
    return [
      ...(near ? [say('plan.spotNear', { name: pinName(say, near) })] : []),
      ...(others.length >= mostPins ? [say('plan.shown', { n: mostPins, total: others.length + 1 })] : []),
    ].join(' · ');
  });
  const pins = $derived.by(() => {
    const own = saving?.place ?? stands;
    return [
      ...(row && own?.sheet === current?.id ? [{ ...row, spot: own }] : []),
      // the one it is about is never the one that is left out
      ...others.slice(0, mostPins - 1),
    ];
  });

  function turn(to: string): void {
    chosen = to;
    look.fit();
    look.show(unit / 2, deep / 2);
  }
  /** The entry is taken up: the cross is where it stands, or stays where it is, near the one before. */
  let begun: string | undefined;
  const choices = 'select, input, textarea, [role=combobox], [role=radio], [role=option], [role=tab], [aria-pressed]';
  /** A spot that nobody has chosen: where the cross began, or was left when its sheet was taken out of the plan. */
  let left = $state.raw<Spot & { readonly sheet: string; readonly why: 'start' | 'sheet' }>();
  const unchosen = $derived(left?.sheet === current?.id && left?.x === look.x && left.y === look.y);
  function begin(key: string): void {
    const first = begun === undefined;
    begun = item = key;
    done = problem = undefined;
    nudged = theirs = false;
    const there = stands ?? (first && sheets.some((s) => s.id === start?.sheet) ? start : undefined);
    const from = there?.sheet ?? (first ? (sheets.find((s) => s.id === sheet) ?? sheets[0])?.id : undefined);
    if (from !== undefined && from !== chosen) turn(from);
    if (there) look.show(there.x, there.y, first ? zoom : 1);
    if (there && !stands) left = { sheet: there.sheet, x: look.x, y: look.y, why: 'start' };
    void tick().then(() => {
      // who chooses the plan above it goes through the choices with the arrow keys: the focus stays there
      const now = root?.ownerDocument.activeElement;
      if (now?.matches(choices) && !root?.contains(now)) return;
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
  const lost = $derived(unchosen && left?.why === 'sheet');
  /** It began where its thing stands already: a second pin there would never part from that one. */
  const onItself = $derived(
    unchosen &&
      left?.why === 'start' &&
      isFurther &&
      others.some(
        (r) =>
          row &&
          r.spot &&
          thingOf(r.item) === thingOf(row.item) &&
          Math.hypot(r.spot.x - look.x, r.spot.y - look.y) * look.scale < apart,
      ),
  );
  $effect.pre(() => {
    const [to] = sheets;
    if (chosen === undefined || !to || sheets.some((s) => s.id === chosen)) return;
    untrack(() => {
      turn(to.id);
      left = { sheet: to.id, x: look.x, y: look.y, why: 'sheet' };
    });
  });
  function moveTo({ x, y }: Spot): void {
    if (!saving) look.show(x, y);
  }

  // ---- saving ----
  type Answer = Awaited<ReturnType<typeof onplace>>;
  /** Why something wasn't saved, and whether the same can work at the next try. */
  function reasonOf(
    r: Exclude<Answer, { ok: true }>,
    name: string,
  ): { readonly says: string; readonly again?: string } {
    const v = r?.violation;
    const code = v?.kind === 'invalid' ? Object.values(v.errors)[0]?.[0] : v?.code;
    if (code === 'Stream.VersionConflict') return { says: aims ? say('plan.changed') : say('plan.isOther', { name }) };
    const passes = !r || r.status === 0 || r.status === 408 || r.status === 429 || r.status >= 500;
    return { says: say.code(code), ...(passes ? { again: say('plan.spotKept') } : {}) };
  }
  async function save(
    key: string,
    what: Done['what'],
    place: PlanPlace | undefined,
    was?: Done['was'],
  ): Promise<boolean> {
    const given = all.find((i) => i.key === key);
    if (saving || !given) return false;
    problem = undefined;
    const before = json(given);
    const sent = (async () => {
      try {
        const r = await onplace(given, place);
        return r?.ok ? undefined : reasonOf(r, given.name);
      } catch {
        return reasonOf(undefined, given.name);
      }
    })();
    const says = (reason: string): string => say('plan.notSavedNamed', { name: given.name, reason });
    saving = { place, unsaved: sent.then((no) => no && says(no.says)) };
    const timer = setTimeout(() => (slow = true), 500);
    const no = await sent;
    clearTimeout(timer);
    saving = undefined;
    slow = false;
    if (no) {
      // the application may have gone on to another entry
      problem =
        item === key
          ? [say('plan.notSaved', { reason: no.says }), ...(aims && no.again ? [no.again] : [])].join(' ')
          : says(no.says);
      return false;
    }
    saved = { ...saved, [key]: { before, place } };
    if (item !== key) return true;
    done = { key, name: given.name, what, place, was };
    await focusFirst();
    return true;
  }
  async function focusFirst(): Promise<void> {
    await tick();
    root?.querySelector<HTMLElement>('.t-placing-actions button')?.focus({ preventScroll: true });
  }
  /** Puts it at a spot: the one that was tapped, or else the one under the cross, if somebody has chosen that. */
  async function put(tapped?: Spot): Promise<void> {
    if (!aims || saving || !current || !row || ((lost || onItself) && !tapped)) return;
    if (wrong.length > 0 && !tapped) {
      empty = true;
      await tick();
      root?.querySelector<HTMLElement>('.t-placing-bar [aria-invalid]')?.focus();
      return;
    }
    const { x, y } = tapped ?? spot;
    const place = { sheet: current.id, x, y };
    // what stood on another plan can't be put back from here, and where there is no taking off, the first place has no way back
    const was = stands ? { place: stands } : row.mark === 'unplaced' && takes ? { place: undefined } : undefined;
    const key = item;
    if (await save(key, 'isPlaced', place, was)) return;
    if (item !== key || !sheets.some((s) => s.id === place.sheet)) return;
    // the sheet can be moved while it is being saved
    chosen = place.sheet;
    look.show(place.x, place.y);
  }
  async function undo({ key, was }: Done): Promise<void> {
    if (!was || (await save(key, was.place ? 'isBack' : 'isTaken', was.place))) return;
    // the button goes with what it would have undone
    if (item === key && !holds) await focusFirst();
  }

  /** What has no place yet: nothing that has one by another of its entries, and not what is only kept here. */
  const todo = $derived(
    rows.filter(
      (r) =>
        (r.group === 'unplaced' || r.group === 'gone') &&
        r.without &&
        !r.item.holder &&
        !(vanished && r === row) &&
        mayPlace(r.item),
    ),
  );
  const toGo = $derived(things(todo));
  /** The first of them after this one, or else the first of all. */
  const next = $derived.by(() => {
    const at = rows.findIndex((r) => r.item.key === item);
    const rest = todo.filter((r) => r.item.key !== item && !(row && thingOf(r.item) === thingOf(row.item)));
    return rest.find((r) => rows.indexOf(r) > at) ?? rest[0];
  });

  // ---- by pointer and keys ----
  function tap(e: MouseEvent): void {
    // a click that no pointer made has no spot
    if (!view || e.detail === 0) return;
    nudged = !aims;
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
    } else if (e.key === 'Enter') void put();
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
    onclose(saving?.unsaved);
  }

  // ---- the bar ----
  type Axis = 'x' | 'y';
  /** What is being typed, while the cross stays where that brought it: the field keeps "23.", what would be rounded, and what is no measure. */
  let typed = $state.raw<Spot & { readonly values: Readonly<Partial<Record<Axis, number | null>>> }>();
  const typing = $derived(typed?.x === spot.x && typed.y === spot.y ? typed.values : {});
  const isMeasure = (v: number | null | undefined): v is number => typeof v === 'number' && v >= 0 && v <= 100;
  const wrong = $derived((['x', 'y'] as const).filter((a) => typing[a] !== undefined && !isMeasure(typing[a])));
  /** An empty field is only wrong once somebody has left it, or wants to put the entry there. */
  let empty = $state(false);
  const measure = (axis: Axis): number | null =>
    typing[axis] === undefined
      ? Math.round((1000 * aimed[axis]) / (axis === 'x' ? unit : deep)) / 10
      : (typing[axis] ?? null);
  function type(axis: Axis, value: number | null): void {
    const values = { ...typing, [axis]: value };
    empty = false;
    if (isMeasure(value)) moveTo({ ...spot, [axis]: (value / 100) * (axis === 'x' ? unit : deep) });
    typed = { ...spot, values };
  }
  function typedIn(axis: Axis): void {
    empty = true;
    if (typed && !wrong.includes(axis)) typed = { ...typed, values: { ...typing, [axis]: undefined } };
  }
  const spots = $derived(
    rows.flatMap((r) =>
      r.group === 'here' && r.item.key !== item ? [{ key: r.item.key, name: pinName(say, r), spot: r.spot }] : [],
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
  /** What is read aloud: once, when the cross has rested for a moment, or when it takes long to save. */
  let said = $state('');
  $effect(() => {
    const [s, all, d, waits] = [spot, others, deep, slow];
    if (waits) {
      said = say('plan.saving');
      return;
    }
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
  const title = $derived(
    row &&
      say(stands ? 'plan.moveNamed' : isFurther ? 'plan.anotherPlaceNamed' : 'plan.placeNamed', {
        name: pinName(say, row),
      }),
  );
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
      <!-- it keeps its room, or the sheet would jump under the finger -->
      <span class={['t-placing-hint', { 't-placing-off': !aims }]}>{say('plan.crossHow')}</span>
    </p>
    {#if sheets.length > 1}
      <div class="t-placing-sheets" role="group" aria-label={say('plan.sheets')}>
        {#each sheets as s (s.id)}
          <button
            type="button"
            aria-pressed={s.id === current.id}
            disabled={saving !== undefined}
            onclick={() => {
              if (s.id !== current.id) turn(s.id);
            }}
          >
            {#if s.small !== undefined}<img
                src={addressOf(s.small)}
                {@attach pictures.draw(s, 'small', true)}
                alt=""
                loading="lazy"
                decoding="async"
              />{/if}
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
        class={['t-placing-view', { 't-placing-still': !aims }]}
        style:aspect-ratio="{unit} / {deep}"
        role="application"
        tabindex="0"
        aria-label={say('plan.cross', { name: row.item.name })}
        aria-describedby="{id}-keys{onItself ? ` ${id}-itself` : ''}"
        onclick={tap}
        onkeydown={keys}
      >
        <div
          class="t-placing-sheet"
          style:width="{unit * look.scale}px"
          style:height="{deep * look.scale}px"
          style:transform="translate({look.left}px, {look.top}px)"
        >
          {#key current.id}<PlanPicture sheet={current} {look} bind:shows bind:again />{/key}
          {#each pins as r (r.item.key)}
            <!-- who can't see them hears what is near -->
            <span
              aria-hidden="true"
              title={pinName(say, r)}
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
        {#if aims && !saving?.place}<span class="t-placing-cross"></span>{/if}
        {#if shows === 'loading'}
          <span class="t-placing-over t-placing-late">{say('plan.loading')}</span>
        {/if}
        {#if tag}<span class="t-placing-over t-placing-name" aria-hidden="true">{tag}</span>{/if}
      </div>
      <PlanZoom {look} {say} />
    </div>
    <PlanMissing aloud {shows} {say} onagain={() => again?.()} back={() => view} />
    <span id="{id}-keys" hidden>{say('plan.crossKeys')}</span>
    <span class="t-placing-hidden" role="status">{said}</span>

    {#if problem !== undefined}
      <p class="t-placing-problem" role="alert">
        {problem}
      </p>
    {/if}
    {#if aims && lost}<p class="t-placing-problem" role="alert">{say('plan.sheetLost')}</p>{/if}
    {#if aims && theirs && !stands}
      <p class="t-placing-problem" role="alert">{say('plan.isGone', { name: row.item.name })}</p>
    {/if}
    <p role="status">
      {#if done}
        {#if holds}{say(`plan.${done.what}`, { name: done.name })}
        {:else if problem === undefined}{say('plan.isOther', { name: done.name })}{/if}
        {#if toGo > 0}{say('plan.toGo', { n: more ? `${say.number(toGo)}+` : toGo })}{/if}
        {#if nudged && next}{say('plan.nextFirst', { next: say('plan.next', { name: next.item.name }) })}{/if}
      {/if}
    </p>
    {#if done}
      {const last = $derived(done)}
      <div class="t-placing-actions">
        {#if next}
          <Button
            aria-disabled={saving !== undefined}
            onclick={() => {
              if (!saving) begin(next.item.key);
            }}
          >
            {say('plan.next', { name: next.item.name })}
          </Button>
        {/if}
        <Button variant={next ? 'secondary' : 'primary'} onclick={leave}>{say('plan.done')}</Button>
        {#if last.was && (holds || saving)}
          <Button variant="secondary" loading={saving !== undefined} onclick={() => undo(last)}>
            {say('plan.undo')}
          </Button>
        {/if}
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
            readonly={saving !== undefined}
            error={wrong.includes(axis) && (empty || measure(axis) !== null) ? say('plan.measure') : undefined}
            bind:value={
              () => measure(axis),
              (v) => {
                type(axis, v);
              }
            }
            onblur={() => {
              typedIn(axis);
            }}
            onkeydown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              void put();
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
      {#if onItself}
        <p id="{id}-itself" class="t-placing-hint">{say('plan.onItself', { name: row.item.name })}</p>
      {/if}
      <div class="t-placing-actions">
        <Button
          loading={saving !== undefined}
          aria-disabled={lost || onItself}
          aria-describedby={onItself ? `${id}-itself` : undefined}
          onclick={() => put()}
        >
          {say('plan.put')}
        </Button>
        <Button variant="secondary" onclick={leave}>{say(slow ? 'plan.leaveIt' : 'plan.cancel')}</Button>
        {#if stands && takes}
          {const was = $derived(stands)}
          <Button
            variant="secondary"
            aria-disabled={saving !== undefined}
            onclick={() => save(item, 'isTaken', undefined, { place: was })}
          >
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
  p:has(> .t-placing-hint) > * {
    display: block;
  }
  .t-placing-off {
    visibility: hidden;
  }
  .t-placing-hint {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-placing-problem {
    padding-inline-start: var(--t-space-2);
    border-inline-start: 3px solid var(--t-color-danger);
  }
  /* as the design dims what can't be pressed: this keeps its focus, and the words above it say why */
  .t-placing-actions > :global([aria-disabled='true']) {
    opacity: 0.55;
    cursor: not-allowed;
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
  .t-placing-still {
    cursor: grab;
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
  .t-placing-name {
    inset-block: auto var(--t-space-2);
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
  .t-placing-bar {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(8rem, 100%), 1fr));
    gap: var(--t-space-2) var(--t-space-3);
    /* an error below one of them doesn't move the others */
    align-items: start;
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
