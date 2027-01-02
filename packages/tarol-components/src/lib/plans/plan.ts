import type { Result } from '@clorat/tarol-client';

/** The colour of a state (a token). A state also has its name and a sign, so it is never said by its colour alone. */
export type PlanTone = 'accent' | 'danger' | 'warning' | 'success' | 'muted';

/** A kind of entries, e.g. cameras: a switch of the legend, and the symbol of their pins. */
export interface PlanKind {
  /** What `kind` of an entry names. */
  key: string;
  /** The name of several, e.g. "Cameras". */
  name: string;
  /** The name of one, e.g. "Camera": said of an entry. Default: `name`. */
  one?: string | undefined;
  /** One or two letters in the pin. Default: the first letter of the name. */
  symbol?: string | undefined;
}

/** A state an entry can be in, e.g. "Overdue": a switch of the legend, and the colour of the pins. */
export interface PlanState {
  /** What `state` of an entry names. */
  key: string;
  /** Its name, e.g. "Overdue". */
  name: string;
  /** Its colour and sign. Default `muted`, which has no sign. */
  tone?: PlanTone | undefined;
}

/**
 * Fetches a picture, where an address can't say who is signed in: called when the picture is seen, and again by "Try again".
 * It gives the file, or an address that works by itself for a while. `signal` ends it when nobody looks any more. When the
 * picture can't be had (refused, not there, no connection) it throws. The view makes the address of the file and gives it back.
 */
export type FetchPicture = (signal: AbortSignal) => Promise<Blob | string>;

/** A sheet: one picture of a plan. */
export interface PlanSheet {
  /** Stable and unique: what `sheet` of a place names. */
  id: string;
  /** Its name, e.g. "Ground floor". */
  name: string;
  /** The address of the picture, or a function that fetches it. Where there is a small one, only who zooms in gets this one. */
  src: string | FetchPicture;
  /** The width of the picture in pixels. Together with `height` it also says how far down a place can be. */
  width: number;
  /** The height of the picture in pixels. */
  height: number;
  /**
   * The address of the same picture with 1,600 pixels on its longer side. Only this one is loaded until somebody zooms in,
   * and it stands on the button of the sheet. Or a function that fetches it, called for a button once that is in view.
   */
  small?: string | FetchPicture | undefined;
  /**
   * What tells these pictures from others where `src` is a function, e.g. the id of the file: then they aren't fetched again when
   * the sheets are read again. Without it another function is another picture. `sheetsOf` sets it.
   */
  file?: string | undefined;
}

/** A spot of a sheet, as it is stored: 10,000 is the width of the sheet, in the same unit across and down. */
export interface PlanPlace {
  /** The `id` of the sheet. */
  sheet: string;
  /** From the left edge, 0 to 10,000. */
  x: number;
  /** From the top edge, 0 to 10,000 × height ÷ width. */
  y: number;
}

/** An entry of a plan: what stands on it, or belongs to it and doesn't. */
export interface PlanItem {
  /** Stable and unique. One thing at four spots is four entries, each with a key of its own and the same `thing`. */
  key: string;
  /**
   * What tells the thing, where it has several entries: those with the same are one. The line above, the switches, the states and
   * "in here" count things; a sheet, a heading of the list and a bubble count pins. Default: its `key`.
   */
  thing?: string | undefined;
  /** Its name, e.g. "Camera 12". */
  name: string;
  /** The `key` of its kind. */
  kind?: string | undefined;
  /** The `key` of its state. */
  state?: string | undefined;
  /** More about it, shown in its card, in the list and on paper. */
  note?: string | undefined;
  /** The address of its page. Without it, `onopen` opens it. Check one that people typed: it becomes a link as it is. */
  href?: string | undefined;
  /** Where it stands. A sheet that isn't there, or a spot beside the picture, is "no longer on the plan", never drawn. */
  place?: PlanPlace | undefined;
  /** What it stands in, e.g. a camera's room: a `thing`, each of whose pins counts it then, or the `key` of one entry. */
  inside?: string | undefined;
  /** It stands on the plan of something above this, e.g. the building of this room. */
  above?: { name: string; href?: string | undefined } | undefined;
  /** It has a place on another plan, e.g. that of the room it stands in. Otherwise an entry without `place` and `above` is "not placed yet". */
  placed?: boolean | undefined;
  /** It had a place that doesn't count any more, e.g. on the plan of a room it has left: "no longer on the plan". */
  gone?: boolean | undefined;
  /** The address of its own plan, e.g. that of a room. */
  plan?: string | undefined;
  /**
   * It is no entry itself and only holds others: a room that your own filter leaves out, whose cameras are still "in here". Its
   * pin is there as long as something in it is shown, says so, and is counted and listed nowhere.
   */
  holder?: boolean | undefined;
}

