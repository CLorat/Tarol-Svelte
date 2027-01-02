# Step 53: pictures that are fetched, and numbers from outside

Three things an application with many drawings and many entries couldn't do with the view of a plan ([plans.md](plans.md), [plans-2.md](plans-2.md)).
Labels as in the [philosophy](../architecture/philosophy.md).

## 1. What was built (every public API and behaviour change)

**`@clorat/tarol-components/plans`**

| New or changed | What |
|---|---|
| `FetchPicture` (new) | `(signal: AbortSignal) => Promise<Blob \| string>`: fetches a picture, or asks for an address that works by itself for a while. It throws if there is none |
| `PlanSheet.src`, `PlanSheet.small` | an address as before, **or a `FetchPicture`**. `PlanView`, `PlanCutout`, `PlanPlacing` and the print take both |
| `PlanSheet.file` (new) | what tells the pictures apart where they are functions: an application makes new functions whenever it reads again. Without it, another function is another picture |
| `sheetsOf(plan, picture)` | `picture` may give functions; then it sets `file`. With addresses it gives what it gave, and `src` and `small` stay a `string` in its type |
| `sharePlanPictures()` (new) | called while a component is made: the plans and cutouts below it share what functions fetch |
| `PlanSheetsFieldProps.picture`, `ScreenPlans.picture` | may give a function too; an address or a promise of one works as before |
| `PlanItem.holder` (new) | an entry that only holds others (§3) |
| `PlanNumbers` (new), `PlanView`'s `numbers` (new) | how many there are (§4) |
| `PlanPlacing`'s `more` (new) | there are more entries than these: "40+ are not placed yet". `PlanView` sets it |
| `plansEn`, `plansDe` | `plan.coarse`, `plan.sheetPart`, `plan.part`, `plan.notListed`, `plan.notAll`, `plan.pins`, `plan.holder` are new; `plan.again` has moved here from `sheetsEn` and `sheetsDe` |

**What an application meets**

* **Types.** Code that reads `src` or `small` of a `PlanSheet` as a `string` has to ask `typeof … === 'string'` first. Who only gives sheets changes nothing. An application that
  took `plan.again` from `sheetsEn` takes it from `plansEn`; one that overrides the id in its messages changes nothing.
* **A picture that can't be had** says "The picture of this sheet can't be shown." with a button "Try again", also where it has an address. It said only the words, and a cutout nothing at all.
  New: if only the large one is missing, "Only the small picture of this sheet can be shown." The words stand below the sheet, where they cover no pin; before they stood on it.
* **The default screens** ask for a picture's address when it is seen. They asked for all of them, large and small, before the plan or the field stood there. `picture(id, sheets)` is called
  less often and later, and the address is kept while the page shows it; one that ran out is asked for again.
* **A detail whose pictures can't be had** still shows its plan, with the pins, the list and "Try again". It went back to the tables. It still does where there is no sheet, and where a
  list can't be read or isn't allowed.
* **The default screens print the small picture** of a sheet, which has 1,600 px on its longer side, and the large one only if the small one can't be had or somebody has zoomed in. They printed
  the large one. What `plans.picture` gives counts as fetched there, an address too.
* **Small pictures in lists** (the sheets in a form and on a detail) are fetched when they come into view.
* **A bubble** counts only entries that are shown. Three rooms that the switches hide and whose things are shown were "3 entries close together"; they are "3 pins close together, 7 in here".

## 2. Pictures that a function fetches

An `<img>` can't say who is signed in. What a function gets is drawn from the browser's memory:

| What | How |
|---|---|
| When | a button's picture, a cutout's and one in a list once it is in view; of the sheet that is shown the small one; the large one when somebody wants more of it than the small one has, the rule that addresses have had |
| Once | everything in one view (the buttons, the sheet, placing, the print, the question about a new drawing) shares what was fetched. A cutout is a view of its own: where a page has several of one sheet, the component around them calls `sharePlanPictures()` |
| Ended | the `signal` fires when nothing shows the picture any more before it has come: another sheet, another page |
| Kept | object URLs are made and revoked here. Who comes back to a sheet has it at once: at most 32 MiB are kept with those in view, what was looked at longest ago goes first. Everything is revoked when the view goes |
| An address that works for a while | may be the function's answer. If it doesn't work any more when the picture is shown again, a new one is asked for, without a word |
| On its way | "The picture is loading.", after half a second, and the pins are where they will be: the sheet has its size from `width` and `height` |
| It can't be had | the words and "Try again". The button says that it is at work, keeps the focus if it fails again, and gives it to the plan if it doesn't; the same where the small one is there and the large one is tried again. Turning to the sheet again asks again too. What something else has fetched meanwhile, e.g. the print, is drawn and the words go |
| Refused or offline | the same words, also for an empty address: an `<img>` doesn't say which, and a function that knows can say more on the page around it |
| On paper | the small one, and the large one only where somebody has fetched it by zooming in, or where the small one can't be had: 1,600 px are 240 dots an inch on A4 and ten large drawings are 100 MB. Addresses print as before. The print waits for them, at most 5 s as before |

A function of another file (or, without `file`, another function) is another picture: the one before is taken away at once and "The picture is loading." is said, so an old drawing never stands under new
pins. Another **address** isn't: it may be the same file signed anew, so the picture before stays until that one is there, as it did.

## 3. An entry that only holds others

An application that filters for itself leaves a room out whose cameras are still shown. Without the room they have no pin; with it, the plan counted it. `holder: true` gives it its pin and nothing
else: "Server room, Only here for what is in it, 2 in here, 1 Overdue". It is in no number, no switch, no group of the list, and not among those without a place. Its pin goes with the last
thing in it that is shown.

## 4. Numbers from outside

`numbers={{ total, filter, kinds, states, without, sheets, groups, holds }}`, where an application sends the first thousand of 4,300:

| What | How |
|---|---|
| The line and the warning | "1,000 of 4,300 shown"; "Only 1,000 of 4,300 entries are here. Choose fewer with the switches above." |
| Switches | say how many there are, also of a kind none of which was sent |
| Sheets, groups, the sheet's name for a screen reader | "40 of 2,000": what is drawn and what there is. A group of which nothing was sent is there, and says how many aren't listed |
| A pin of something that holds others | says how many there are; their states only as "2+", for those aren't counted from outside. A room keeps its pin if none of its things was sent |
| The switches are others than `filter` | the numbers below `total` are ignored until the application gives those for the new ones, and "at least" stands there: "40+" |
| A number is missing, or less than what is drawn | the same: "40+". So what is said never is less than what is seen |
| The switches keep only what was sent | no plus and no warning, although more belongs here |
| `total` is less than what is given | it is ignored, and `more` counts |
| `total` is what is given | everything is here, whatever `more` says |

An application that reads again when `filter` changes gives the new entries and numbers together, with `filter` as it was asked.

## 5. Sizes **[verified]**

`eng/bundle-svelte.mjs`, gzip. In `@clorat/tarol-components`; no other package changed.

| Bundle | Before | Now | Budget before | Budget now |
|---|---|---|---|---|
| `PlanView` | 22.23 kB | 25.68 kB | 22.3 | 25.7 (brotli 19.61 → 22.69, 19.7 → 22.7) |
| `PlanCutout` | 4.07 | 6.43 | 4.1 | 6.5 |
| `PlanPlacing`, loaded by `PlanView` | 9.46 | 9.57 | 9.5 | 9.6 |
| `PlanPlacing` alone | 13.52 | 15.69 | 13.6 | 15.7 |
| `PlanSheetsField`, all of it | 19.22 | 22.18 | 19.4 | 22.2 |
| `PlanSheetsField` before it is shown | 3.29 | 3.51 | 3.4 | 3.6 |
| what a detail with something on its plan loads | 28.60 | 31.94 | 28.7 | 32 |
| `ScreenApp` | 43.67 | 43.99 | 43.8 | 44.1 (brotli 36.78 → 37.09, 36.9 → 37.2) |

