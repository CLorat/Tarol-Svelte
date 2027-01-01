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
| `PlanPlacing`, `PlanPlacingProps`, `SavePlace` | put an entry on a sheet, move it, take it off. `SavePlace` answers what `run` of an `action` answers; `onclose` gets a promise of the reason when somebody leaves before it is saved; `zoom` begins closer |
| `PlanView`: `onplace`, `mayPlace` | "Place" and "Move" for who may; `PlanPlacing` is loaded with the first press |
| `PlanSheetsField`, `PlanSheetsFieldProps` | the sheets of a plan in a change form |
| `placingEn`, `placingDe`, `sheetsEn`, `sheetsDe` | the words; the application's own come first |

**`@clorat/tarol-components`**: `CommandForm` has the two fields and `ScreenDetail` shows both; `ScreenApp` takes `plans` (`ScreenPlans`, `ScreenPlanField`,
`ScreenPlanOf`); `FieldKind` has `plan` and `place`. The dialog of a command with such a field is wide.

**`@clorat/tarol-richtext/check`**: `cleanText`, a text without the characters nobody sees, which is the server's rule for the name of a sheet too.

### Placing

| What | How |
|---|---|
| The cross | stands in the middle, and the sheet moves under it: a finger never covers the spot. A click or a tap on the sheet puts the entry there, also by a finger that slips less than 10 px (a mouse: 4) |
| Keys | arrows move the cross, with Shift in small steps, +, − and 0 zoom, Enter puts, Escape leaves. What is near is said once the cross rests |
| The measures | always in the bar, in per cent from the left and from the top: what is seen can be typed. "Same spot as …" takes the spot of another entry |
| Nothing by accident | nothing moves without "Place" or "Move", and a drag only moves the sheet |
| A wrong measure | 150 % or an empty field is said at the field, and neither Enter nor the button puts the entry anywhere. A tap still does: it is a spot |
| Who is near | its name stands over the sheet and on each pin, which has only letters |
| Saving | the application's. The entry is shown at its new spot at once; after half a second it says "Being saved …". The sheet can be moved and another zoom chosen meanwhile, but not another sheet, spot or entry |
| Not waiting | Escape and "Don't wait" leave while it is being saved. Whoever shows `PlanPlacing` gets a promise of the reason if it fails after all; `PlanView` shows it, with the entry's name |
| It didn't work | the spot is kept and it says why. "So you can try again" stands there only where the same may work the next time: no answer, 408, 429, a fault of the server |
| Somebody else was first | the page says so and shows where the entry stands now. The next try works if the entry was read again: `action` does that before it answers, so the skill uses it |
| A sheet that is taken out meanwhile | the first one is shown and "Put it here" waits until somebody has chosen a spot on it |
| Afterwards | "Undo" brings back what was; "Next" goes on with what has no place and may be placed. A click on the sheet says to press that first |
| Counting | what has no place yet counts as it is now, also the entry that has just been taken off |
| No "Undo" | where the entry stood on another plan: its place there isn't known here. The bar says before that it leaves that one |
| Somebody else has put it elsewhere since | "Undo" goes, or it would undo what they did: "Somebody else has changed {name} in the meantime." A conflict that leaves the place as it was keeps it |

### The sheets

| What | How |
|---|---|
| A file | is looked at before anything is sent: JPEG, PNG or WebP by its bytes, 10 MiB and 25 million pixels at most, the server's limits. One the server takes goes as it is |
| One it wouldn't take | a photo with a turn in its data is drawn upright, one that is too large is drawn smaller. Each gets a small picture of at most 1,600 px |
| A PDF | can be chosen, so that the page can say that a page of it has to be saved as a picture first |
| One that moves | an animated PNG or WebP is drawn anew and stands still: the server counts the pixels of all its pictures |
| What it is | goes with it as its type, whatever the ending of its name says: the server compares the two |
| Several | one after the other, each with its progress and "Cancel". One that failed says why, with "Leave it out", and "Try again" where the same file can work the next time |
| A new sheet | always gets a new id, and a free name from the file |
| A new drawing | keeps the id, and so every place. It lies half transparent over the saved one, with what stands there: "Do the entries still fit?" One sees both, or the old or the new one alone, and a tap on an entry says its name. If they don't fit, it becomes a sheet of its own |
| Other proportions | refused with both sizes, before the upload. More than 0.5 % is another form, as on the server |
| Remove | says how many entries that this person may see stand there; "Put back" gives the sheet its id and its position again. A new drawing for one that was put back is compared too: its entries come back with it |
| Saving the form | waits while a picture is on its way. While a question is open or a picture has failed the form isn't sent, and the field says what to do first: the drawing would be gone without a word. The same holds for a place in a form while the cross is out |
| Two people | the usual choice between the two plans. Sheets that were added here stay among those that can be put back; a new drawing for a sheet that the other one took out too |

