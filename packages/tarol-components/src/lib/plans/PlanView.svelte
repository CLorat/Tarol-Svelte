<!--
  @component
  A plan: one of several sheets (pictures) with a pin for each entry on it, and beside it the list that says the same. The
  legend's kinds and states are switches, each with the number of things it keeps, and the line above always says how many
  of how many are shown. One thing with several pins is counted once there, and the line says how many pins are further ones.
  An entry that stands in something on the plan is counted at that pin; one that is on another plan, not placed yet or no longer
  on the plan is in the list under that name, so the groups add up. Pins that would touch are one bubble with their number,
  which zooms in until they part. Drag, pinch, Ctrl and wheel, buttons and keys move the sheet; "Large" fills the window. `at`
  shows one entry, `onspot` offers a spot for something new, and "Print" gives a page per sheet with numbers and what they are.
  Without `items` it is a drawing to look at: the sheets alone, on the screen and on paper. It knows no server: the entries are
  plain data.
-->
<script module lang="ts">
  import type { Snippet } from 'svelte';
  import type {
    PlanFilter,
    PlanItem,
    PlanKind,
    PlanNarrowed,
    PlanNumbers,
    PlanPlace,
    PlanSheet,
    PlanState,
    SavePlace,
  } from './plan.js';

  /** The props of PlanView. */
  export interface PlanViewProps {
    /** The name of the plan (the app's own text), e.g. "Building 2". */
    label: string;
    /** Its sheets, in their order. */
    sheets: readonly PlanSheet[];
    /**
     * What stands on it and what belongs to it, in the order of the list. Leave it out for a drawing on which nothing is meant to
     * stand: then there is no list, no switch and no number, nothing is missed on an empty sheet, and every sheet is printed.
     * Give those from before while they are read again: an empty list says that all of them have gone.
     */
    items?: readonly PlanItem[] | undefined;
    /** The kinds of entries: the first row of the legend. */
    kinds?: readonly PlanKind[] | undefined;
    /** The states: the second row. */
    states?: readonly PlanState[] | undefined;
    /** The switches that are on (bindable): give it to start with "open only", or keep it in the address. */
    filter?: PlanFilter | undefined;
    /** The sheet that is shown (bindable). Default: the first one with something to show. */
    sheet?: string | undefined;
    /** The `key` of the entry that is shown with its card (bindable). Set from outside, its sheet opens, zoomed in on it. */
    at?: string | undefined;
    /** What the application itself has left out before it gave the entries. */
    narrowed?: PlanNarrowed | undefined;
    /** There are more entries than these: the plan then says so, and writes its numbers as "40+". */
    more?: boolean | undefined;
    /** How many there are of each sort, from who knows all: then the numbers are exact, and say how many of them are shown. */
    numbers?: PlanNumbers | undefined;
    /** A sentence that is always shown and printed, e.g. "Shows what you may see." */
    note?: string | undefined;
    /** Opens the page of an entry that has no `href`. */
    onopen?: ((item: PlanItem) => void) | undefined;
    /** Somebody chose an empty spot for something new. Give it only to who may do that. */
    onspot?: ((place: PlanPlace) => void) | undefined;
    /**
     * Saves where somebody puts an entry (without a place: it is taken off), e.g. `(item, place) => client.change(…)`. With it an
     * entry has "Place" or "Move". Give it only to who may do that.
     */
    onplace?: SavePlace | undefined;
    /** Whether somebody may place this entry. Default: every one. */
    mayPlace?: ((item: PlanItem) => boolean) | undefined;
    /** Whether somebody may take this entry off again. Default: every one that may be placed. */
    mayTakeOff?: ((item: PlanItem) => boolean) | undefined;
    /**
     * The entry for a further place of the thing that this one is, with a `key` of its own and the same `thing`; or `undefined` if
     * it can have no more. With it and `onplace`, an entry that has a place has "Another place" too. It is asked again when
     * somebody presses that, and its entry is given to `onplace`, whether or not it is among `items` by then. The `key` is the one
     * that the place has in `items` once it is saved: if the server makes the ids, keep which of them is which. One that an entry
     * with a place has already is an error, for that place would be moved.
     */
    further?: ((item: PlanItem) => PlanItem | undefined) | undefined;
    /** What the button for such a spot says. Default "New here". */
    spotLabel?: string | undefined;
    /** Draws the symbol of a kind (its `key`) in a pin, instead of its letters. */
    symbol?: Snippet<[string]> | undefined;
    /** More in the card of an entry, e.g. a photo. */
    card?: Snippet<[PlanItem]> | undefined;
  }
</script>