/**
 * Saves where an entry stands; without a place it is taken off. Give the entry back with the very `place` that it
 * was given: another one counts as somebody else's, and "Undo" goes. It answers with the client's Result, as `run` of an `action` does:
 * what is refused, no answer, and a promise that fails keep the spot. After `Stream.VersionConflict` read the entry again before
 * you answer (`action` does), or the next try is refused too.
 */
export type SavePlace = (item: PlanItem, place: PlanPlace | undefined) => Promise<Result<unknown> | undefined>;

/** What an entry is one of: one thing at several spots is several entries. */
export const thingOf = (item: PlanItem): string => item.thing ?? item.key;
/** How many things some entries are. */
export const things = (rows: readonly Pick<PlanRow, 'item'>[]): number =>
  new Set(rows.map((r) => thingOf(r.item))).size;

/** What is shown: the switches that are on. None of a row is as good as all of them. */
export interface PlanFilter {
  /** The keys of the kinds. */
  kinds?: readonly string[] | undefined;
  /** The keys of the states. */
  states?: readonly string[] | undefined;
  /** Only what has no place of its own. */
  unplaced?: boolean | undefined;
}

/** What the application has left out before, e.g. by a question to the server. */
export interface PlanNarrowed {
  /** How many entries there are without it. */
  total: number;
  /** What it keeps, e.g. "something to do". */
  text: string;
  /** Takes it back ("Show all"). */
  onclear: () => void;
}

/**
 * How many there are, from who knows all of them, where not all are given to PlanView. What is missing, and what is less than is
 * shown, PlanView counts itself, as at least that many ("40+"). One thing with several pins is one, except on sheets and in
 * `groups`: those are the headings of the list, where every entry is a row.
 */
export interface PlanNumbers {
  /** All things that belong here, whatever the switches say. */
  total: number;
  /** The switches that the numbers below were counted with. They count only while those are on. Default: none. */
  filter?: PlanFilter | undefined;
  /** By the `key` of a kind: how many that switch keeps, with the switches of the other rows. */
  kinds?: Readonly<Record<string, number>> | undefined;
  /** The same by the `key` of a state. */
  states?: Readonly<Record<string, number>> | undefined;
  /** The same for "Without a place": everything that has no place of its own, whatever it stands in. */
  without?: number | undefined;
  /** By the `id` of a sheet: how many pins it has. */
  sheets?: Readonly<Record<string, number>> | undefined;
  /** How many stand in something on the plan, on another plan, were never placed, are no longer on it. */
  groups?: Readonly<Partial<Record<'inside' | 'above' | 'unplaced' | 'gone', number>>> | undefined;
  /** By the `key` of an entry on the plan, or its `thing`: how many stand in it, as its pin says. */
  holds?: Readonly<Record<string, number>> | undefined;
}

/** What a pin has for a kind, or for a thing without one: the kind's letters, else the first letter of the name. */
export const letters = (kind: PlanKind | undefined, name: string): string =>
  kind?.symbol ?? /./u.exec(kind?.name ?? name)?.[0] ?? '';

/** The width of every sheet in its own unit. */
export const unit = 10_000;
/** How far pins are apart at least, in pixels: a pin is that wide. Closer ones are one bubble. */
export const apart = 34;
/** The most pins drawn on a sheet. */
export const mostPins = 1000;

/** How far down a sheet goes, in its own unit. */
export const depth = (s: Pick<PlanSheet, 'width' | 'height'>): number =>
  s.width > 0 && s.height > 0 ? (unit * s.height) / s.width : unit;

/** Whether a place is on a picture. */
export const isOn = (place: PlanPlace, s: PlanSheet): boolean =>
  place.sheet === s.id && place.x >= 0 && place.x <= unit && place.y >= 0 && place.y <= Math.ceil(depth(s));

/** Where an entry is listed. Each has exactly one, so the groups add up to all of them. */
export type PlanGroup = 'here' | 'inside' | 'above' | 'gone' | 'unplaced';

