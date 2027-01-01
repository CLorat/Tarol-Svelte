# Step 51: changing a plan

Step 50 ([plans.md](plans.md)) shows things on a picture. An application still had to write the rest itself: the upload of the sheets, a way to put an
entry on one, and the conversion between what the server keeps and what the view takes. Tarol-Net's `Tarol.Plans` now has the types and the checks; this
is the page's half. Labels as in the [philosophy](../architecture/philosophy.md).

## 1. What was built (every public API and behaviour change)

**`@clorat/tarol-codegen`** reads `x-tarol-import` on a schema, `{ "name", "from" }`:

* the schema becomes `import type { <name> as <SchemaName> } from '<from>'`, one import for each package, exported again, and no type of the client's own;
* `name` must be an identifier and `from` the name of a package or of one of its entries (no path, no address). Anything else is an error: both go into source;
* a field gets its shape by both members together: `formatted` for `FormattedText` of `@clorat/tarol-richtext`, `plan` and `place` for `PlanSheets` and
  `PlaceOnPlan` of `@clorat/tarol-components/plans`;
* `x-tarol-type` and the table of names count only where `x-tarol-import` is missing. The client of every document without it is the same, byte for byte.

**`@clorat/tarol-components/plans`** (nothing that it exported has changed):

| New | What |
|---|---|
| `PlanSheets`, `StoredPlanSheet`, `StoredPlanPicture`, `PlaceOnPlan` | what the server keeps: ids of files, no addresses |
| `readPlan`, `readPlace` | the same from a JSON value, `undefined` if it is none |
| `sheetsOf`, `placeOn`, `placeToDo`, `PlanOf` | what the views take, and why a place doesn't count, with the server's codes |
| `PlanPlacing`, `PlanPlacingProps`, `SavePlace` | put an entry on a sheet, move it, take it off |
| `PlanView`: `onplace`, `mayPlace` | "Place" and "Move" for who may; `PlanPlacing` is loaded with the first press |
| `PlanSheetsField`, `PlanSheetsFieldProps` | the sheets of a plan in a change form |
| `placingEn`, `placingDe`, `sheetsEn`, `sheetsDe` | the words; the application's own come first |

**`@clorat/tarol-components`**: `CommandForm` has the two fields and `ScreenDetail` shows both; `ScreenApp` takes `plans` (`ScreenPlans`, `ScreenPlanField`,
`ScreenPlanOf`); `FieldKind` has `plan` and `place`. The dialog of a command with such a field is wide.

**`@clorat/tarol-richtext/check`**: `cleanText`, a text without the characters nobody sees, which is the server's rule for the name of a sheet too.

### Placing

| What | How |
|---|---|
| The cross | stands in the middle, and the sheet moves under it: a finger never covers the spot. A click or a tap on the sheet puts the entry there |
| Keys | arrows move the cross, with Shift in small steps, +, − and 0 zoom, Enter puts, Escape leaves. What is near is said once the cross rests |
| The measures | always in the bar, in per cent from the left and from the top: what is seen can be typed. "Same spot as …" takes the spot of another entry |
| Nothing by accident | nothing moves without "Place" or "Move", and a drag only moves the sheet |
| Saving | the application's. While it runs nothing can be moved; a refusal, a lost connection or a promise that fails keeps the spot and says why |
| Afterwards | "Undo" brings back what was; "Next" goes on with what has no place and may be placed |
| No "Undo" | where the entry stood on another plan: its place there isn't known here. The bar says before that it leaves that one |

### The sheets

| What | How |
|---|---|
| A file | is looked at before anything is sent: JPEG, PNG or WebP by its bytes, 10 MiB and 25 million pixels at most, the server's limits. One the server takes goes as it is |
| One it wouldn't take | a photo with a turn in its data is drawn upright, one that is too large is drawn smaller. Each gets a small picture of at most 1,600 px |
| A PDF | can be chosen, so that the page can say that a page of it has to be saved as a picture first |
| Several | one after the other, each with its progress and "Cancel". One that failed says why, with "Try again" and "Leave it out" |
| A new sheet | always gets a new id, and a free name from the file |
| A new drawing | keeps the id, and so every place. It lies half transparent over the saved one, with what stands there: "Do the entries still fit?" If not, it becomes a sheet of its own |
| Other proportions | refused with both sizes, before the upload. More than 0.5 % is another form, as on the server |
| Remove | says how many entries that this person may see stand there; "Put back" gives the sheet its id and its position again |
| Two people | the usual choice between the two plans |

## 2. Names that were taken

The view's `PlanSheet` has an address, the server's an id. Both are called `PlanSheet` in their own half, and the view's was public already. So the stored one
is `StoredPlanSheet`; a client never needs its name, for only `PlanSheets` and `PlaceOnPlan` carry the mark.

## 3. Sizes **[verified]**

`eng/bundle-svelte.mjs`, gzip. What is loaded later is its own file and is measured on its own.

