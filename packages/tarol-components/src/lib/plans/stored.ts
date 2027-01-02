// What a server keeps of a plan (Tarol.Plans): `PlanSheets` of something that has one, `PlaceOnPlan` of something that stands
// there. A generated client takes both types from here. PlanView has shapes of its own, with addresses instead of ids.
import { depth, type FetchPicture, type PlanItem, type PlanSheet } from './plan.js';

/** The sheets of a plan as the server keeps them, in their order. */
export interface PlanSheets {
  /** At most 50. */
  readonly sheets: readonly StoredPlanSheet[];
}

/** A sheet as the server keeps it. */
export interface StoredPlanSheet {
  /** Made once, by the page, and never again: every place on the sheet names it, whatever becomes of its name and picture. */
  readonly id: string;
  /** Its name, 1 to 80 characters, once in a plan. */
  readonly name: string;
  /** Its picture. */
  readonly picture: StoredPlanPicture;
}

/** The picture of a sheet: the ids of its files. */
export interface StoredPlanPicture {
  /** The id of the picture's file. */
  readonly id: string;
  /** Its width in pixels. The server measures the file: what a page says is ignored. */
  readonly width?: number | undefined;
  /** Its height in pixels. */
  readonly height?: number | undefined;
  /** The id of the file with the same picture, 1,600 pixels at most on its longer side. */
  readonly small?: string | undefined;
}

/** A place on a plan as the server keeps it: on whose plan, on which sheet, and where there. */
export interface PlaceOnPlan {
  /** The id of what has the plan, e.g. a building. */
  readonly of: string;
  /** What kind of thing that is, only where it can be on the plans of several kinds. */
  readonly kind?: string | undefined;
  /** The id of the sheet. */
  readonly sheet: string;
  /** From the left edge, 0 to 10,000, which is the width of the sheet. A whole number. */
  readonly x: number;
  /** From the top edge, in the same unit. */
  readonly y: number;
}

/** Something that has a plan. */
export interface PlanOf {
  /** Its id. */
  readonly of: string;
  /** What kind of thing it is, where a place says so. */
  readonly kind?: string | undefined;
  /** Its plan, if it has one. */
  readonly plan?: PlanSheets | null | undefined;
}

/** The size of a picture in pixels. */
export interface PlanSize {
  /** How wide it is. */
  readonly width: number;
  /** How high it is. */
  readonly height: number;
}

type Members = Readonly<Record<string, unknown>>;
const isRecord = (v: unknown): v is Members => typeof v === 'object' && v !== null && !Array.isArray(v);
const idOf = (v: unknown): string | undefined =>
  typeof v === 'string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v) && /[1-9a-f]/i.test(v)
    ? v.toLowerCase()
    : undefined;
const isWhole = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) < 2 ** 31;
// half a pair of surrogates is no character, and the server takes no text with one
const isText = (v: unknown): v is string => typeof v === 'string' && !/\p{Cs}/u.test(v);
/** What stands at a member that may be missing: nothing, or a value that `is` lets through; `false` for any other. */
const optional = <T>(v: unknown, is: (v: unknown) => v is T): T | undefined | false =>
  v === undefined || v === null ? undefined : is(v) ? v : false;

/** A picture's two lengths: half a size is none, and nothing is that small. */
function sizeIn(p: Members): PlanSize | undefined | false {
  const [width, height] = [optional(p['width'], isWhole), optional(p['height'], isWhole)];
  if (width === false || height === false) return false;
  return width !== undefined && height !== undefined && width > 0 && height > 0 ? { width, height } : undefined;
}

/**
 * The plan in a value that is JSON already, as the server writes it: ids in small letters, a name without blanks around it,
 * the members it knows in their order. `undefined` if it is none.
 */
export function readPlan(value: unknown): PlanSheets | undefined {
  if (!isRecord(value) || !Array.isArray(value['sheets'])) return undefined;
  const sheets: StoredPlanSheet[] = [];
  for (const s of value['sheets'] as unknown[]) {
    if (!isRecord(s) || !isRecord(s['picture'])) return undefined;
    const [id, name, p] = [idOf(s['id']), s['name'], s['picture']];
    const [file, size] = [idOf(p['id']), sizeIn(p)];
    const small = p['small'] === undefined || p['small'] === null ? undefined : (idOf(p['small']) ?? false);
    if (id === undefined || !isText(name) || file === undefined || size === false || small === false) return undefined;
    sheets.push({
      id,
      name: name.trim(),
      picture: { id: file, ...size, ...(small === undefined ? {} : { small }) },
    });
  }
  return { sheets };
}

