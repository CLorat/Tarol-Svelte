// What the model says about plans, made into what the views take: on whose plan a place may be, and what stands on a plan. Only
// the parts of the default screens that are loaded with a plan use it.
import { readAll, type Result, type TarolClient } from '@clorat/tarol-client';
import type { ReadRequest } from '@clorat/tarol-svelte';
import { planGroups, type PlanSource } from '../plan-groups.js';
import type { ScreenContext } from '../screen-context.js';
import {
  asQuery,
  humanize,
  idParam,
  text,
  type PlanSheetsModel,
  type PlanStepModel,
  type PlanThingModel,
} from '../screens.js';
import type { PlanItem } from './plan.js';
import type { ScreenPlanOf, ScreenPlanSheets } from './screen-plans.js';
import { readPlace, readPlan, type PlaceOnPlan, type PlanSheets } from './stored.js';

/** A record, or a row, as it was read. */
export type Row = Readonly<Record<string, unknown>>;

/** A record that is looked at: whose it is, and what is known of it. */
export interface Known {
  readonly aggregate: string;
  readonly id?: string | undefined;
  readonly values?: Row | undefined;
}

/** Whether the roles may run or read something. */
export const may = (ctx: ScreenContext, request: string): boolean => ctx.app.may?.(request, ctx.roles) ?? true;

const requestOf = (ctx: ScreenContext, name: string, input: object): ReadRequest | undefined =>
  (ctx.api.requests as Readonly<Record<string, ((input: object) => ReadRequest) | undefined>>)[name]?.(input);

/** The request of a view of one record. */
export function viewOf(ctx: ScreenContext, view: string, aggregate: string, id: string): ReadRequest | undefined {
  const shape = ctx.api.shapes.reads[view];
  const param = shape && idParam(shape, aggregate);
  return requestOf(ctx, view, param === undefined ? {} : { [param]: id });
}

/** Nobody can say it: the roles may not read what it takes, or it is gone. */
class Hidden extends Error {}

/** Follows what the model says from record to record. Each view is read once. */
class Walk {
  readonly #read = new Map<string, Promise<Row>>();
  constructor(
    readonly ctx: ScreenContext,
    readonly client: Pick<TarolClient, 'read'>,
  ) {}

  /** The record with a member, from a view that shows it unless it is known already. */
  async withMember(record: Known, { field, views }: PlanStepModel): Promise<Known> {
    if (record.values && field in record.values) return record;
    const view = views.find((v) => may(this.ctx, v));
    if (view === undefined || record.id === undefined) throw new Hidden();
    const request = viewOf(this.ctx, view, record.aggregate, record.id);
    if (!request) throw new Hidden();
    const { path } = request;
    let asked = this.#read.get(path);
    if (!asked) this.#read.set(path, (asked = this.#ask(path)));
    return { ...record, values: { ...record.values, ...(await asked) } };
  }
  async #ask(path: string): Promise<Row> {
    const r = await this.client.read<Row>(path);
    if (r.ok) return r.value;
    if (r.status === 403 || r.status === 404) throw new Hidden();
    throw new Error(r.violation.kind === 'error' ? r.violation.code : 'Invalid');
  }

  /** The record that the steps lead to; `undefined` where a reference is empty. */
  async follow(from: Known, steps: readonly PlanStepModel[], to: string): Promise<Known | undefined> {
    let [id, values] = [from.id, from.values];
    let { aggregate } = from;
    for (const [i, step] of steps.entries()) {
      const next: unknown = (await this.withMember({ aggregate, id, values }, step)).values?.[step.field];
      if (typeof next !== 'string') return undefined;
      // the next step's views are those of the record it starts at
      const then = steps[i + 1]?.views[0];
      aggregate =
        i === steps.length - 1 ? to : ((then === undefined ? undefined : this.ctx.app.reads[then]?.aggregate) ?? '');
      [id, values] = [next, undefined];
    }
    return { aggregate, id, values };
  }

  /** The sheets of a thing, and whose they are. */
  async sheets(thing: Known, model: PlanSheetsModel): Promise<Sheets | undefined> {
    const holder = await this.follow(thing, model.at, model.aggregate);
    if (holder?.id === undefined) return undefined;
    const shown = await this.withMember(holder, model);
    return {
      whose: {
        aggregate: model.aggregate,
        id: holder.id,
        field: model.field,
        ...(model.at.length > 0 && thing.id !== undefined ? { at: { aggregate: thing.aggregate, id: thing.id } } : {}),
      },
      plan: readPlan(shown.values?.[model.field]),
      values: model.at.length > 0 ? thing.values : shown.values,
    };
  }
}

interface Sheets {
  readonly whose: ScreenPlanSheets;
  readonly plan: PlanSheets | undefined;
  /** What was read of the thing on the way. */
  readonly values: Row | undefined;
}

