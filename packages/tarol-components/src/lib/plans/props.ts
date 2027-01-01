// The props of PlanSheetsField, which what it loads takes too.
import type { SendPicture } from '@clorat/tarol-richtext/editor';
import type { Form } from '@clorat/tarol-svelte';
import type { FetchPicture, PlanItem } from './plan.js';
import type { PlanSheets, StoredPlanSheet } from './stored.js';

/** The props of PlanSheetsField. */
export interface PlanSheetsFieldProps {
  /** The form from `changeForm(...)`. */
  form: Form<object, unknown>;
  /** The path of the field, a `PlanSheets`. */
  path: string;
  /** The visible label (the app's own, already translated text). */
  label: string;
  /**
   * Where a file is, by its id: its address, a promise if that has to be asked for, or a function that fetches the file. Called once
   * somebody sees the picture.
   */
  picture: (id: string) => string | FetchPicture | Promise<string>;
  /**
   * Stores a picture and gives its id, as for a formatted text: the same function does for both. Called once for each
   * picture and once for its small one, one after the other. `code` of what it throws says why it failed.
   */
  upload: SendPicture;
  /** The plan as it is saved: a new drawing is compared with that. */
  stored?: (() => PlanSheets | null | undefined) | undefined;
  /** What stands on the plan, as for PlanView: said before a sheet goes, and shown on a new drawing. */
  items?: readonly PlanItem[] | undefined;
  /** Sheets that the plan had once, e.g. from its history: they can be put back, and what stood on them is there again. */
  removed?: readonly StoredPlanSheet[] | undefined;
  /** The most sheets, if the model allows fewer than 50. */
  max?: number | undefined;
  /** Whether no sheet is `null`. */
  nullable?: boolean | undefined;
  /** Marks the field as required. */
  required?: boolean | undefined;
  /** Whether a picture is still on its way (bindable): the form waits with sending (ChangeForm's `busy`). */
  busy?: boolean | undefined;
}