| Bundle | Before | Now | Budget before | Budget now |
|---|---|---|---|---|
| `PlanView` | 20.18 kB | 22.03 kB | 20.6 | 22.1 (brotli 18 → 19.5) |
| `PlanCutout` | 3.92 | 4.07 | 4 | 4.1 |
| `CommandForm` | 11.43 | 12.46 | 11.6 | 12.5 |
| `ScreenApp` | 39.68 | 41.23 | 40 | 41.3 (brotli stays 35) |
| `PlanPlacing`, loaded by `PlanView` | | 7.52 | | 7.6 |
| `PlanPlacing` alone | | 11.67 | | 11.7 |
| `PlanSheetsField` before it is shown / all of it | | 3.15 / 17.12 | | 3.2 / 17.2 |

An application without plans, in an entry of its own: `DataTable` is the same as before. In `CommandForm` and `ScreenApp` the two fields cost
about 1 and 1.5 kB without being used: 0.7 and 1 kB is code, the rest comes from one file that became two, which compress worse, because what is
loaded later shares code with them (in one file `CommandForm` would be 12.15 and `ScreenApp` 40.70 kB). The budgets wait for the owner (SV-70).

## 4. Decisions

* **The application saves a place, and the entry carries it**: two people who place two things don't meet, and the rights of the entry hold.
* **In a form of `ScreenApp` a place is saved with the form**, in `PlanView` at once. A form that saved half of itself would be a second way to save.
* **The sheet moves, not the pin.** Dragging a pin hides the spot under the finger and can't be done with keys.
* **The question is about the saved drawing.** A sheet that nobody saved yet has no entries; its drawing is changed without asking.
* **A picture goes unchanged where the server takes it.** Drawing it again costs sharpness and time.
* **The field takes its room before it is loaded**, so nothing below it jumps.

Suppressions, each where it is needed: in `PlanPlacing.svelte` and `PlanFits.svelte` `a11y_no_noninteractive_element_interactions` (the section hears Escape for
all of it; the sheet hears drags and keys) and `a11y_no_noninteractive_tabindex` (the sheet is what the arrows move); `state_referenced_locally` in the
fields of the default screens (what is asked for once, when the form opens).

## 5. Tests **[verified]**

* Codegen: the import, two names from one package, 17 hostile values, today's documents without a difference.
* `test/plan-stored.test.ts` runs the samples of Tarol.Plans (`test/corpus/plans`, copied from its `corpus`): the page and the server agree on what a plan is and
  when a place counts.
* `test/plan-placing.svelte.test.ts`, `test/plan-placing-failed.svelte.test.ts`, `test/plan-sheets.svelte.test.ts`, `test/plan-screens.test.ts` (Chromium): the tables above;
  axe in light, dark and German at 360 px, letters twice as large.
* `apps/docs/e2e/catalogue.spec.ts`: a real finger moves the sheet and taps, a file is chosen and compared, 44 px for what a finger presses, and the page isn't wider
  than the phone. This one found that a least height became a least width, 399 px on a phone of 360.

69 deliberate mistakes, one at a time. One is never noticed and can't be: `register` in the place of a default screen only matters for a value that is `undefined`,
and a place begins with `null`. The others fail a test, five of them only after a test was added or made stricter.

**Not tried:** a screen reader, a real phone, a real camera's photo, other browsers than Chromium, a running host with `Tarol.Plans`.

## 6. Open: what the model has to say first

Nothing of this is guessed. Until the language says it, the application does, with `plans` on `ScreenApp`:

* **on whose plan a place may be** (`of`, `kind`): the field's type doesn't name the aggregate;
* **whose sheets**: where the sheets belong to a type and not to the thing;
* **how many sheets** a field may have: the document has no rule for it, so the default screens allow 50 and the server says no;
* **which list stands on a plan**: a detail could then show a `PlanView` with its entries;
* **a place in a list**: a cell shows JSON today; "Ground floor" needs the plan it is on;
* **the routes** that store a file and give it back;
* **sheets to put back from the history**: `PlanSheetsField` takes `removed`, the default screens have nothing to give it.

## 7. Not done

Areas, layers, drawing on a sheet, reading a PDF, placing several at once.

## 8. Checklist for the skill (`tarol-plans-edit`)

| Task | Expected | Mistakes to avoid |
|---|---|---|
| "Let the caretaker put the cameras on the plan" | `onplace` on `PlanView`, saves the camera with its version, returns the `Result` | saving the whole plan; a drag of pins; `onplace` for everybody |
| "On the camera's page, a button to place it" | `PlanPlacing` with all entries in `items`, `onclose` | only this camera in `items` |
| "Let people upload the floor plans" | `PlanSheetsField` in a `ChangeForm` with `busy`, `upload`, `picture`, `stored`, `items` | bytes in the plan; `ChangeForm` without `busy` |
| "The building was renovated, here is the new drawing" | "New drawing" in the field | removing the sheet and adding a new one: every place is lost |
| "Show the plan the API gives" | `sheetsOf`, `placeOn` | a conversion by hand; a type of one's own for `PlanSheets` |
| "The default form says that plan has no input" | `plans` on `ScreenApp` | a screen of one's own |