/** An entry and where it is listed. */
export interface PlanRow {
  readonly item: PlanItem;
  readonly group: PlanGroup;
  /** Its spot, or that of the entry it stands in. */
  readonly spot?: PlanPlace | undefined;
  /** What it stands in on the plan: one entry for each pin of that. */
  readonly holders?: readonly PlanItem[] | undefined;
  /** It has no place of its own, whichever group it is in. */
  readonly mark?: 'gone' | 'unplaced' | undefined;
  /** And neither has any other entry of its thing. */
  readonly without?: boolean | undefined;
  /** Which of the pins that its thing has on this plan it is, if there are several. */
  readonly pin?: { readonly n: number; readonly total: number } | undefined;
}

function once<T>(what: string, all: readonly T[], of: (one: T) => string): void {
  const seen = new Set<string>();
  for (const key of all.map(of)) {
    if (seen.has(key)) throw new Error(`PlanView: duplicate ${what} ${JSON.stringify(key)}`);
    seen.add(key);
  }
}

/** Puts every entry into its group. */
export function arrange(sheets: readonly PlanSheet[], items: readonly PlanItem[]): PlanRow[] {
  once('key', items, (i) => i.key);
  once('sheet', sheets, (s) => s.id);
  const byKey = new Map(items.map((i) => [i.key, i]));
  const byThing = new Map<string, PlanItem[]>();
  for (const i of items) {
    const same = byThing.get(thingOf(i));
    if (same) same.push(i);
    else byThing.set(thingOf(i), [i]);
  }
  const byId = new Map(sheets.map((s) => [s.id, s]));
  const spotOf = (i: PlanItem): PlanPlace | undefined => {
    const sheet = i.place && !i.gone ? byId.get(i.place.sheet) : undefined;
    return sheet && i.place && isOn(i.place, sheet) ? i.place : undefined;
  };
  const isElsewhere = (i: PlanItem): boolean => i.above !== undefined || i.placed === true;
  /** The pins of the nearest thing above it that is on the plan; a circle ends where it began. */
  const holdersOf = (item: PlanItem): PlanItem[] => {
    const seen = new Set([item]);
    for (const next of seen) {
      const { inside } = next;
      if (inside === undefined) continue;
      const named = byThing.get(inside) ?? [byKey.get(inside)].filter((i) => i !== undefined);
      const pins = named.filter((i) => !seen.has(i) && spotOf(i));
      if (pins.length > 0) return pins;
      for (const i of named) seen.add(i);
    }
    return [];
  };
  return items.map((item) => {
    const same = byThing.get(thingOf(item)) ?? [];
    const spot = spotOf(item);
    if (spot) {
      const pins = same.length > 1 ? same.filter(spotOf) : [];
      const pin = pins.length > 1 ? { n: pins.indexOf(item) + 1, total: pins.length } : undefined;
      return { item, group: 'here', spot, pin };
    }
    const elsewhere = isElsewhere(item);
    const lost = item.gone === true || item.place !== undefined ? 'gone' : 'unplaced';
    const mark = elsewhere ? undefined : lost;
    const without = mark && !same.some((i) => spotOf(i) ?? isElsewhere(i));
    const holders = holdersOf(item);
    const [holder] = holders;
    if (holder) return { item, group: 'inside', spot: spotOf(holder), holders, mark, without };
    return { item, group: elsewhere ? 'above' : lost, mark, without };
  });
}

/**
 * What stands in each thing that some pins are of: once, whichever of its pins one looks at. `all` is how many that are, if who
 * knows has said it (`holds`); of pins that hold different things nobody has said how many those are together.
 */
export function roomsOf(
  pins: readonly PlanRow[],
  held: ReadonlyMap<string, readonly PlanRow[]>,
  holds: Readonly<Record<string, number>> = {},
): readonly { readonly rows: readonly PlanRow[]; readonly all: number | undefined }[] {
  const rooms = new Map<string, { rows: readonly PlanRow[]; all: number | undefined }>();
  for (const { item } of pins) {
    const thing = thingOf(item);
    const rows = held.get(item.key) ?? [];
    const all = holds[item.key] ?? holds[thing];
    const room = rooms.get(thing);
    const both = [...new Set([...(room?.rows ?? []), ...rows])];
    const same = !room || (both.length === rows.length && both.length === room.rows.length);
    rooms.set(thing, { rows: both, all: same && all !== undefined ? Math.max(all, room?.all ?? 0) : undefined });
  }
  return [...rooms.values()];
}