## 2. Names that were taken

The view's `PlanSheet` has an address, the server's an id. Both are called `PlanSheet` in their own half, and the view's was public already. So the stored one
is `StoredPlanSheet`; a client never needs its name, for only `PlanSheets` and `PlaceOnPlan` carry the mark.

## 3. Sizes **[verified]**

`eng/bundle-svelte.mjs`, gzip. What is loaded later is its own file and is measured on its own.

| Bundle | Before | Now | Budget before | Budget now |
|---|---|---|---|---|
| `PlanView` | 20.18 kB | 22.15 kB | 20.6 | 22.3 (brotli 18 → 19.7) |
| `PlanCutout` | 3.92 | 4.07 | 4 | 4.1 |
| `CommandForm` | 11.43 | 12.59 | 11.6 | 12.7 |
| `ScreenApp` | 39.68 | 41.40 | 40 | 41.5 (brotli stays 35) |
| `PlanPlacing`, loaded by `PlanView` | | 9.45 | | 9.5 |
| `PlanPlacing` alone | | 13.52 | | 13.6 |
| `PlanSheetsField` before it is shown / all of it | | 3.29 / 19.23 | | 3.4 / 19.4 |

Two reviews cost 1.7 kB in `PlanPlacing` and 2.1 kB in the field: waiting, leaving, wrong measures, names, sheets that vanish, and the words for them in two
languages. Both are loaded by who changes a plan and nobody else.

An application without plans, in an entry of its own: `DataTable` is the same as before. In `CommandForm` and `ScreenApp` the two fields cost
about 1.2 and 1.7 kB without being used: most of it is code, the rest comes from one file that became two, which compress worse, because what is
loaded later shares code with them. The budgets wait for the owner (SV-70).

## 4. Decisions

* **The application saves a place, and the entry carries it**: two people who place two things don't meet, and the rights of the entry hold.
* **In a form of `ScreenApp` a place is saved with the form**, in `PlanView` at once. A form that saved half of itself would be a second way to save.
* **The sheet moves, not the pin.** Dragging a pin hides the spot under the finger and can't be done with keys.
* **The question is about the drawing that was saved last**, also for a sheet that was taken out and put back. A sheet that nobody saved yet has no entries;
  its drawing is changed without asking.
* **A picture goes unchanged where the server takes it.** Drawing it again costs sharpness and time.
* **A save that takes long doesn't hold anybody.** In a hall without a network people would wait for nothing; what fails afterwards is said on the plan.
* **A form that would lose something isn't sent.** `PlanSheetsField` and a place in a form listen to their form's `submit` before the form does.
* **The field takes its room before it is loaded**, so nothing below it jumps.

Suppressions, each where it is needed: in `PlanPlacing.svelte` and `PlanFits.svelte` `a11y_no_noninteractive_element_interactions` (the section hears Escape for
all of it; the sheet hears drags and keys) and `a11y_no_noninteractive_tabindex` (the sheet is what the arrows move); `state_referenced_locally` in the
fields of the default screens (what is asked for once, when the form opens).

## 5. Tests **[verified]**

* Codegen: the import, two names from one package, 17 hostile values, today's documents without a difference.
* `test/plan-stored.test.ts` runs the samples of Tarol.Plans (`test/corpus/plans`, copied from its `corpus`): the page and the server agree on what a plan is and
  when a place counts.
