// What a screen app gives for the plans of its forms and details (ScreenApp's `plans`). Only types for who loads no plan.
import { whenSeen } from './pictures.js';
import type { FetchPicture, PlanItem, PlanSheet } from './plan.js';
import type { SendingSheet } from './props.js';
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

/**
 * Whose sheets a picture is of: `{ aggregate: 'TrailerModel', id, field: 'drawings', at: { aggregate: 'Trailer', id } }`. A server
 * that asks for each picture who may see it makes the address from that.
 */
export interface ScreenPlanSheets {
  /** The aggregate that stores them. */
  readonly aggregate: string;
  /** Its id. */
  readonly id: string;
  /** Its field. */
  readonly field: string;
  /** The thing at which they are looked at, where that isn't who stores them: a trailer with the drawings of its model. */
  readonly at?: { readonly aggregate: string; readonly id: string } | undefined;
}

/** Something that has a plan, as a place is chosen on it. */
export interface ScreenPlanOf extends PlanOf {
  /** Its name, e.g. "Building 2". */
  readonly name: string;
  /** What stands there, as for PlanView: to take the same spot, and to see where one is. */
  readonly items?: readonly PlanItem[] | undefined;
  /** The address of its plan at this record. */
  readonly href?: string | undefined;
  /** Whose sheets they are: `picture` is asked with it. */
  readonly sheets?: ScreenPlanSheets | undefined;
}

/** What the app gives for the plans of its forms and details (ScreenApp's `plans`). */
export interface ScreenPlans {
  /**
   * Where a file is, by its id: its address, a promise if that has to be asked for, or a function that fetches the file, where an
   * address can't say who is signed in. Called once somebody sees the picture, and for the large one once somebody zooms in.
   * `sheets` says whose plan it is of, as far as the model or your own `on` does.
   */
  readonly picture: (id: string, sheets?: ScreenPlanSheets) => string | FetchPicture | Promise<string>;
  /**
   * Stores a picture of a plan and gives its id, as for a formatted text; `how.small` is `true` for the small one of a sheet, as
   * PlanSheetsField says. `sheets` says whose plan it is for, if the model does.
   * Without this function the sheets of a plan can't be changed in a form.
   */
  readonly upload?: ((picture: Blob, how: SendingSheet, sheets?: ScreenPlanSheets) => Promise<string>) | undefined;
  /**
   * What stands on the plan that a form changes: said before a sheet goes, and shown on a new drawing. Default: the lists and
   * records that the model puts on that plan.
   */
  readonly items?: ((field: ScreenPlanField) => Promise<readonly PlanItem[]>) | undefined;
  /**
   * Everything whose plan the place may be on, with the plans. Default: what the model says (`PlansModel.places`). Where neither
   * says it a place can't be changed in a form, and a detail only says that there is one.
   */
  readonly on?: ((field: ScreenPlanField) => Promise<readonly ScreenPlanOf[]>) | undefined;
}

/** The sheets with their pictures, each of which is asked for only when somebody sees it. */
export const sheetsWith = (
  plan: PlanSheets | null | undefined,
  picture: ScreenPlans['picture'],
  whose?: ScreenPlanSheets,
): PlanSheet[] => sheetsOf(plan, (id) => whenSeen(() => picture(id, whose)));