<script lang="ts">
  import { Button } from '@clorat/tarol-design';
  import { flushSync, tick, untrack } from 'svelte';
  import type PlanPlacing from './PlanPlacing.svelte';
  import { PanZoom } from './pan-zoom.svelte.js';
  import Paper from './Paper.svelte';
  import {
    apart as near,
    arrange,
    bundle,
    depth,
    fits,
    holding,
    letters,
    mostPins,
    nearest,
    reveal,
    roomsOf,
    sameFilter,
    thingOf,
    things,
    unit,
    ways,
    worst,
    type PlanRow,
  } from './plan.js';
  import { addressOf, picturesHere, type Shows } from './pictures.js';
  import PlanList from './PlanList.svelte';
  import PlanMissing from './PlanMissing.svelte';
  import PlanPaper from './PlanPaper.svelte';
  import PlanPicture from './PlanPicture.svelte';
  import PlanSign from './PlanSign.svelte';
  import { spotText, words } from './words.js';

  let {
    label,
    sheets,
    items: entries,
    kinds = [],
    states = [],
    filter: given = $bindable(),
    sheet = $bindable(),
    at = $bindable(),
    narrowed,
    more = false,
    numbers,
    note,
    onopen,
    onspot,
    onplace,
    mayPlace = () => true,
    mayTakeOff = () => true,
    further,
    spotLabel,
    symbol,
    card,
  }: PlanViewProps = $props();
  const say = words();
  const pictures = picturesHere();
  const filter = $derived(given ?? {});
  const items = $derived(entries ?? []);
  const id = $props.id();
  let root = $state<HTMLElement>();
  let view = $state<HTMLDivElement>();
  let end = $state<HTMLSpanElement>();

  // ---- how many ----
  const rows = $derived(arrange(sheets, items));
  const byKey = $derived(new Map(rows.map((r) => [r.item.key, r])));
  const shown = $derived(rows.filter((r) => fits(r, filter)));
  /** The things that are given. */
  const mine = $derived(things(rows.filter((r) => !r.item.holder)));
  /** One of them has several pins here: then a pin is no entry, and isn't called one. */
  const several = $derived(rows.some((r) => r.pin));
  /** All there are, from outside. Fewer than are given can't be all. */
  const total = $derived(numbers && numbers.total >= mine ? numbers.total : undefined);
  const partly = $derived(total === undefined ? more : total > mine);
  /** Numbers that count: as long as something is missing, and for the switches that are on. */
  const told = $derived(numbers && partly && sameFilter(numbers.filter, filter) ? numbers : undefined);
  const isTold = (n: number, all: number | undefined): all is number => all !== undefined && all >= n;
  /** A number of things: how many there are, or, where nobody says it, at least as many as are given. */
  const count = (n: number, all?: number, open = partly): string =>
    isTold(n, all) ? say.number(all) : say.number(n) + (open ? '+' : '');
  /**
   * How many the switches keep of all there are, if it is known: the numbers of a row's own switches add up to it. A thing whose
   * entries have several of them is in each: of those that are here it is known.
   */
  const kept = $derived.by(() => {
    for (const [row, of] of [
      ['kinds', 'kind'],
      ['states', 'state'],
    ] as const)
      if (filter[row]?.length)
        return filter[row].reduce(
          (sum, key) => sum + (told?.[row]?.[key] ?? NaN) - things(shown.filter((r) => r.item[of] === key)),
          things(shown),
        );
    return filter.unplaced ? told?.without : total;
  });
  /** Something that the switches keep isn't here. What they leave out can be missing without anybody seeing less. */
  const less = $derived(partly && kept !== things(shown));
  /** The same where they stand below it, or are drawn: "40 of 200". */
  const share = (n: number, all: number | undefined): string =>
    isTold(n, all) && all > n ? say('plan.part', { n, total: all }) : count(n, all, less);
  const sheetText = ({ id: key, name }: PlanSheet): string => {
    if (!entries) return name;
    const [n, all] = [onSheet.get(key)?.length ?? 0, told?.sheets?.[key]];
    if (isTold(n, all) && all > n) return say(several ? 'plan.pinsPart' : 'plan.sheetPart', { name, n, total: all });
    return say(several ? 'plan.pinsOf' : 'plan.sheetOf', { name, n: less && !isTold(n, all) ? count(n) : n });
  };
  /** What stands in some entries of the plan. */
  const within = (of: readonly PlanRow[]): { n: number; text: string; rows: PlanRow[]; exact: boolean } => {
    const rooms = roomsOf(of, held, told?.holds);
    const given = [...new Set(rooms.flatMap((r) => r.rows))];
    let n = things(given);
    const here = n;
    let exact = true;
    for (const { rows: inside, all } of rooms) {
      const some = things(inside);
      if (isTold(some, all)) n += all - some;
      else exact = !less;
    }
    return { n, text: say.number(n) + (exact ? '' : '+'), rows: given, exact: exact && here === n };
  };

  // ---- what is shown ----
  /** What fits and stands in something on the plan, by the key of that. */
  const held = $derived(holding(shown));
  /** What has a pin: an entry that fits, or that holds one. */
  const pinned = $derived(rows.filter((r) => r.group === 'here' && (fits(r, filter) || within([r]).n > 0)));
  /** The pins of each sheet that fit. */
  const onSheet = $derived(
    new Map(sheets.map((s) => [s.id, shown.filter((r) => r.group === 'here' && r.spot?.sheet === s.id)])),
  );
  /** Whether a sheet has a pin to show: also of something that only holds what fits. */
  const hasPin = (s: PlanSheet): boolean => pinned.some((r) => r.spot?.sheet === s.id);
  /** The sheet it opened on. It stays when a switch leaves nothing there: the sheets say where something is. */
  let opened = $state<string>();
  const current = $derived(
    sheets.find((s) => s.id === sheet) ?? sheets.find((s) => s.id === opened) ?? sheets.find(hasPin) ?? sheets[0],
  );
  const deep = $derived(current ? depth(current) : unit);
  /** The view has the form of the highest sheet, so it stays as it is when somebody turns to another. */
  const deepest = $derived(Math.max(1, ...sheets.map(depth)));

  // a kind or state that an entry names and nobody described goes by its key
  const known = (list: readonly PlanKind[], key: 'kind' | 'state'): PlanKind[] => [
    ...list,
    ...[
      ...new Set([
        ...items.flatMap((i) => (i.holder ? [] : (i[key] ?? []))),
        ...Object.keys(numbers?.[`${key}s`] ?? {}),
      ]),
    ]
      .filter((k) => !list.some((x) => x.key === k))
      .map((k) => ({ key: k, name: k })),
  ];
  const allKinds = $derived(known(kinds, 'kind'));
  const allStates = $derived<PlanState[]>(known(states, 'state'));
  const kindOf = (i: PlanItem): PlanKind | undefined => allKinds.find((k) => k.key === i.kind);
  const oneOf = (i: PlanItem): string | undefined => {
    const kind = kindOf(i);
    return kind?.one ?? kind?.name;
  };
  const stateOf = (i: PlanItem): PlanState | undefined => allStates.find((s) => s.key === i.state);

  // ---- the filter ----
  function press(row: 'kinds' | 'states', key: string): void {
    const on = filter[row] ?? [];
    given = { ...filter, [row]: on.includes(key) ? on.filter((k) => k !== key) : [...on, key] };
  }
  const keeps = (row: 'kinds' | 'states', key: string): string =>
    count(
      things(rows.filter((r) => r.item[row === 'kinds' ? 'kind' : 'state'] === key && fits(r, filter, row))),
      told?.[row]?.[key],
    );
  const unplaced = $derived(things(rows.filter((r) => r.without && fits(r, filter, 'unplaced'))));
  /** The names of what is on. One that nobody knows, e.g. from an old link, still hides the rest: it goes by its key. */
  const names = (list: readonly PlanKind[], on: readonly string[] = []): string[] => [
    ...list.filter((k) => on.includes(k.key)).map((k) => k.name),
    ...on.filter((key) => !list.some((k) => k.key === key)),
  ];
  const chosen = $derived([
    ...(narrowed ? [narrowed.text] : []),
    ...names(allKinds, filter.kinds),
    ...names(allStates, filter.states),
    ...(filter.unplaced ? [say('plan.without')] : []),
  ]);
  /** What the sheets and the headings of the list count besides: "3 further pins", so that it adds up. */
  const furtherPins = $derived.by(() => {
    const n = shown.length - things(shown);
    const pins = shown.filter((r) => r.group === 'here');
    // the same thing can also be listed without a pin, e.g. with a place that was lost
    return n === 0 ? '' : `, ${say(pins.length - things(pins) === n ? 'plan.further' : 'plan.furtherRows', { n })}`;
  });
  /** "9 of 200 shown: Overdue", or how many there are. */
  const line = $derived.by(() => {
    const all = narrowed?.total ?? total ?? mine;
    if (chosen.length === 0 && !partly) return say('plan.all', { n: all }) + furtherPins;
    const of = say('plan.shown', {
      n: things(shown),
      total: partly && total === undefined ? say('plan.many', { n: all }) : all,
    });
    return of + furtherPins + (chosen.length > 0 ? `: ${chosen.join(', ')}` : '');
  });
  function showAll(): void {
    given = undefined;
    narrowed?.onclear();
    // the button goes, the focus stays at what it changed
    root?.querySelector<HTMLElement>('.t-plan-line strong')?.focus();
  }

  // ---- the sheet and its pins ----
  let large = $state(false);
  const look = new PanZoom(
    () => deep,
    () => current?.width ?? 0,
    () => large,
  );
  let shows = $state<Shows>('loading');
  let again = $state.raw<() => void>();
  /** The spot for something new that somebody is choosing. */
  let spot = $state.raw<{ x: number; y: number }>();
  // another sheet begins whole, whoever turned to it
  let turned: string | undefined;
  function turn(to: string | undefined): void {
    turned = to;
    look.fit();
    spot = undefined;
  }
  $effect.pre(() => {
    const now = current?.id;
    if (opened === undefined && current && hasPin(current)) opened = now;
    if (now !== turned)
      untrack(() => {
        turn(now);
      });
  });
  const atRow = $derived(at === undefined ? undefined : byKey.get(at));
  /** The browser prints the page as it is. */
  let onPaper = $state(false);
  /** An entry that is pointed at in the list. */
  let pointed = $state<string>();
  /** The pins that stand for an entry: its own, or those of what it stands in. */
  const pinsOf = (key: string | undefined): readonly string[] => {
    const r = key === undefined ? undefined : byKey.get(key);
    return r?.group === 'here' ? [r.item.key] : (r?.holders ?? []).map((h) => h.key);
  };
  const marked = $derived(new Set([...pinsOf(at), ...pinsOf(pointed)]));

  interface Pin {
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly rows: readonly PlanRow[];
  }
  const standing = $derived.by(() => {
    const all = new Set(pinned);
    return rows.filter(
      (r) => r.group === 'here' && r.spot?.sheet === current?.id && (all.has(r) || marked.has(r.item.key)),
    );
  });
  const tooMany = $derived(standing.length > mostPins);
  // the steps are coarse: while somebody zooms, the bubbles don't change with every frame
  const step = $derived(look.whole * (onPaper ? 0.6 : 2 ** (Math.floor(Math.log2(look.zoom) * 4) / 4)));
  const coarse = $derived(view?.ownerDocument.defaultView?.matchMedia('(pointer: coarse)').matches === true);
  const apart = $derived(coarse ? 46 : near);
  const pins = $derived.by((): Pin[] => {
    if (step <= 0) return [];
    const spots = standing.map((row) => ({ row, x: row.spot?.x ?? 0, y: row.spot?.y ?? 0 }));
    const order = new Map(standing.map((r, i) => [r.item.key, i]));
    // what is pointed at is never in a bubble
    const alone = spots.filter((s) => marked.has(s.row.item.key));
    const others = spots.slice(0, mostPins).filter((s) => !marked.has(s.row.item.key));
    return (
      [...alone.map((s) => [s]), ...bundle(others, apart / step)]
        .flatMap((b) => (b[0] ? [{ key: b[0].row.item.key, x: b[0].x, y: b[0].y, rows: b.map((s) => s.row) }] : []))
        // always in the order of the entries: an element that is moved in the page loses the focus
        .sort((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0))
    );
  });
  /** What is in view, in steps of 200 pixels: moving the sheet a little draws nothing anew. */
  const part = $derived(
    [-look.left, -look.top, look.width - look.left, look.height - look.top]
      .map((v, i) => Math.floor(v / 200) + (i < 2 ? -1 : 2))
      .join(' '),
  );
  /** The pin that has the one tab stop of all. */
  let active = $state<string>();
  const drawn = $derived.by(() => {
    if (onPaper) return pins;
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = part.split(' ').map((v) => Number(v) * 200);
    return pins.filter((p) => {
      const [x, y] = [p.x * look.scale, p.y * look.scale];
      return p.key === active || marked.has(p.key) || (x >= x0 && x <= x1 && y >= y0 && y <= y1);
    });
  });
  const stop = $derived(drawn.some((p) => p.key === active) ? active : drawn[0]?.key);
  /** The entries of a pin that are shown themselves: the others only hold some. */
  const ownOf = (p: Pin): PlanRow[] => p.rows.filter((r) => fits(r, filter));
  /** What a pin stands for: the entries that fit, and those in them. */
  const allOf = (p: Pin): PlanRow[] => [...ownOf(p), ...within(p.rows).rows];
  const toneOf = (p: Pin): ReturnType<typeof worst> => worst(allOf(p).map((r) => stateOf(r.item)?.tone));
  /** "2 Overdue, 1 In order" of some entries; `exact`: they are all. */
  const sums = (of: readonly PlanRow[], exact: boolean): string =>
    allStates
      .flatMap((s) => {
        const n = things(of.filter((r) => r.item.state === s.key));
        return n > 0 ? [say('plan.holdsWith', { n: exact ? n : `${say.number(n)}+`, state: s.name })] : [];
      })
      .join(', ');
  const holds = (r: PlanRow): string | undefined => {
    const inside = within([r]);
    if (inside.n === 0) return undefined;
    return [say('plan.holds', { n: inside.text }), sums(inside.rows, inside.exact)].filter(Boolean).join(', ');
  };
  const markOf = (r: PlanRow): string | undefined => r.mark && say(`plan.${r.mark}`);
  const placeOf = (r: PlanRow): string | undefined =>
    r.holders?.[0]
      ? say('plan.in', { name: r.holders[0].name })
      : r.group === 'above'
        ? r.item.above
          ? say('plan.on', { name: r.item.above.name })
          : say('plan.above')
        : undefined;
  /** What an entry is besides its name, for the list, a pin's name and the print. The heading says "On another plan" already. */
  const about = (r: PlanRow): string[] =>
    [
      r.pin && say('plan.pinOf', r.pin),
      oneOf(r.item),
      stateOf(r.item)?.name,
      r.group === 'above' && !r.item.above ? undefined : placeOf(r),
      r.group === 'inside' || r.group === 'above' ? markOf(r) : undefined,
      r.item.holder ? say('plan.holder') : undefined,
      holds(r),
      r.item.note,
    ].filter((s) => s !== undefined && s !== '') as string[];
  const nameOf = (p: Pin): string => {
    const first = p.rows[0];
    if (p.rows.length === 1 && first) return [first.item.name, ...about(first)].join(', ');
    const [all, inside] = [ownOf(p), within(p.rows)];
    const own = things(all);
    return [
      // what only holds others has a pin in the bubble, but is none of the entries; and one entry can have several
      say(own === p.rows.length ? 'plan.bundle' : 'plan.pins', { n: own < all.length ? all.length : p.rows.length }),
      own > 0 && own < p.rows.length ? say('plan.all', { n: own }) : '',
      inside.n > 0 ? say(own > 0 ? 'plan.bundleHolds' : 'plan.holds', { n: inside.text }) : '',
      sums(allOf(p), inside.exact),
    ]
      .filter(Boolean)
      .join(', ');
  };

  /** Puts the focus on the pin that has an entry now: its own, or the bubble that took it in. */
  async function focusPin(key: string | undefined): Promise<void> {
    await tick();
    const p = pins.find((x) => x.rows.some((r) => r.item.key === key));
    if (!p) return;
    active = p.key;
    await tick();
    for (const e of view?.querySelectorAll<HTMLElement>('[data-pin]') ?? [])
      if (e.dataset['pin'] === p.key) e.focus({ preventScroll: true });
  }
  // a pin can go into a bubble or leave one, whatever changed the view: the focus goes along
  function keepFocus(now: readonly Pin[]): void {
    const page = view?.ownerDocument;
    const had = page?.activeElement?.closest<HTMLElement>('[data-pin]');
    if (!had || !view?.contains(had) || now.length === 0) return;
    void tick().then(() => {
      if (page?.activeElement === page?.body) void focusPin(had.dataset['pin']);
    });
  }
  $effect.pre(() => {
    const now = drawn;
    untrack(() => {
      keepFocus(now);
    });
  });
  /** Goes to an entry: its sheet, zoomed in, its pin in the middle. */
  function show(key: string): void {
    const r = byKey.get(key);
    // what it stands in may have a pin on the sheet that is shown
    const where = r?.holders?.find((h) => h.place?.sheet === current?.id)?.place ?? r?.spot;
    if (!where) return;
    if (where.sheet !== current?.id) {
      sheet = where.sheet;
      turn(sheet);
    }
    look.show(where.x, where.y, 3);
  }
  function choose(key: string): void {
    listed = undefined;
    spot = undefined;
    seen = key;
    at = key;
  }
  function away(): void {
    const key = pinsOf(at)[0] ?? stuck?.key;
    const inCard = root?.querySelector('.t-plan-card')?.contains(root.ownerDocument.activeElement) === true;
    at = seen = listed = undefined;
    if (inCard) void focusPin(key);
  }
  // an entry that the application asks for: once it is there, and not again when the entries are read again
  let seen: string | undefined;
  $effect(() => {
    const key = at;
    const there = key !== undefined && byKey.has(key);
    untrack(() => {
      if (key === seen) return;
      seen = there ? key : undefined;
      if (there) show(key);
    });
  });

  // an entry that is shown and then isn't among these any more, e.g. a place that was taken off: another one of its thing is,
  // in the card only. Somebody is looking at the sheet, so that stays as it is, and the one on it goes before the others
  let calm = false;
  let shownThing: string | undefined;
  $effect(() => {
    const [key, r, now] = [at, atRow, rows];
    untrack(() => {
      if (r) shownThing = thingOf(r.item);
      else if (key !== undefined && key === seen) {
        const rest = now.filter((x) => thingOf(x.item) === shownThing);
        const other = rest.find((x) => x.group === 'here' && x.spot?.sheet === current?.id) ?? rest[0];
        if (!other) return;
        calm = true;
        at = seen = other.item.key;
      }
    });
  });

  /** A bubble whose entries never part: its card lists them. */
  let listed = $state<string>();
  const stuck = $derived(listed === undefined ? undefined : pins.find((p) => p.key === listed && p.rows.length > 1));
  function press1(e: MouseEvent, p: Pin): void {
    active = p.key;
    const first = p.rows[0];
    if (!first) return;
    if (p.rows.length === 1) {
      // Enter follows the link, and so does a click that asks for a new tab
      if (first.item.href !== undefined && (e.detail === 0 || e.ctrlKey || e.metaKey || e.shiftKey)) return;
      e.preventDefault();
      if (e.detail === 0 && onopen) onopen(first.item);
      else if (at === p.key) away();
      else choose(p.key);
      return;
    }
    const xs = p.rows.map((r) => r.spot?.x ?? 0);
    const ys = p.rows.map((r) => r.spot?.y ?? 0);
    const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    if (Math.hypot(w, h) * look.whole * look.most < apart * 1.2) {
      at = seen = undefined;
      listed = p.key;
      return;
    }
    const zoom = 0.6 * Math.min(w > 0 ? look.width / w : Infinity, h > 0 ? look.height / h : Infinity);
    look.show(Math.min(...xs) + w / 2, Math.min(...ys) + h / 2, Math.max(look.zoom * 1.5, zoom / look.whole));
  }

  // ---- keys ----
  function keys(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = ways[e.key];
    const on = (e.target as HTMLElement).closest<HTMLElement>('[data-pin]')?.dataset['pin'];
    const from = pins.find((p) => p.key === on);
    if (spot && (e.target as HTMLElement).closest('.t-plan-spot')) {
      if (way) moveSpot(way, e.shiftKey ? 1 : 10);
      else if (e.key === 'Enter') take();
      else if (!zoomKey(e.key)) return;
    } else if (from && !e.shiftKey && (way || e.key === 'PageDown' || e.key === 'PageUp')) {
      // the arrows can pass one by, the page keys go through all in the order of the list
      const next = way ? nearest(pins, from, way) : pins[pins.indexOf(from) + (e.key === 'PageDown' ? 1 : -1)];
      if (next) {
        if (!inView(next)) look.show(next.x, next.y);
        void focusPin(next.key);
      }
    } else if (way && (from || e.target === view)) look.pan(-60 * way[0], -60 * way[1]);
    else if (e.key === ' ' && from) {
      const first = from.rows[0];
      if (from.rows.length > 1) (e.target as HTMLElement).click();
      else if (first && at === first.item.key) away();
      else if (first) choose(first.item.key);
    } else if (!(from || e.target === view) || !zoomKey(e.key)) return;
    e.preventDefault();
  }
  function zoomKey(key: string): boolean {
    if (key === '+' || key === '=') look.by(1.5);
    else if (key === '-') look.by(1 / 1.5);
    else if (key === '0') look.fit();
    else return false;
    return true;
  }
  const inView = (p: { x: number; y: number }, edge = 24): boolean => {
    const [x, y] = [look.left + p.x * look.scale, look.top + p.y * look.scale];
    return x > edge && y > edge && x < look.width - edge && y < look.height - edge;
  };
  function escape(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (spot) leaveSpot();
    else if (at !== undefined || stuck) away();
    else if (large) enlarge(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---- a spot for something new ----
  let spotButton = $state<HTMLDivElement>();
  const whole = (x: number, y: number): { x: number; y: number } => ({
    x: Math.round(Math.min(unit, Math.max(0, x))),
    y: Math.round(Math.min(deep, Math.max(0, y))),
  });
  function setSpot(x: number, y: number): void {
    at = seen = listed = undefined;
    spot = whole(x, y);
    void tick().then(() => view?.querySelector<HTMLElement>('.t-plan-spot')?.focus({ preventScroll: true }));
  }
  function moveSpot([dx, dy]: readonly [number, number], by: number): void {
    if (!spot || look.scale === 0) return;
    // a step is never less than one of the unit
    const length = Math.max(1, by / look.scale);
    spot = whole(spot.x + dx * length, spot.y + dy * length);
    if (!inView(spot)) look.show(spot.x, spot.y);
  }
  function take(): void {
    if (!spot || !current) return;
    const place = { sheet: current.id, ...spot };
    // the button has the focus first: a dialog of the application gives it back there
    leaveSpot();
    onspot?.(place);
  }
  function leaveSpot(): void {
    spot = undefined;
    spotButton?.querySelector('button')?.focus();
  }
  function tap(e: MouseEvent): void {
    if ((e.target as Element).closest('[data-pin], .t-plan-spot')) return;
    if (!onspot) {
      away();
      return;
    }
    const box = view?.getBoundingClientRect();
    if (!box) return;
    const [x, y] = look.at(e.clientX - box.left, e.clientY - box.top);
    if (x >= 0 && y >= 0 && x <= unit && y <= deep) setSpot(x, y);
    else spot = undefined;
  }
  /** What is read aloud: once, when the spot has rested for a moment. */
  let said = $state('');
  $effect(() => {
    const s = spot;
    if (!s) {
      said = '';
      return;
    }
    const timer = setTimeout(() => {
      said = untrack(() => spotText(say, standing, s, deep));
    }, 500);
    return () => {
      clearTimeout(timer);
    };
  });

  // ---- the card ----
  /** What the card is about. */
  const carded = $derived(spot ? 'spot' : (atRow?.item.key ?? stuck?.key));
  let side = 'left';
  /** Where the card is: in a corner of a wide view, away from the spot it is about; below a narrow one, so it covers nothing. */
  const beside = $derived.by(() => {
    if (look.width === 0) return undefined;
    if (look.width < 700) return 'below';
    const p = spot ?? stuck ?? pins.find((x) => pinsOf(at).includes(x.key));
    const off = p ? look.left + p.x * look.scale - look.width / 2 : 0;
    // it changes sides only when the spot comes under it
    if (side === 'left' ? off < -20 : off > 20) side = side === 'left' ? 'right' : 'left';
    return side;
  });
  // below a narrow view the card can be out of the window, and so can the plan that a link leads to
  $effect(() => {
    if (carded === undefined || beside !== 'below') return;
    if (calm) {
      calm = false;
      return;
    }
    void tick().then(() => {
      view?.scrollIntoView({ block: 'nearest' });
      root?.querySelector('.t-plan-card')?.scrollIntoView({ block: 'nearest' });
    });
  });
  // the button of the sheet in view
  let row = $state<HTMLDivElement>();
  $effect(() => {
    if (current && look.width > 0) reveal(row, row?.querySelector('[aria-pressed=true]'));
  });

  // ---- the list ----
  const groups = $derived([
    ...sheets.map((s) => ({
      key: `sheet ${s.id}`,
      title: s.name,
      rows: onSheet.get(s.id) ?? [],
      sheet: s.id,
      all: told?.sheets?.[s.id],
    })),
    ...(['inside', 'above', 'unplaced', 'gone'] as const).map((g) => ({
      key: g,
      title: say(`plan.${g}`),
      rows: shown.filter((r) => r.group === g),
      sheet: undefined,
      all: told?.groups?.[g],
    })),
  ]);
  let wide = $state(true);
  let listOpen = $state(false);
  function measure(node: HTMLElement): () => void {
    const set = (): void => {
      wide = node.clientWidth >= 720;
    };
    set();
    const win = node.ownerDocument.defaultView ?? window;
    const observer = new win.ResizeObserver(set);
    observer.observe(node);
    // the browser's own print: the whole sheet with all its pins, whatever part of it is in view
    const paper = (e: Event): void => {
      flushSync(() => (onPaper = e.type === 'beforeprint'));
    };
    win.addEventListener('beforeprint', paper);
    win.addEventListener('afterprint', paper);
    return () => {
      observer.disconnect();
      win.removeEventListener('beforeprint', paper);
      win.removeEventListener('afterprint', paper);
    };
  }
  function point(r: PlanRow | undefined, focused = false): void {
    pointed = r?.item.key;
    // who goes through the list by keys sees each pin in the middle; under a pointer the sheet stays where it is
    if (focused && r?.spot?.sheet === current?.id && r?.spot && look.zoom > 1) look.show(r.spot.x, r.spot.y);
  }
  function pick(r: PlanRow): void {
    choose(r.item.key);
    show(r.item.key);
    // on a phone the plan is below the list
    if (!wide) view?.scrollIntoView({ block: 'nearest' });
  }

  // ---- the whole window, and paper ----
  // `popover` puts it above everything without moving it in the page
  function enlarge(on: boolean): void {
    if (!root || on === large) return;
    flushSync(() => (large = on));
    if (on) root.showPopover();
  }
  function left(e: FocusEvent): void {
    const to = e.relatedTarget as Node | null;
    if (large && to && !root?.contains(to)) enlarge(false);
  }
  let printing = $state(false);

  // ---- placing ----
  /** The entry that is being placed: what does it is loaded then, and stands here instead of the view. */
  let placing = $state<string>();
  let Placing = $state.raw<typeof PlanPlacing>();
  /** The entry for a further place that somebody began, whose button it was, and where they were looking. */
  let another = $state.raw<{ readonly item: PlanItem; readonly of: string; readonly start: PlanPlace }>();
  const toPlace = $derived(
    another && another.item.key === placing && !byKey.has(placing)
      ? items.flatMap((i) => (i.key === another?.of ? [i, another.item] : [i]))
      : items,
  );
  /** The button that was pressed, while what places it is loaded. */
  let waits = $state<string>();
  /** What didn't work, in words. */
  let failed = $state<string>();
  const canPlace = (i: PlanItem): boolean => onplace !== undefined && sheets.length > 0 && mayPlace(i);
  /** The entry for a further place of a thing. Under the key of one that has a place, that one would be moved. */
  const furtherOf = ({ item }: PlanRow): PlanItem | undefined => {
    const one = further?.(item);
    const there = one && byKey.get(one.key);
    if (there && !there.mark)
      throw new Error(`PlanView: further gave a key that has a place ${JSON.stringify(one.key)}`);
    return one;
  };
  /** Whether the thing of an entry can have another place. One that has none gets its first. */
  const canAdd = (r: PlanRow): boolean =>
    onplace !== undefined && sheets.length > 0 && !r.mark && furtherOf(r) !== undefined;
  const addOf = (key: string): string => `add ${key}`;
  async function place(r: PlanRow, add = false): Promise<void> {
    const { item } = r;
    const { key } = item;
    const button = add ? addOf(key) : key;
    failed = undefined;
    waits = button;
    try {
      Placing ??= (await import('./PlanPlacing.svelte')).default;
      // the last one that was pressed
      if (waits === button) {
        const one = add ? furtherOf(r) : item;
        const [x, y] = look.at(look.width / 2, look.height / 2);
        another =
          add && one && current ? { item: one, of: key, start: { sheet: current.id, ...whole(x, y) } } : undefined;
        placing = one?.key;
      }
    } catch {
      failed = say('plan.failed');
    }
    if (waits === button) waits = undefined;
  }
  async function placed(unsaved?: Promise<string | undefined>): Promise<void> {
    // who didn't wait is told here if it wasn't saved
    void unsaved?.then((why) => (failed = why));
    const key = placing;
    const from = another?.item.key === key ? another : undefined;
    placing = another = undefined;
    // a further place that wasn't taken, or was taken off again: back to the one it was for
    const back = [key, from?.of].find((k) => k !== undefined && byKey.has(k));
    if (back !== undefined) {
      choose(back);
      show(back);
    }
    await tick();
    const card = root?.querySelector('.t-plan-card');
    const button = card?.querySelector<HTMLElement>(back === key ? '.t-plan-place' : '.t-plan-add');
    (button ?? root?.querySelector<HTMLElement>('.t-plan-line strong'))?.focus();
  }
</script>

<!-- letters are drawn by the style: they are no part of the pin's name, which has to hold every text one sees -->
{#snippet drawing(i: PlanItem)}
  {#if symbol && i.kind !== undefined}<span class="t-plan-symbol" aria-hidden="true">{@render symbol(i.kind)}</span>
  {:else}<span class="t-plan-symbol" data-drawn={letters(kindOf(i), i.name)}></span>{/if}
{/snippet}

{#snippet way(i: PlanItem, name?: string)}
  {#if i.href !== undefined}<a class="t-plan-link" href={i.href} aria-label={name}>{say('plan.open')}</a>
  {:else if onopen}<button
      type="button"
      class="t-plan-link"
      aria-label={name}
      onclick={() => {
        onopen(i);
      }}
    >
      {say('plan.open')}
    </button>{/if}
{/snippet}

{#snippet mover(r: PlanRow, name?: string)}
  <button
    type="button"
    class="t-plan-link t-plan-place"
    aria-label={name}
    aria-busy={waits === r.item.key || undefined}
    onclick={() => place(r)}
  >
    {say(r.group === 'here' ? 'plan.move' : 'plan.place')}
  </button>
{/snippet}

{#snippet adder(r: PlanRow, name?: string)}
  <button
    type="button"
    class="t-plan-link t-plan-add"
    aria-label={name}
    aria-busy={waits === addOf(r.item.key) || undefined}
    onclick={() => place(r, true)}
  >
    {say('plan.anotherPlace')}
  </button>
{/snippet}

<!-- Escape is for the whole of it; the keys that do something else are where they work -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  bind:this={root}
  {@attach measure}
  class={['t-plan', { 't-plan-wide': wide, 't-plan-only': !entries, 't-plan-placing': placing !== undefined }]}
  popover={large ? 'manual' : undefined}
  aria-label={label}
  onkeydown={escape}
  onfocusout={left}
>
  {#if Placing && placing !== undefined && onplace}
    <Placing
      {sheets}
      items={toPlace}
      {kinds}
      sheet={current?.id}
      start={another?.start}
      zoom={look.zoom}
      bind:item={placing}
      {onplace}
      {mayPlace}
      takeOff={mayTakeOff}
      more={partly}
      onclose={placed}
    />
  {/if}
  {#if entries}
    <div class="t-plan-top">
      <p class="t-plan-line">
        <strong role="status" tabindex="-1">{line}</strong>
        {#if chosen.length > 0}
          <button type="button" class="t-plan-link" onclick={showAll}>{say('plan.showAll')}</button>
        {/if}
        {#if note}<span>{note}</span>{/if}
      </p>
      {#each [{ row: 'kinds', list: allKinds }, { row: 'states', list: allStates }] as const as { row, list } (row)}
        {#if list.length > 0}
          <div class="t-plan-legend" role="group" aria-label={say(`plan.${row}`)}>
            {#each list as one (one.key)}
              <button
                type="button"
                aria-pressed={filter[row]?.includes(one.key) === true}
                onclick={() => {
                  press(row, one.key);
                }}
              >
                {#if row === 'kinds'}
                  <span class="t-plan-symbol" aria-hidden="true">
                    {#if symbol}{@render symbol(one.key)}{:else}{letters(one, one.name)}{/if}
                  </span>
                {:else}<PlanSign tone={(one as PlanState).tone} />{/if}
                {one.name}
                <span class="t-plan-count">{keeps(row, one.key)}</span>
              </button>
            {/each}
            {#if row === 'states'}{@render without()}{/if}
          </div>
        {/if}
      {/each}
      {#if allStates.length === 0}{@render without()}{/if}
      {#if at !== undefined && !atRow && items.length > 0}<p class="t-plan-warn">{say('plan.unknown')}</p>{/if}
      {#if failed !== undefined}<p class="t-plan-warn" role="alert">{failed}</p>{/if}
      {#if tooMany || (partly && total === undefined)}
        <p class="t-plan-warn">
          {say(tooMany && several ? 'plan.tooManyPins' : 'plan.tooMany', { n: tooMany ? mostPins : mine })}
        </p>
      {:else if less}<p class="t-plan-warn">{say('plan.notAll', { n: mine, total })}</p>{/if}
    </div>

    <div class="t-plan-beside">
      {#if !wide}
        <Button variant="secondary" aria-expanded={listOpen} onclick={() => (listOpen = !listOpen)}>
          {say('plan.list')}
        </Button>
      {/if}
      {#if wide || listOpen}
        <button
          type="button"
          class="t-plan-skip"
          onclick={() => root?.querySelector<HTMLElement>('.t-plan-side button')?.focus()}
        >
          {say('plan.skipList')}
        </button>
        <PlanList
          {groups}
          sheet={current?.id}
          {at}
          {say}
          {share}
          {about}
          tone={(i: PlanItem) => stateOf(i)?.tone}
          onpick={pick}
          onpoint={point}
        >
          {#snippet opens(i: PlanItem)}
            {const r = $derived(byKey.get(i.key))}
            {@render way(i, say('plan.openNamed', { name: i.name }))}
            {#if r?.mark && canPlace(i)}{@render mover(r, say('plan.placeNamed', { name: i.name }))}{/if}
            {#if r && canAdd(r)}{@render adder(r, say('plan.anotherPlaceNamed', { name: i.name }))}{/if}
          {/snippet}
        </PlanList>
      {/if}
    </div>
  {:else if note}<p class="t-plan-top t-plan-hint">{note}</p>{/if}

  <div class="t-plan-side">
    {#if sheets.length > 1}
      <div bind:this={row} class="t-plan-sheets" role="group" aria-label={say('plan.sheets')}>
        {#each sheets as s (s.id)}
          <button
            type="button"
            aria-pressed={s.id === current?.id}
            aria-label={sheetText(s)}
            onclick={() => {
              away();
              sheet = s.id;
            }}
          >
            {#if s.small !== undefined}<img
                src={addressOf(s.small)}
                {@attach pictures.draw(s, 'small', true)}
                alt=""
                loading="lazy"
                decoding="async"
              />{/if}
            <span>{s.name}</span>
            {#if entries}<span class="t-plan-count">
                {share(onSheet.get(s.id)?.length ?? 0, told?.sheets?.[s.id])}
              </span>{/if}
          </button>
        {/each}
      </div>
    {/if}
    {#if current}
      <div class="t-plan-tools">
        <button type="button" class="t-plan-skip" onclick={() => end?.focus()}>{say('plan.skip')}</button>
        <Button
          variant="secondary"
          onclick={() => {
            enlarge(!large);
          }}
        >
          {say(large ? 'plan.small' : 'plan.large')}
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
          onclick={() => {
            look.fit();
          }}
        >
          {say('plan.fit')}
        </Button>
        {#if onspot}
          <div bind:this={spotButton}>
            <Button
              variant="secondary"
              onclick={() => {
                const [x, y] = look.at(look.width / 2, look.height / 2);
                setSpot(x, y);
              }}
            >
              {spotLabel ?? say('plan.newHere')}
            </Button>
          </div>
        {/if}
        <Button variant="secondary" loading={printing} onclick={() => (printing = true)}>{say('plan.print')}</Button>
      </div>
      <div class="t-plan-stage">
        <!-- what one does here by pointer, the pins, the buttons above and the keys do too -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
        <div
          bind:this={view}
          {@attach look.attach}
          class={['t-plan-view', { 't-plan-moves': look.zoom > 1 || large }]}
          style:aspect-ratio="{unit} / {deepest}"
          role="group"
          aria-label={sheetText(current)}
          tabindex={drawn.length === 0 ? 0 : undefined}
          onclick={tap}
          onkeydown={keys}
        >
          <div
            class="t-plan-sheet"
            style:width="{unit * look.scale}px"
            style:height="{deep * look.scale}px"
            style:aspect-ratio="{unit} / {deep}"
            style:transform="translate({look.left}px, {look.top}px)"
          >
            {#key current.id}<PlanPicture sheet={current} {look} bind:shows bind:again />{/key}
            {#each drawn as p (p.key)}
              {const only = $derived(p.rows.length === 1 ? p.rows[0] : undefined)}
              {const link = $derived(only?.item.href)}
              {const inside = $derived(within(p.rows))}
              {const own = $derived(ownOf(p).length)}
              <svelte:element
                this={link === undefined ? 'button' : 'a'}
                href={link}
                type={link === undefined ? 'button' : undefined}
                role={link === undefined ? 'button' : 'link'}
                class={[
                  't-plan-pin',
                  {
                    't-plan-bubble': !only,
                    't-plan-marked': marked.has(p.key),
                    't-plan-holder': own === 0,
                  },
                ]}
                data-pin={p.key}
                data-tone={toneOf(p)}
                style:left="{p.x / 100}%"
                style:top="{(100 * p.y) / deep}%"
                tabindex={p.key === stop ? 0 : -1}
                draggable="false"
                aria-label={nameOf(p)}
                aria-expanded={pinsOf(at).includes(p.key) || p.key === stuck?.key}
                onfocus={() => (active = p.key)}
                onclick={(e: MouseEvent) => {
                  press1(e, p);
                }}
              >
                {#if only}
                  {@render drawing(only.item)}
                  {#if inside.n > 0}<span class="t-plan-count" data-drawn={inside.text}></span>{/if}
                  <span class="t-plan-name">{only.item.name}</span>
                {:else}<span class="t-plan-count">{own > 0 ? say.number(own) : inside.text}</span>{/if}
                <PlanSign tone={toneOf(p)} />
              </svelte:element>
            {/each}
            {#if spot}
              <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
              <div
                class="t-plan-spot"
                role="application"
                tabindex="0"
                aria-label={say('plan.spot')}
                aria-describedby="{id}-keys"
                style:left="{spot.x / 100}%"
                style:top="{(100 * spot.y) / deep}%"
              ></div>
            {/if}
          </div>
          {#if shows === 'loading'}<p class="t-plan-over t-plan-late">{say('plan.loading')}</p>
          {:else if entries && shows === 'picture' && standing.length === 0}<p class="t-plan-over">
              {(told?.sheets?.[current.id] ?? 0) > 0 ? sheetText(current) : say('plan.nothingHere')}
            </p>{/if}

          <span class="t-plan-hidden" role="status">{said}</span>
        </div>
        {#if spot}
          <div class={['t-plan-card', `t-plan-${beside ?? 'left'}`]}>
            <strong>{spotText(say, standing, spot, deep)}</strong>
            <span id="{id}-keys" class="t-plan-hint t-plan-keys">{say('plan.spotKeys')}</span>
            <div class="t-plan-actions">
              <Button onclick={take}>{spotLabel ?? say('plan.newHere')}</Button>
              <Button variant="secondary" onclick={leaveSpot}>{say('plan.cancel')}</Button>
            </div>
          </div>
        {:else if atRow ?? stuck}
          <div
            class={['t-plan-card', `t-plan-${beside ?? 'left'}`]}
            role="group"
            aria-label={atRow?.item.name ?? (stuck && nameOf(stuck))}
          >
            <button type="button" class="t-plan-close" aria-label={say('plan.close')} onclick={away}>×</button>
            {#if atRow}
              {const state = $derived(stateOf(atRow.item))}
              {const place = $derived(placeOf(atRow))}
              {const on = $derived(sheets.length > 1 && sheets.find((s) => s.id === atRow.spot?.sheet)?.name)}
              {const what = $derived(
                [oneOf(atRow.item), on, atRow.pin && say('plan.pinOf', atRow.pin)].filter(Boolean).join(' · '),
              )}
              <strong>{atRow.item.name}</strong>
              {#if what}<span>{what}</span>{/if}
              {#if state}<span class="t-plan-state"><PlanSign tone={state.tone} />{state.name}</span>{/if}
              {#if place}
                {#if atRow.group === 'above' && atRow.item.above?.href !== undefined}
                  <a class="t-plan-link" href={atRow.item.above.href}>{place}</a>
                {:else}<span>{place}</span>{/if}
              {/if}
              {#if atRow.mark}<span>{markOf(atRow)}</span>{/if}
              {#if holds(atRow)}<span>{holds(atRow)}</span>{/if}
              {#if atRow.item.note}<span>{atRow.item.note}</span>{/if}
              {@render card?.(atRow.item)}
              {#if !fits(atRow, filter)}
                <span class="t-plan-hint">{say(atRow.item.holder ? 'plan.holder' : 'plan.hidden')}</span>
              {/if}
              <div class="t-plan-actions">
                {@render way(atRow.item)}
                {#if canPlace(atRow.item)}{@render mover(atRow)}{/if}
                {#if canAdd(atRow)}{@render adder(atRow)}{/if}
                {#if atRow.item.plan !== undefined}<a class="t-plan-link" href={atRow.item.plan}>
                    {say('plan.openPlan')}
                  </a>{/if}
              </div>
            {:else if stuck}
              <strong>{nameOf(stuck)}</strong>
              <ul>
                {#each stuck.rows as r (r.item.key)}
                  <li>
                    <button
                      type="button"
                      class="t-plan-link"
                      onclick={() => {
                        choose(r.item.key);
                      }}
                    >
                      {r.item.name}
                    </button>
                    {about(r).join(' · ')}
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      </div>
      <PlanMissing
        aloud
        {shows}
        {say}
        onagain={() => again?.()}
        back={() => view?.querySelector<HTMLElement>('[tabindex="0"]') ?? view}
      />
    {:else}
      <p>{say('plan.noSheet')}</p>
    {/if}
    <span bind:this={end} tabindex="-1"></span>
  </div>
</section>

{#snippet without()}
  {#if unplaced > 0 || (told?.without ?? 0) > 0 || filter.unplaced}
    <button
      type="button"
      class="t-plan-without"
      aria-pressed={filter.unplaced === true}
      onclick={() => (given = { ...filter, unplaced: !filter.unplaced })}
    >
      {say('plan.without')}
      <span class="t-plan-count">{count(unplaced, told?.without)}</span>
    </button>
  {/if}
{/snippet}

{#if printing && root}
  <Paper
    title={label}
    line={[say('plan.printed', { date: say.day(new Date()) }), entries && line, note].filter(Boolean).join(' · ')}
    near={root}
    ready={() => pictures.idle()}
    ondone={() => (printing = false)}
  >
    <PlanPaper
      {sheets}
      every={!entries}
      rows={pinned}
      {say}
      fits={(r: PlanRow) => fits(r, filter)}
      describe={(r: PlanRow) =>
        about(r)
          .map((s) => `, ${s}`)
          .join('')}
      rest={groups.filter((g) => g.sheet === undefined)}
    />
  </Paper>
{/if}

<style>
  .t-plan {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--t-space-3);
    inline-size: 100%;
    color: var(--t-color-fg);
    overflow-wrap: anywhere;
  }
  .t-plan-wide {
    grid-template-columns: minmax(13rem, 1fr) minmax(0, 2.5fr);
  }
  .t-plan-only {
    grid-template-columns: minmax(0, 1fr);
  }
  .t-plan-only[popover] > .t-plan-side {
    grid-row: 2;
  }
  .t-plan-wide > .t-plan-top,
  .t-plan-placing > :global(.t-placing) {
    grid-column: 1 / -1;
  }
  /* it stays in the page: what somebody chose and folded is there again afterwards */
  .t-plan-placing > :is(.t-plan-top, .t-plan-beside, .t-plan-side) {
    display: none;
  }
  .t-plan[popover] {
    grid-template-rows: auto minmax(0, 1fr);
    inset: 0;
    block-size: 100%;
    max-inline-size: none;
    max-block-size: none;
    margin: 0;
    padding: var(--t-space-3);
    border: 0;
    overflow: auto;
    background: var(--t-color-bg);
  }
  .t-plan-top,
  .t-plan-side {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
    min-inline-size: 0;
    min-block-size: 0;
  }
  p {
    margin: 0;
  }
  .t-plan-line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--t-space-1) var(--t-space-3);
  }
  .t-plan-line span,
  .t-plan-hint {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
  .t-plan-warn {
    padding-inline-start: var(--t-space-2);
    border-inline-start: 3px solid var(--t-color-warning);
  }
  .t-plan-legend,
  .t-plan-tools,
  .t-plan-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--t-space-2);
  }
  .t-plan-legend button,
  .t-plan-without,
  .t-plan-sheets button {
    display: inline-flex;
    align-items: center;
    gap: var(--t-space-2);
    min-block-size: 2rem;
    padding: 0 var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: 1rem;
    background: var(--t-color-bg);
    color: inherit;
    font: inherit;
    font-size: var(--t-text-sm);
    cursor: pointer;
  }
  .t-plan-without {
    align-self: flex-start;
  }
  button[aria-pressed='true'] {
    border-color: var(--t-color-accent);
    background: color-mix(in srgb, var(--t-color-accent) 12%, var(--t-color-bg));
    box-shadow: inset 0 0 0 1px var(--t-color-accent);
  }
  .t-plan-count {
    font-size: var(--t-text-sm);
    font-variant-numeric: tabular-nums;
    font-weight: var(--t-weight-medium);
    white-space: nowrap;
  }
  [data-drawn]::before {
    content: attr(data-drawn);
  }
  .t-plan-symbol {
    display: inline-grid;
    place-items: center;
    min-inline-size: 1.25rem;
    font-size: var(--t-text-xs);
    font-weight: var(--t-weight-bold);
    line-height: 1;
  }
  .t-plan-legend .t-plan-symbol {
    block-size: 1.25rem;
    border: 1px solid var(--t-color-border-strong);
    border-radius: 0.625rem;
    background: var(--t-color-bg);
  }
  .t-plan-link {
    display: inline-flex;
    align-items: center;
    min-block-size: 1.5rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--t-color-accent);
    font: inherit;
    font-size: var(--t-text-sm);
    text-decoration: underline;
    cursor: pointer;
  }
  .t-plan-link[aria-busy]::after {
    content: ' …';
  }

  /* the list scrolls by itself: as high as the plan beside it, or above the plan with the plan still near */
  .t-plan-beside {
    --t-plan-list: 50vh;
    min-block-size: 0;
    min-inline-size: 0;
  }
  .t-plan-wide > .t-plan-beside {
    --t-plan-list: calc(var(--t-plan-height, clamp(18rem, 65vh, 48rem)) + 3rem);
  }
  .t-plan-wide[popover] > .t-plan-beside {
    --t-plan-list: 100%;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .t-plan-sheets {
    display: flex;
    flex: none;
    gap: var(--t-space-2);
    padding: 2px;
    overflow-x: auto;
  }
  .t-plan-sheets button {
    flex: none;
    max-inline-size: 14rem;
    min-block-size: 2.75rem;
    border-radius: var(--t-radius-2);
  }
  .t-plan-sheets img {
    inline-size: 2.75rem;
    block-size: 2rem;
    margin-inline-start: calc(-1 * var(--t-space-2));
    object-fit: contain;
    background: #fff;
  }
  .t-plan-stage {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--t-space-2);
    min-inline-size: 0;
  }
  .t-plan-view {
    position: relative;
    flex: none;
    inline-size: 100%;
    block-size: var(--t-plan-height, auto);
    min-block-size: min(18rem, 65vh);
    max-block-size: var(--t-plan-height, clamp(12rem, 65vh, 48rem));
    overflow: hidden;
    border: 1px solid var(--t-color-border);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg-subtle);
    touch-action: pan-x pan-y;
    user-select: none;
    isolation: isolate;
  }
  .t-plan[popover] :is(.t-plan-stage, .t-plan-view) {
    flex: 1;
    block-size: auto;
    min-block-size: 10rem;
    max-block-size: none;
  }
  .t-plan[popover] .t-plan-below {
    max-block-size: 45%;
  }
  .t-plan-moves {
    cursor: grab;
    touch-action: none;
  }
  /* a spot of a picture is the same in every language: left and top, not start */
  .t-plan-sheet {
    position: absolute;
    left: 0;
    top: 0;
    background: #fff;
  }
  .t-plan-pin {
    --tone: var(--t-color-border-strong);
    position: absolute;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    min-inline-size: 1.75rem;
    block-size: 1.75rem;
    padding: 0 0.25rem;
    border: 2px solid var(--tone);
    border-radius: 0.875rem;
    background: var(--t-color-bg);
    box-shadow: 0 0 0 1px var(--t-color-bg);
    color: var(--t-color-fg);
    font: inherit;
    line-height: 1;
    text-decoration: none;
    translate: -50% -50%;
    cursor: pointer;
  }
  .t-plan-pin[data-tone='danger'] {
    --tone: var(--t-color-danger);
  }
  .t-plan-pin[data-tone='warning'] {
    --tone: var(--t-color-warning);
  }
  .t-plan-pin[data-tone='success'] {
    --tone: var(--t-color-success);
  }
  .t-plan-pin[data-tone='accent'] {
    --tone: var(--t-color-accent);
  }
  .t-plan-pin > :global(.t-plan-sign) {
    position: absolute;
    top: -0.5rem;
    right: -0.5rem;
  }
  .t-plan-bubble {
    min-inline-size: 2rem;
    block-size: 2rem;
    border-width: 3px;
    border-radius: 1rem;
  }
  /* it doesn't fit the filter itself, but what stands in it does */
  .t-plan-holder {
    border-style: dashed;
  }
  .t-plan-pin:hover,
  .t-plan-pin:focus-visible,
  .t-plan-pin.t-plan-marked {
    z-index: 1;
  }
  .t-plan-pin.t-plan-marked {
    outline: 3px solid var(--t-color-accent);
    outline-offset: 2px;
  }
  .t-plan-name {
    position: absolute;
    top: calc(100% + 0.375rem);
    padding: 0.125rem 0.375rem;
    border-radius: var(--t-radius-1);
    background: var(--t-color-fg);
    color: var(--t-color-bg);
    font-size: var(--t-text-xs);
    line-height: 1.3;
    white-space: nowrap;
    pointer-events: none;
    visibility: hidden;
  }
  .t-plan-pin:is(:hover, :focus-visible, .t-plan-marked) > .t-plan-name {
    visibility: visible;
  }
  /* the pins stay small, the finger gets more */
  @media (pointer: coarse) {
    .t-plan-pin::after {
      position: absolute;
      inset: -0.5rem;
      content: '';
    }
  }
  .t-plan-spot {
    position: absolute;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    border: 2px solid var(--t-color-accent);
    border-radius: 50%;
    background:
      linear-gradient(var(--t-color-accent), var(--t-color-accent)) center / 2px 100% no-repeat,
      linear-gradient(var(--t-color-accent), var(--t-color-accent)) center / 100% 2px no-repeat;
    box-shadow: 0 0 0 2px var(--t-color-bg);
    translate: -50% -50%;
    z-index: 2;
  }
  .t-plan-over {
    position: absolute;
    inset-block-start: var(--t-space-2);
    inset-inline: var(--t-space-2);
    inline-size: fit-content;
    padding: var(--t-space-1) var(--t-space-3);
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-2);
    background: var(--t-color-bg);
    font-size: var(--t-text-sm);
    pointer-events: none;
  }
  /* most pictures are there at once: then nothing flashes */
  .t-plan-late {
    animation: t-plan-late 0s 0.5s backwards;
  }
  @keyframes t-plan-late {
    from {
      visibility: hidden;
    }
  }
  .t-plan-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--t-space-1);
    padding: var(--t-space-3);
    padding-inline-end: 2.75rem;
    border: 1px solid var(--t-color-border-strong);
    border-radius: var(--t-radius-3);
    background: var(--t-color-bg);
    font-size: var(--t-text-sm);
    overflow: auto;
  }
  /* less than half of the view: the spot it is about is in the other half. Left and right, as the spot is */
  .t-plan-left,
  .t-plan-right {
    position: absolute;
    bottom: var(--t-space-2);
    max-inline-size: min(20rem, calc(50% - 3.5rem));
    max-block-size: calc(100% - 2 * var(--t-space-2));
    box-shadow: var(--t-shadow-3);
  }
  .t-plan-left {
    left: var(--t-space-2);
  }
  .t-plan-right {
    right: var(--t-space-2);
  }
  .t-plan-state {
    display: flex;
    align-items: center;
    gap: var(--t-space-2);
  }
  .t-plan-close {
    position: absolute;
    inset-block-start: var(--t-space-1);
    inset-inline-end: var(--t-space-1);
    inline-size: 2rem;
    block-size: 2rem;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: var(--t-text-lg);
    cursor: pointer;
  }
  .t-plan-hidden,
  .t-plan-skip:not(:focus) {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /* "Large" on a phone or with large letters: the window is for the sheet. The line still says what the switches hide */
  @media (max-width: 45rem), (max-height: 37rem) {
    .t-plan[popover] {
      grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
      gap: var(--t-space-2);
      padding: var(--t-space-2);
    }
    .t-plan[popover] :is(.t-plan-legend, .t-plan-without, .t-plan-beside) {
      display: none;
    }
    .t-plan[popover] .t-plan-tools {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding: 2px;
    }
    .t-plan[popover] .t-plan-tools > :global(*) {
      flex: none;
    }
  }
  /* and where it is low, what is above the sheet goes beside it */
  @media (max-height: 37rem) and (min-width: 30rem) {
    .t-plan[popover] .t-plan-side {
      display: grid;
      grid-template: minmax(0, 1fr) auto / 11rem minmax(0, 1fr);
      grid-auto-flow: column;
    }
    .t-plan[popover] .t-plan-sheets {
      flex-direction: column;
    }
    .t-plan[popover] .t-plan-sheets img {
      display: none;
    }
    .t-plan[popover] .t-plan-tools {
      flex-wrap: wrap;
      max-block-size: 9.5rem;
      overflow: auto;
    }
    .t-plan[popover] .t-plan-stage {
      flex-direction: row;
      grid-area: 1 / 2 / 3 / 3;
    }
    .t-plan[popover] .t-plan-side > :global(.t-plan-missing) {
      grid-area: 3 / 1 / 4 / 3;
    }
    .t-plan[popover] .t-plan-view {
      min-inline-size: 0;
    }
    .t-plan[popover] .t-plan-below {
      flex: none;
      inline-size: 13rem;
      max-block-size: none;
    }
  }
  @media (pointer: coarse) {
    .t-plan {
      --t-control-height: 2.75rem;
    }
    .t-plan-legend button,
    .t-plan-without,
    .t-plan-link,
    .t-plan-close {
      min-inline-size: 2.75rem;
      min-block-size: 2.75rem;
    }
    /* who taps has no such keys at hand; a screen reader still says them */
    .t-plan-keys {
      display: none;
    }
  }
  /* the page printed as it is: the whole sheet with all its pins. The button gives the better one, with numbers */
  @media print {
    .t-plan[popover] {
      position: absolute;
      block-size: auto;
      overflow: visible;
    }
    .t-plan-tools,
    .t-plan-sheets,
    .t-plan-card,
    .t-plan-spot {
      display: none;
    }
    .t-plan-view {
      aspect-ratio: auto !important;
      block-size: auto;
      min-block-size: 0;
      max-block-size: none;
      break-inside: avoid;
    }
    .t-plan-sheet {
      position: relative;
      inline-size: 100% !important;
      block-size: auto !important;
      transform: none !important;
    }
  }
</style>