/** What a record is called, as far as a view of it says. */
export function nameOf(ctx: ScreenContext, aggregate: string, values: Row | undefined): string | undefined {
  const picker = ctx.app.pickers[aggregate];
  const titles = Object.values(ctx.app.reads).flatMap((r) =>
    r.kind === 'view' && r.aggregate === aggregate && r.title !== undefined ? [r.title] : [],
  );
  // a label that is a reference itself says only an id
  for (const member of [...titles, ...(picker && picker.labelRef === undefined ? [picker.label] : [])]) {
    const name = values?.[member];
    if (typeof name === 'string' && name !== '') return name;
  }
  return undefined;
}

/** What a place may be on. */
export interface Plans {
  readonly plans: readonly ScreenPlanOf[];
  /** Whether something is left out that can't be read here: a place that is on none of `plans` may be on that. */
  readonly hidden: boolean;
}

/** Everything whose plan a place may be on, as the model says it. `entry`: the record of a list that has the place. */
export async function plansOf(
  ctx: ScreenContext,
  client: Pick<TarolClient, 'read'>,
  things: readonly PlanThingModel[],
  record: Known,
  entry: Row = {},
): Promise<Plans> {
  const walk = new Walk(ctx, client);
  // a path may start at the entry, and every other one starts at the record
  const from = { ...record, values: { ...record.values, ...entry } };
  let hidden = false;
  const found = await Promise.all(
    things.map(async (model): Promise<ScreenPlanOf | undefined> => {
      try {
        const thing = model.at.length > 0 ? await walk.follow(from, model.at, model.aggregate) : record;
        if (thing?.id === undefined) return undefined;
        // its first step is read for a name too, so a thing with the sheets of something else has one
        const first = model.sheets.at[0];
        const known = first ? await walk.withMember(thing, first) : thing;
        const sheets = await walk.sheets(known, model.sheets);
        const step = model.at.at(-1);
        const owner = step?.views[0] === undefined ? undefined : ctx.app.reads[step.views[0]]?.aggregate;
        return {
          of: thing.id,
          kind: model.kind,
          name:
            nameOf(ctx, model.aggregate, sheets?.values ?? known.values) ??
            text(
              ctx.texts,
              step ? [`field.${owner ?? record.aggregate}.${step.field}`] : [],
              humanize(step?.field ?? model.aggregate),
            ),
          plan: sheets?.plan,
          sheets: sheets?.whose,
          href: ctx.href(model.aggregate, thing.id),
        };
      } catch (e) {
        if (!(e instanceof Hidden)) throw e;
        hidden = true;
        return undefined;
      }
    }),
  );
  const plans = found.filter((p) => p !== undefined);
  // two references to one thing are one plan
  return { plans: plans.filter((p, i) => plans.findIndex((o) => o.of === p.of && o.kind === p.kind) === i), hidden };
}

/** The sheets of a view's record, as the model says; `null` if nobody here can read them. */
export const sheetsAt = (
  ctx: ScreenContext,
  client: Pick<TarolClient, 'read'>,
  record: Known,
  model: PlanSheetsModel,
): Promise<Pick<Sheets, 'plan' | 'whose'> | null> =>
  new Walk(ctx, client).sheets(record, model).then(
    (s) => s ?? null,
    (e: unknown) => {
      if (e instanceof Hidden) return null;
      throw e;
    },
  );

// ---- what stands on a plan ----

/** The name of a kind of entries, e.g. "Cameras". */
export const titleOf = (ctx: ScreenContext, s: PlanSource): string =>
  text(ctx.texts, s.label, humanize(s.list?.request ?? s.key));

/** The query of a list for what belongs to something, and for what has a place there. */
export function questions(ctx: ScreenContext, { list, plan }: PlanSource, here: string): ReadRequest[] {
  if (!list) return [];
  const shape = ctx.api.shapes.reads[list.request];
  return [list.column, `${plan.place}Of`].flatMap((column) => {
    const query = { [column]: here, limit: 200 };
    return requestOf(ctx, list.request, shape ? asQuery(shape, query) : query) ?? [];
  });
}

/** The id of one entry. */
export const idOf = (row: Row): string | undefined => (typeof row['id'] === 'string' ? row['id'] : undefined);
/** The ids of what an entry may stand on, in the model's order. */
const thingsOf = ({ list, plan }: PlanSource, row: Row, record: Known): unknown[] =>
  plan.things.map((column) =>
    list ? row[column] : column === 'id' ? record.id : column in row ? row[column] : record.values?.[column],
  );
/** Whether an entry belongs to what is shown: only then it can be put there. */
export const belongs = (s: PlanSource, row: Row, record: Known): boolean =>
  thingsOf(s, row, record)[s.plan.on] === record.id;

