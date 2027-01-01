// What a screen app gives for the plans of its forms and details (ScreenApp's `plans`). Only types for who loads no plan.
import type { SendPicture } from '@clorat/tarol-richtext/editor';
import type { PlanItem, PlanSheet } from './plan.js';
import { sheetsOf, type PlanOf, type PlanSheets } from './stored.js';

/** Which field is meant: one of a form, or one of a detail. */
export interface ScreenPlanField {
  /** The command's or the view's request name (`changeCamera`). */
  readonly request: string;
  /** The field's name. */
  readonly field: string;
  /** The id of the record, if there is one already. */
  readonly id?: string | undefined;
}

/** Something that has a plan, as a place is chosen on it. */
export interface ScreenPlanOf extends PlanOf {
  /** Its name, e.g. "Building 2". */
  readonly name: string;
  /** What stands there, as for PlanView: to take the same spot, and to see where one is. */
  readonly items?: readonly PlanItem[] | undefined;
  /** The address of its plan at this record. */
  readonly href?: string | undefined;
}

/** What the app gives for the plans of its forms and details (ScreenApp's `plans`). */
export interface ScreenPlans {
  /** Where a file is, by its id; a promise if the address has to be asked for. */
  readonly picture: (id: string) => string | Promise<string>;
  /** Stores a picture and gives its id. Without it the sheets of a plan can't be changed in a form. */
  readonly upload?: SendPicture | undefined;
  /** What stands on the plan that a form changes: said before a sheet goes, and shown on a new drawing. */
  readonly items?: ((field: ScreenPlanField) => Promise<readonly PlanItem[]>) | undefined;
  /**
   * Everything whose plan the place may be on, with the plans. The model doesn't say which things those are, so without this
   * a place can't be changed in a form, and a detail only says that there is one.
   */
  readonly on?: ((field: ScreenPlanField) => Promise<readonly ScreenPlanOf[]>) | undefined;
}

/** The sheets with their addresses, which may have to be asked for. */
export async function sheetsWith(
  plan: PlanSheets | null | undefined,
  picture: ScreenPlans['picture'],
): Promise<PlanSheet[]> {
  const ids = (plan?.sheets ?? []).flatMap(({ picture: p }) => (p.small === undefined ? [p.id] : [p.id, p.small]));
  const at = new Map(await Promise.all(ids.map(async (id) => [id, await picture(id)] as const)));
  return sheetsOf(plan, (id) => at.get(id) ?? '');
}