/** Whether an entry passes the switches, without those of `except`. What only holds others is none. */
export function fits(row: PlanRow, filter: PlanFilter, except?: keyof PlanFilter): boolean {
  const passes = (key: 'kinds' | 'states', value: string | undefined): boolean => {
    const on = filter[key] ?? [];
    return except === key || on.length === 0 || (value !== undefined && on.includes(value));
  };
  return (
    !row.item.holder &&
    passes('kinds', row.item.kind) &&
    passes('states', row.item.state) &&
    (except === 'unplaced' || filter.unplaced !== true || row.without === true)
  );
}

/** Whether the same switches are on: in any order, and none of a row is an empty row. */
export function sameFilter(one: PlanFilter = {}, other: PlanFilter = {}): boolean {
  const written = (f: PlanFilter): string =>
    JSON.stringify([[...(f.kinds ?? [])].sort(), [...(f.states ?? [])].sort(), f.unplaced === true]);
  return written(one) === written(other);
}

/** The entries that stand in something on the plan, by the key of that. */
export function holding(rows: readonly PlanRow[]): ReadonlyMap<string, readonly PlanRow[]> {
  const held = new Map<string, PlanRow[]>();
  for (const row of rows)
    for (const { key } of row.holders ?? []) {
      const inside = held.get(key);
      if (inside) inside.push(row);
      else held.set(key, [row]);
    }
  return held;
}

/** A point of a sheet. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** What is nearest to a spot. Further away than a tenth of the sheet's width, nobody calls it near. */
export function nearTo(rows: readonly PlanRow[], s: Spot): PlanRow | undefined {
  let near: PlanRow | undefined;
  let best = unit / 10;
  for (const r of rows) {
    const far = Math.hypot((r.spot?.x ?? 0) - s.x, (r.spot?.y ?? 0) - s.y);
    if (far <= best) [near, best] = [r, far];
  }
  return near;
}

/**
 * Joins what would touch: the first of some entries stays where it is and takes the others closer than `distance`. So two
 * of the results are never closer than that, in any order of the entries. Linear: a grid finds the neighbours.
 */
export function bundle<T extends Spot>(spots: readonly T[], distance: number): T[][] {
  const out: T[][] = [];
  const grid = new Map<string, T[][]>();
  const cell = (v: number): number => Math.floor(v / distance);
  for (const spot of spots) {
    let near: T[] | undefined;
    let best = distance;
    for (let cx = cell(spot.x) - 1; cx <= cell(spot.x) + 1; cx++)
      for (let cy = cell(spot.y) - 1; cy <= cell(spot.y) + 1; cy++)
        for (const b of grid.get(`${String(cx)} ${String(cy)}`) ?? []) {
          const first = b[0];
          const d = first ? Math.hypot(first.x - spot.x, first.y - spot.y) : distance;
          if (d < best) [near, best] = [b, d];
        }
    if (near) {
      near.push(spot);
      continue;
    }
    const made = [spot];
    out.push(made);
    const at = `${String(cell(spot.x))} ${String(cell(spot.y))}`;
    grid.set(at, [...(grid.get(at) ?? []), made]);
  }
  return out;
}

/** A way to go with an arrow key. */
export const ways: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** What is nearest in a direction: the first that a circle meets which grows that way out of where one is. */
export function nearest<T extends Spot>(
  all: readonly T[],
  from: Spot,
  [dx, dy]: readonly [number, number],
): T | undefined {
  let best: T | undefined;
  let score = Infinity;
  for (const one of all) {
    const [vx, vy] = [one.x - from.x, one.y - from.y];
    const ahead = vx * dx + vy * dy;
    const s = ahead + (vx * dy - vy * dx) ** 2 / ahead;
    if (ahead > 0 && s < score) [best, score] = [one, s];
  }
  return best;
}

const ranks: readonly PlanTone[] = ['danger', 'warning', 'accent', 'success'];
/** The tone that needs somebody most. */
export function worst(tones: readonly (PlanTone | undefined)[]): PlanTone {
  return ranks.find((r) => tones.includes(r)) ?? 'muted';
}

/** Scrolls a box, and nothing around it, until an element in it is in view. */
export function reveal(box: Element | undefined, e: Element | null | undefined): void {
  if (!box || !e) return;
  const [b, r] = [box.getBoundingClientRect(), e.getBoundingClientRect()];
  box.scrollTop += Math.min(0, r.top - b.top) + Math.max(0, r.bottom - b.bottom);
  box.scrollLeft += Math.min(0, r.left - b.left) + Math.max(0, r.right - b.right);
}