/** The place in a value that is JSON already. `undefined` if it is none, so also for `null`. */
export function readPlace(value: unknown): PlaceOnPlan | undefined {
  if (!isRecord(value)) return undefined;
  const [of, sheet, kind] = [idOf(value['of']), idOf(value['sheet']), optional(value['kind'], isText)];
  const { x, y } = value as { x?: unknown; y?: unknown };
  if (of === undefined || sheet === undefined || kind === false || !isWhole(x) || !isWhole(y)) return undefined;
  return { of, ...(kind === undefined ? {} : { kind }), sheet, x, y };
}

/**
 * The sheets for PlanView and PlanPlacing. `picture` says where a file is; one address is signed for a while only, so it is
 * asked again whenever the sheets are. Or it gives a function that fetches the file, which is called once somebody sees it.
 */
export function sheetsOf<P extends string | FetchPicture>(
  plan: PlanSheets | null | undefined,
  picture: (id: string) => P,
): (PlanSheet & {
  src: P extends string ? string : FetchPicture;
  small?: (P extends string ? string : FetchPicture) | undefined;
})[];
export function sheetsOf(
  plan: PlanSheets | null | undefined,
  picture: (id: string) => string | FetchPicture,
): PlanSheet[] {
  return (plan?.sheets ?? []).map(({ id, name, picture: p }) => {
    const src = picture(p.id);
    return {
      id,
      name,
      src,
      // nobody measured it: a square, as the server takes it
      width: p.width ?? 0,
      height: p.height ?? 0,
      small: p.small === undefined ? undefined : picture(p.small),
      // a function is another one each time, and the file is the same
      ...(typeof src === 'function' ? { file: p.id } : {}),
    };
  });
}

/** Why a place doesn't count: the server's code. */
export interface PlaceToDo {
  /** `Place.NotHere`, `Place.SheetGone` or `Place.OffSheet`. */
  readonly code: string;
  /** What about it: `kind`, or how large the sheet is (`10000x7072`). */
  readonly detail?: string | undefined;
}

/**
 * Why a place doesn't count any more, as the server says it (`PlaceCheck.ToDo`): it is on none of these plans, its sheet was
 * taken out, or it is beside the picture. `undefined`: it counts. Something with several plans is in `plans` once for each, and
 * has the place if one of them has it.
 */
export function placeToDo(place: PlaceOnPlan, plans: readonly PlanOf[]): PlaceToDo | undefined {
  let [off, gone, other]: (PlaceToDo | undefined)[] = [];
  for (const on of plans) {
    if (on.of !== place.of || !on.plan) continue;
    if ((on.kind ?? undefined) !== (place.kind ?? undefined)) {
      other = { code: 'Place.NotHere', detail: 'kind' };
      continue;
    }
    const picture = on.plan.sheets.find((s) => s.id === place.sheet)?.picture;
    if (!picture) {
      // a thing can have several plans, and the sheet may be in the next one
      gone = { code: 'Place.SheetGone' };
      continue;
    }
    const deep = Math.ceil(depth({ width: picture.width ?? 0, height: picture.height ?? 0 }));
    if (place.x >= 0 && place.x <= 10_000 && place.y >= 0 && place.y <= deep) return undefined;
    off ??= { code: 'Place.OffSheet', detail: `10000x${String(deep)}` };
  }
  return off ?? gone ?? other ?? { code: 'Place.NotHere' };
}

/**
 * Where something stands, for an entry of the plan of `here`: on it, on another one of `plans` (everything that it may be on
 * the plan of), or on none any more. `{ key, name, ...placeOn(camera.place, building, [room, building]) }`. If the thing has
 * several plans, `plan` of `here` says which one is shown: a place on another one of them is "on another plan".
 */
export function placeOn(
  place: PlaceOnPlan | null | undefined,
  here: PlanOf,
  plans: readonly PlanOf[],
): Pick<PlanItem, 'place' | 'placed' | 'gone'> {
  if (!place) return {};
  if (
    place.of === here.of &&
    (place.kind ?? undefined) === (here.kind ?? undefined) &&
    !(here.plan && placeToDo(place, [here]) && !placeToDo(place, plans))
  )
    // a sheet that is gone and a spot beside the picture are what PlanView finds itself
    return { place: { sheet: place.sheet, x: place.x, y: place.y } };
  return placeToDo(place, plans) ? { gone: true } : { placed: true };
}

/** Whether two pictures have the same proportions, within 0.5 %: then a place on the one is the same spot on the other. */
export function sameProportions(one: PlanSize, other: PlanSize): boolean {
  const [across, down] = [one.width * other.height, one.height * other.width];
  return Math.abs(across - down) * 200 <= Math.max(across, down);
}