/** Where an entry stands, seen from one of the things it may be on. */
function standing(
  ctx: ScreenContext,
  s: PlanSource,
  row: Row,
  record: Known,
  names: (aggregate: string, id: string) => string | undefined,
): Pick<PlanItem, 'place' | 'placed' | 'above' | 'gone'> {
  const place = readPlace(row[s.plan.place]);
  if (!place) return {};
  const ids = thingsOf(s, row, record);
  const isOn = (i: number): boolean => s.things[i]?.kind === place.kind && ids[i] === place.of;
  // the sheet itself is the view's to look for
  if (isOn(s.plan.on)) return { place: { sheet: place.sheet, x: place.x, y: place.y } };
  const other = s.things.findIndex((_, i) => isOn(i));
  const thing = s.things[other];
  if (!thing) return { gone: true };
  if (other < s.plan.on) return { placed: true };
  const column = s.plan.things[other] ?? '';
  return {
    above: {
      name:
        names(thing.aggregate, place.of) ??
        text(ctx.texts, [`field.${aggregateOf(ctx, s)}.${column}`], humanize(column)),
      href: ctx.href(thing.aggregate, place.of),
    },
  };
}

/** The aggregate of a list's rows. */
export const aggregateOf = (ctx: ScreenContext, s: PlanSource): string =>
  (s.list && ctx.app.reads[s.list.request]?.aggregate) ?? '';

/** An entry's own name, as far as a row has one. */
function named(ctx: ScreenContext, s: PlanSource, row: Row): string | undefined {
  const { list, plan } = s;
  const read = list && ctx.app.reads[list.request];
  const fields = list && ctx.api.shapes.reads[list.request]?.fields;
  const columns = (read?.columns ?? Object.keys(fields ?? {})).map((c) => (typeof c === 'string' ? c : c.name));
  const picker = ctx.app.pickers[aggregateOf(ctx, s)];
  const members = list
    ? [picker?.label, ...columns].filter(
        (c) => c !== undefined && fields?.[c]?.type === 'text' && !read?.references?.[c],
      )
    : [plan.name];
  for (const m of members) {
    const name = m === undefined ? undefined : row[m];
    if (typeof name === 'string' && name.trim() !== '') return name;
  }
  return undefined;
}

/** The entries of one kind, as the views take them. Two of a list's answers can have the same row: it is one entry. */
export function itemsOf(
  ctx: ScreenContext,
  s: PlanSource,
  rows: readonly Row[],
  record: Known,
  names: (aggregate: string, id: string) => string | undefined,
): { readonly item: PlanItem; readonly row: Row }[] {
  const aggregate = aggregateOf(ctx, s);
  const state = s.list && ctx.api.shapes.reads[s.list.request]?.fields['state'];
  const seen = new Set<string>();
  return rows.flatMap((row, i) => {
    const id = idOf(row);
    const key = `${s.key} ${id ?? String(i)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const now = s.list && row['state'];
    const item: PlanItem = {
      key,
      name: named(ctx, s, row) ?? `${titleOf(ctx, s)} ${String(i + 1)}`,
      kind: s.key,
      ...(typeof now === 'string'
        ? { state: text(ctx.texts, [`state.${aggregate}.${now}`, `enum.${state?.enum ?? ''}.${now}`], humanize(now)) }
        : {}),
      ...(id === undefined || !s.list ? {} : { href: ctx.href(aggregate, id) }),
      ...standing(ctx, s, row, record, names),
    };
    return [{ item, row }];
  });
}

/** What stands on the sheets that a form changes, as far as a view of the same aggregate puts something there. */
export async function standingOn(
  ctx: ScreenContext,
  client: TarolClient,
  sheets: { readonly aggregate: string; readonly field: string },
  record: Known,
): Promise<PlanItem[]> {
  const { id } = record;
  if (id === undefined) return [];
  const sources = Object.entries(ctx.app.reads)
    .filter(([name, r]) => r.kind === 'view' && r.aggregate === sheets.aggregate && may(ctx, name))
    .flatMap(([name]) => planGroups(ctx.app, name, ({ list }) => !list || may(ctx, list.request)))
    .find(
      ({ sheets: s }) => s.at.length === 0 && s.aggregate === sheets.aggregate && s.field === sheets.field,
    )?.sources;
  const items = await Promise.all(
    (sources ?? []).map(async (s) => {
      let rows = record.values?.[s.key];
      if (s.list) {
        // only what has a place there counts, so one question is enough
        const request = questions(ctx, s, id)[1];
        const r: Result<{ readonly items: readonly Row[] }> | undefined =
          request && (await readAll<Row>(client, request.path, request.query ? { query: request.query } : {}));
        if (r && !r.ok) throw new Error();
        rows = r?.value.items;
      }
      return itemsOf(ctx, s, Array.isArray(rows) ? (rows as readonly Row[]) : [], record, () => undefined);
    }),
  );
  return items.flat().flatMap(({ item }) => (item.place ? [item] : []));
}

/** Whether a place is on one of these plans, or on one that can't be read here. Nobody knows then whether it still counts. */
export const isUnknown = (place: PlaceOnPlan | undefined, { plans, hidden }: Plans): boolean =>
  hidden && place !== undefined && !plans.some((p) => p.of === place.of && (p.kind ?? undefined) === place.kind);