* `test/plan-placing.svelte.test.ts`, `test/plan-sheets.svelte.test.ts`, the two `…-failed.svelte.test.ts` (what is loaded later doesn't arrive), `test/plan-screens.test.ts` (Chromium): the tables above;
  axe in light, dark and German at 360 px, letters twice as large.
* `apps/docs/e2e/catalogue.spec.ts`: a real finger moves the sheet and taps, a file is chosen and compared, "Try again" works when a file of the page didn't arrive the first time, 44 px for what a finger presses, and the page isn't wider
  than the phone. This one found that a least height became a least width, 399 px on a phone of 360.

69 deliberate mistakes, one at a time. One is never noticed and can't be: `register` in the place of a default screen only matters for a value that is `undefined`,
and a place begins with `null`. The others fail a test, five of them only after a test was added or made stricter. After the reviews 65 more, for the
corrections: three were not noticed at first. Two got a stricter test, the third showed a line that did nothing, which is gone.

### What two reviews found

One used the pages as a caretaker with a phone would, the other read the code. Every correction has a test that fails without it; the tables in
section 1 say how it works now. What would have hurt most:

* a form was sent while the cross was still out, a question was open or a picture had failed, and that part was gone without a word;
* after somebody else's change every further try was refused: the example sent the same version again;
* a sheet that was put back got a drawing of another form without a question, and everything on it stood somewhere else;
* 150 % and an empty field put the entry where the cross was before;
* a new drawing for a sheet that somebody else had taken out went nowhere;
* `PlanPlacing` kept its own spot for ever when somebody else moved the entry back to where it was before.

**Not tried:** a screen reader, a real phone, a real camera's photo, other browsers than Chromium, a running host with `Tarol.Plans`.

**A limit [verified by reading]:** the server compares a new drawing with the plan it has. For a sheet that is not in there, because it was put back in the same
save, only the page can see other proportions, and it does.

## 6. What the model says

Step 51 left open what the field's types don't say, and asked the application. Tarol-Language says it in the manifest now (`ScreenAppModel`), and the default
screens read it. **A manifest without it works as before**, with `plans` on `ScreenApp` as it is.

The tests use a manifest written by hand. What the language writes has the same form: its rentals example type checks as `ScreenAppModel`, and ran with these pages on a host
with PostgreSQL (below) [verified].

### What was built (every public API and behaviour change)

| The model says | In the manifest | What the default screens do with it |
|---|---|---|
| on whose plan a place may be | `plans.places['Camera.place']`: the things, the nearest first, each with the steps to it, its `kind` and where its sheets are; `'code'` if only the application knows | the form offers them and the detail shows the piece of the sheet, without `plans.on`. Each step is read through the first view that the roles may read; what the page has already isn't read again |
| whose sheets | the same, `sheets` with steps of its own (a trailer has the drawings of its model) | `picture(id, sheets)` and `upload(picture, how, sheets)` are told whose they are (`ScreenPlanSheets`), so an address can depend on it |
| how many sheets | `plans.inputs.drawRoom.plan.max` | the form stops there |
| which list, or which records, stand on a plan | `plan` of a `related` list; `entries` of a view | the detail shows one `PlanView` in the place of the sheets and of these tables. Lists on the same sheets share it, each is a kind |
| what puts one there and takes it off | `put`, `takeOff`, `entry` | "Place", "Move" and "Take off" for who may, in the states that the command names |
| that a member is a place | `places` of a read | a cell says what it is on and leads there |

* `ScreenPlans.on` and `.items` come before the model's answer. `picture` and `upload` stay the application's: the model knows no routes of files.
* New types: `RelatedModel` (was written out in `ReadModel.related`), `EntriesModel`, `OnPlanModel`, `PlansModel`, `PlanThingModel`, `PlanSheetsModel`, `PlanStepModel`, `PlanInputModel`,
  `ScreenPlanSheets`; `ScreenAppModel.plans`, `ReadModel.entries` and `.places`, `FieldShape.on` and `.sheets`, `ScreenPlanOf.sheets`. `PlanView` has `mayTakeOff`, `ScreenList` has `sheets`
  (the names of the sheets on the page around it: a place on one is called so).
* **A plan in a detail.** Two questions for each list, what belongs here and what has a place here, because a list joins its filters with "and". Each
  reads at most 1,000 rows; if there are more, the plan says so. What has left the room is "no longer on the plan", what stands on the building's plan is "on another plan" with its name.
  The tables come back when there is no sheet, when something can't be read or isn't allowed, and when the application gives no `plans`.
* **A save from the plan.** A row has no version, so a view of it is read first. If its place is another one than the plan shows, nothing is sent: the lists are
  read again and it says that somebody else has changed it. A record of the view itself goes with the page's version.
  A place that the server refuses makes the page read the sheets again.
* **Commands that place a record of a view leave the "Actions" menu**, as those on rows do: a form would ask for an id. What was offered on the rows of such a table is on the entry's card.
  Who may only take off has the command on the card too.

Changed for every application, also without this in the model:

* a cell with a place or a plan says "Placed on a plan", "Not placed yet" or the sheets' names. It was JSON;
* a change history says what a place is on, "another spot" if only that changed, and the sheets' names. It wrote each id and number;
* `PlanView` says "On another plan" for an entry with `placed` and no `above`. It said "On the plan of {name}", with the braces.

* a list of records on a detail has no column for the records' own id (`id`, a uuid), as a list has none. The language offers a command on a row of entities now
  (`on dents: MendDent { dent <- row.id }`), which fills it in.

The few words for cells and the history are in `place-words.ts`, not in tarol-design: every application would load them there, and its budgets are full. A test compares them with the words of the plans.

Suppressions: `state_referenced_locally` in `ScreenPlanView`, `ScreenPlanField` and `ScreenDetail`, for what never changes while the part lives (the view, the command's field,
the record's id): the page makes the part anew for another one.

### Sizes **[verified]**

| Bundle | Before | Now | Budget before | Budget now |
|---|---|---|---|---|
| `ScreenApp` | 41.40 kB | 43.66 kB | 41.5 | 43.8 (brotli 34.4 → 36.76, 35 → 36.9) |
| `CommandForm` | 12.59 | 12.98 | 12.7 | 13.1 |
| `DetailLayout` + `ChangeHistory` | 5.38 | 5.72 | 5.5 | 5.8 |
| what a detail with something on its plan loads, without placing | | 28.59 | | 28.7 |

`ChangeHistory` (4.68 → 5.00 kB, budget 5) and `PlanView` (22.15 → 22.23, budget 22.3) stay within theirs, and no other bundle grew. `ScreenApp` pays for finding out what stands on
a plan, for names and links of places in lists and records, and for the words. Reading the steps, the plan and placing are loaded with the first plan. `CommandForm` has no new
code: what is loaded later now shares more with it, and one file became two, which compress worse. Its parts that only a form with a plan needs were moved out first, which
took 1.5 of 1.9 kB back. The budgets wait for the owner (SV-71).

### Tests **[verified]**

`test/plan-model.test.ts` (Chromium): rooms in buildings, cameras on the plan of either, and trailers with damages on the drawings of their model, at 360 px, in German, light and dark with axe.
`test/screens.test.ts` and `test/history.test.ts` for cells, groups and the history. 49 deliberate mistakes, one at a time: each fails a test, three of them only after one was added.

**With a server.** The pages of the language's rentals example over its host, PostgreSQL for events, lists and files, in Chromium: two sheets uploaded, three pumps placed by the
plan, one moved, one taken off, a drawing replaced by one that fits and refused for one of other proportions, a sheet removed with what stands on it counted before; dents of a
bike on its model's drawings, one placed in the form that reports it. Two people: both move one pump (the second is told, sees where it stands and tries again), one
places on a sheet that the other removes, both change the plan. A place on another station's plan: 400 `Place.NotHere`. Axe at 360 px in German, without a finding. By hand, not in CI.

### Limits

* A cell says "North" for a place on a sheet that is gone too: only the plan's own page reads the sheets.
* A list answers at most 1,000 entries for a plan; beyond that the plan says that there are more, and not which.
* Sheets that belong to a type are not counted in its form ("3 entries stand on it"): nothing says which records use them.
* A place whose thing these roles may not read is "Placed on a plan", and can't be moved to that thing in a form.
* The table's other columns are not on the plan. An entry leads to its page; a record of the view has none.
* An item whose view nobody may read is saved without a version.
* A form that creates something offers the plans of what the record is in already, not of what is chosen in the same form.

### Still open

* **the routes** that store a file and give it back: the application's `picture` and `upload`;
* **sheets to put back from the history**: `PlanSheetsField` takes `removed`, the default screens have nothing to give it;
* a version in the rows of a list, and one question for "belongs here or has a place here": [BC-38, BC-39](../backend/changes.md).

## 7. Not done

Areas, layers, drawing on a sheet, reading a PDF, placing several at once.

## 8. Checklist for the skill (`tarol-plans-edit`)

| Task | Expected | Mistakes to avoid |
|---|---|---|
| "Let the caretaker put the cameras on the plan" | `onplace` on `PlanView`, two `action`s (place, take off) with the camera's version and `awaitRevalidation`, returns what `run` returns | `client.change` with a version that is never read again; `place: null` for taking off; saving the whole plan; a drag of pins; `onplace` for everybody |
| "On the camera's page, a button to place it" | `PlanPlacing` with all entries in `items`, `onclose(unsaved)` whose words are shown | only this camera in `items`; `unsaved` ignored |
| "Let people upload the floor plans" | `PlanSheetsField` in a `ChangeForm` with `busy`, `upload`, `picture`, `stored`, `items` | bytes in the plan; `ChangeForm` without `busy` |
| "The building was renovated, here is the new drawing" | "New drawing" in the field | removing the sheet and adding a new one: every place is lost |
| "Show the plan the API gives" | `sheetsOf`, `placeOn` | a conversion by hand; a type of one's own for `PlanSheets` |
| "The default form says that plan has no input" | `plans={{ picture, upload }}` on `ScreenApp`; `on` only where the model says `code` or nothing | a screen of one's own; `on` for what the model says already |
| "Show the cameras on the room's plan, in the default screens" | the model (`related Cameras on plan`), nothing in the application | an override of the page with `PlanView` |
