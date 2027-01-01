// What a view has on a plan. A file of its own: ScreenDetail needs it at once, a form only with a plan, and a bundler divides by
// files.
import type { OnPlanModel, PlanSheetsModel, PlanThingModel, RelatedModel, ScreenAppModel } from './screens.js';

/** A list, or the records of a view, on a plan: one kind of its entries. */
export interface PlanSource {
  /** Which of them it is: the field, or the list with its column. */
  readonly key: string;
  /** Its heading: message ids, the first that has a text. */
  readonly label: readonly string[];
  /** How it stands there. */
  readonly plan: OnPlanModel;
  /** What its place may be on. */
  readonly things: readonly PlanThingModel[];
  /** The list, where it is one. */
  readonly list?: RelatedModel;
}

/** What stands on the same sheets of a view: one plan instead of a table for each. */
export interface PlanGroup {
  /** The sheets. */
  readonly sheets: PlanSheetsModel;
  /** What stands there. */
  readonly sources: readonly PlanSource[];
}

/** What a view has on a plan, by the sheets; only what `shows` lets through (a list by its request, records by their field). */
export function planGroups(
  app: ScreenAppModel,
  request: string,
  shows: (what: { readonly list?: RelatedModel; readonly field?: string }) => boolean,
): PlanGroup[] {
  const read = app.reads[request];
  const groups: Record<string, { sheets: PlanSheetsModel; sources: PlanSource[] }> = {};
  const add = (key: string, label: readonly string[], place: string, plan: OnPlanModel, list?: RelatedModel): void => {
    const things = app.plans?.places[place];
    if (!things || things === 'code') return;
    const sheets = things[plan.on]?.sheets;
    if (sheets)
      (groups[JSON.stringify(sheets)] ??= { sheets, sources: [] }).sources.push({
        key,
        label,
        plan,
        things,
        ...(list ? { list } : {}),
      });
  };
  for (const list of read?.related ?? []) {
    const of = app.reads[list.request];
    if (list.plan && shows({ list }))
      add(`${list.request}/${list.column}`, [list.label], of?.places?.[list.plan.place] ?? '', list.plan, list);
  }
  for (const { field, label, plan } of read?.entries ?? [])
    if (shows({ field }))
      add(
        field,
        [label, `field.${read?.aggregate ?? ''}.${field}`],
        read?.places?.[`${field}.${plan.place}`] ?? '',
        plan,
      );
  return Object.values(groups);
}