`CommandForm` (13.0 kB) and the rest stay within theirs. About 1.25 kB is what fetches, shares and gives back the pictures, 0.9 the words with "Try again", their button and when they go, 0.7 the new words in two
languages, 0.5 the numbers and holders. `ScreenApp` pays only for words. `SheetPicture` is a file of its own that only a plan loads, and isn't measured with it. The budgets wait for the
owner (SV-73).

## 6. Tests **[verified]**

In Chromium, against functions of the test itself: no server was asked, and a refusal and a lost connection are errors that such a function throws.

* `test/plan-pictures.svelte.test.ts` (37): which pictures are asked for and when, sharing, the end of a request, what is revoked and what is kept, also beyond 32 MiB while it is shown, an address
  that runs out, another drawing, "Try again" and the focus where somebody looks and where somebody places, that the words cover no pin at 360 and at 1,100 px, the cutouts, the print, and 360 px
  in German with axe, light and dark.
* `test/plan-numbers.svelte.test.ts` (15): holders and numbers, that they never say less than is drawn, and 360 px in German with axe, light and dark.
* `test/plan-screens.test.ts`: `plans.picture` of `ScreenApp` is told when somebody leaves the page; a form that moves a place shows the picture that is there. `test/plan-sheets.svelte.test.ts`:
  "Try again" beside a new drawing. `test/plan-stored.test.ts`: the types of `sheetsOf`. `test/plan.test.ts`: the same switches in any order.
* `plan-model`, `plan-screens`, `plan-sheets` and `plan-view` were changed where the behaviour did (§1): a plan without its pictures stands, and pictures are asked for when they are seen.

Deliberate mistakes in the code, one at a time, each fail at least one of these tests: 25 when it was built, 20 more after the review, among them those that no test had noticed.

Looked at in screenshots: only the small picture there, at 360 px, in a window 340 px high, at 1,100 px and while placing, each light or dark; a missing picture and the numbers on a phone, light
and dark; a missing picture of a cutout, dark; a picture on its way, dark. The sheets in a form and on a detail were not looked at with a missing picture; the tests check their words, and in the
form the button.

## 7. Limits

* Files in memory are counted by their size as files. A decoded picture takes more, and the browser decides about that, as with an address.
* On a narrow screen the words stand below the card of an entry while one is open.
* Each `PlanCutout` fetches for itself unless something around it calls `sharePlanPictures()`.
* On paper a sheet that is fetched has 1,600 px unless somebody has zoomed in or the small one is missing.
* The states of what is in a pin, and who is missing, aren't given from outside.
* No screen reader and no real phone has seen it.

Suppressions: none. Lint configuration: unchanged.

## 8. Checklist for the skills (`tarol-plans`, `tarol-plans-edit`)

| Task | Expected | Mistakes to avoid |
|---|---|---|
| "Our files need the token" | `sheetsOf(plan, (id) => async (signal) => …)` with `client.run({ …, file: true }, { signal })`, and it throws a refusal | all blobs fetched before the plan is shown; `URL.createObjectURL` of one's own; the error swallowed |
| "A page with a cutout for each of 20 cameras, with files that need the token" | `sharePlanPictures()` in the component around them | a cache of blobs of one's own; the call in the app's outermost component, where pictures outlive who was signed in |
| "The page filters by text; cameras in a room that doesn't match have no pin" | the room with `holder: true` | the room as an entry, which is then counted; the cameras with the room's place |
| "We send 1,000 of 4,300; show the real numbers" | `numbers` with the `filter` they were counted with, read again when `filter` changes | `numbers` without `filter`; numbers of one's own beside the plan; `narrowed` for what wasn't sent |
