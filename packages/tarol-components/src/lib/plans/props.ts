// The props of PlanSheetsField, which what it loads takes too.
import type { Sending } from '@clorat/tarol-richtext/editor';
import type { Form } from '@clorat/tarol-svelte';
import type { FetchPicture, PlanItem } from './plan.js';
import type { PlanSheets, StoredPlanSheet } from './stored.js';

/** What an application gets to send a picture of a plan: as for one of a formatted text, and which of the two it is. */
export interface SendingSheet extends Sending {
  /**
   * It is the small picture of a sheet, of at most 1600 pixels and 1 MB: a server that is told so can refuse a larger one at once.
   * `false`: it is the drawing itself, of at most 10 MB.
   */
  readonly small: boolean;
}

/** Sends a picture of a plan and gives the id it is stored under. A `SendPicture` of a formatted text is one too. */
export type SendSheetPicture = (picture: Blob, how: SendingSheet) => Promise<string>;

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
   * picture and once for its small one (`how.small`), one after the other. `code` of what it throws says why it failed, e.g. that
   * of the server's answer; without one, its `status` tells a server that is busy (503) from a lost connection. Both can be tried
   * again, and then only what isn't there yet is sent.
   */
  upload: SendSheetPicture;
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
