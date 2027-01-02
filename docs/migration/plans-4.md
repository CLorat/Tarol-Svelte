# Step 54: several pins of one thing, a further place, and a plan to look at

What an application whose fields are defined at run time couldn't do with the view of a plan ([plans.md](plans.md), [plans-2.md](plans-2.md),
[plans-3.md](plans-3.md)): there a thing can stand at several spots, its places are data like any other, and a drawing can be one that nothing stands on.
Labels as in the [philosophy](../architecture/philosophy.md).

## 1. What was built (every public API and behaviour change)

**`@clorat/tarol-components/plans`**

| New or changed | What |
|---|---|
| `PlanItem.thing` (new) | what tells a thing that has several entries: those with the same are one (§2). Default: its `key` |
| `PlanItem.inside` | may name a `thing`: each of its pins counts what is in it. A `key` works as before |
| `PlanNumbers` | counts things; `sheets` counts pins, and `groups` the rows under a heading of the list, as that counts them; `holds` takes a `thing` too |
| `PlanView`'s `further` (new) | the entry for a further place of a thing: "Another place" in the card and the list (§3) |
| `PlanView`'s `items` | may be left out: a plan to look at (§5) |
| `PlanPlacing`'s `start` (new) | where the cross begins for an entry without a place, as close as `zoom` says. `PlanView` sets it for a further place |
| `PlanPlacing`'s `takeOff` | `true` or `false` as before, **or a function** of the entry, so that it is right after "Next" too |
| `PlanPlacing`, an entry that goes | is kept without a place until it is closed, and if nobody took it off here, that is said (§4) |
| `placeToDo`, `placeOn` | a thing that is in the list once for each of its plans has the place if one of them has it (§6) |
| `PlanThumbnail`, `PlanThumbnailProps` (new) | the small picture of a whole sheet that opens it (§5) |
| `SendingSheet`, `SendSheetPicture` (new), `PlanSheetsFieldProps.upload`, `ScreenPlans.upload` | `how.small` says which picture is the small one (§7). `SendingSheet` is in the main entry too |
| `plansEn`, `plansDe` | new: `plan.further`, `plan.furtherRows`, `plan.pinOf`, `plan.pinsOf`, `plan.pinsPart`, `plan.tooManyPins`, `plan.anotherPlace`, `plan.anotherPlaceNamed` |
| `sheetsEn`, `sheetsDe` | new: `File.Busy` |

**What an application has to do.** Nothing. One that gives one entry for each thing sees no other word and no other number **[verified]**: the tests of the view and the
numbers are the ones from before, and pass. What it can meet:

* **Several entries for one thing, as the skill said before ("two items with two keys")**, are still counted as several until they have the same `thing`.
* **`PlanPlacing` whose entry is taken out of `items`** said "The entry you were looking for is not among these." It goes on with the entry, without a place. Who wants it to close
  does that.
* **While `items` are read again, give those from before.** An empty list says that all have gone: `PlanView` loses the entry that is shown, as before, and `PlanPlacing` says for that moment that somebody else took its entry off.
* **With `further`, the `key` of the entry it gives is the one that the place has in `items` once it is saved.** If the server makes the ids, the application keeps which of them is which `key`. Under another key the place is drawn twice,
  and "Undo" goes to one that nobody knows. A `key` that an entry with a place has already is an error, as two entries with one key are: that place would be moved.
* **`PlanView` after placing** puts the focus on the line above if the entry and its thing are gone. It lost the focus.
* **An entry that is shown (`at`) and then goes**, while another one of its thing is there: `at` becomes that one, the one on the sheet in view if there is one. Only the card changes: neither the sheet nor the page moves.
  Without another one it is said as before.
* **Types.** `PlanViewProps.items` can be `undefined`: who reads it from the props type asks first. `how` has one member more, so an `upload` that somebody calls themselves with the type of the field needs
  `small`. One that is given changes nothing: a `SendPicture` still fits. The second parameter of `placeOn` may have its `plan`.
* **An upload that the server refuses with 503** has "Try again", where it had only "Leave it out".

## 2. One thing with several pins

The rule is one: **things are counted where somebody asks how many there are, pins where somebody counts what they see.**

| Where | Counts |
|---|---|
| The line above, the switches, "Without a place", the states, "2 in here", "3 are not placed yet", "Do the entries still fit?" | things |
| A sheet's button, the sheet's name for a screen reader, a heading of the list, a bubble, the most that is drawn | pins, and they are called so ("The ground floor: 4 pins") as soon as a thing has several here |
| The line adds what is between the two | "6 entries, 3 further pins"; with a switch on "2 of 6 shown, 2 further pins: Overdue"; "4 more in the list" if an entry of a thing is listed without a pin |

* Each pin says which one it is, by itself: "Camera 1, pin 2 of 3, Camera, Overdue", also in the list, the card, the bubble's list, the print and "Same spot as". The order is that of `items`, whatever the switches hide.
* `inside: '<thing>'`: every pin of a room says "2 in here", and the line counts them once. All its pins are marked when something in it is shown, and nobody is taken to another sheet if one of them is on this one. In one bubble two pins of a room
  count what is in it once.
* **Without a place** is a thing of which no entry has one. A thing with two pins and one place that was lost is in the list under "No longer on the plan", and not behind that switch.
* A room that only holds others (`holder`) can have several pins too, and is in no number, as before.
* `numbers.holds` by the thing or by a pin. Two pins of a room in one bubble that hold different things, each with a number from outside: nobody has said how many those are together, so "at least" stands there.
* One thing has one kind and one state. Where its entries have different ones it is counted in each.

## 3. Another place

```svelte
<PlanView … further={(item) => (mayAdd(item) ? { key: newId(), thing: item.thing ?? item.key, name: item.name, kind: item.kind } : undefined)} {onplace} />
```

It is asked for every entry that has a place, and again when somebody presses the button; the entry of that answer is the one that `onplace` gets. An entry without a place has "Place", which gives its
thing the first one. `mayPlace` isn't asked: who may not move a place may still add one, and that is for `further` to say. The application's own buttons (`card`) stand beside it as before.

Placing stands in the view as for "Move". It begins on the sheet that somebody was looking at, with the middle of what they saw under the cross and as many times as large; who places something without a place
still begins with the whole sheet. "Cancel" and "Undo" lead back to the entry it came from, with the focus on "Another place".

Who chose the entry in the list has its own pin in the middle, and so under the cross. A second pin there would be one bubble with the first that never parts. So as long as the cross is where it began, and
that is no further from a pin of the same thing than pins are apart, "Camera 1 stands here already. Choose another spot for the further one." stands there, and "Put it here" and Enter wait. A tap counts at once, as everywhere.

## 4. An entry that goes while it is placed

A place that is taken off is no entry any more where places are entries. `PlanPlacing` keeps the one that is being placed, at its old place among the others and without a spot, until it is closed or goes on to the next one.
So "Camera 1 is taken off." stays, "Undo" gives `onplace` the same entry with its old place, "Put it here" works, and it isn't taken for somebody else's change. What somebody else does to the spot that was saved is still
said. If somebody else took the entry off while it is being moved, that is said at once: "Somebody else has taken Camera 1 off in the meantime. The spot is kept, so you can put it there again." So putting it again is a decision; the same is said of an entry
that stays in `items` and has lost its place. It isn't counted among those without a place, for the application no longer says so, and "Next" never offers another entry of the same thing.

## 5. A plan to look at, and its small picture

Without `items` a `PlanView` has its sheets, their buttons, the zoom, "Large", "Print" and the `note`; no line, no list, no switch, no number, and no word of entries, also not for a screen reader. Every sheet is printed, where a plan
with entries prints those with something on them. `items={[]}` is still a plan on which nothing stands yet, and says so.

`PlanThumbnail` shows a whole sheet, in its form (at most four times as wide as high, or twice as high as wide), with its name below it, `plan` before that. `href` makes it a link, `onopen` a button, both named "Open Building 2, Ground floor"; without either it is a picture with a name. It loads the
small picture, when it is seen; below a component that calls `sharePlanPictures()` it shares that with the plan, the cutouts and others of the same sheet. One that can't be had says so beside the link, with "Try again".

## 6. A thing with several plans

A building can have a drawing of its rooms and one of its network, and is in `plans` once for each. `placeToDo` asked the first one only, and a place on the second was `Place.SheetGone`. It asks all of them; if none has the place, it
says the most that can be said: `Place.OffSheet`, then `Place.SheetGone`, then `Place.NotHere` with the kind, then `Place.NotHere`. `placeOn` says "on another plan" for a place on the other one if `here` has the plan that is shown.

`PlaceCheck.ToDo` of Tarol.Plans does the same, in a pull request of its own; the seven new samples in `test/corpus/plans/place.json` are in both repositories, byte for byte. Neither needs the other one to be released first.

## 7. Uploads

* **Busy.** Tarol.Files answers `File.Busy`, 503 and `Retry-After` when it receives too many files at once. The field took every `File.…` for a fault of the file. It says "The server is receiving many files just now. Try again in a few
  seconds." with "Try again". An error with `status: 503` and no code is taken for the same. The seconds of `Retry-After` aren't shown, nor waited for.
* **Again** sends only what isn't there yet: not the drawing if only the small picture was refused.
* **Small.** `upload(blob, { name, small, signal, progress })`: with `small` an application can send the picture to a route that takes 1 MB, or say it to the server, which then refuses a larger one before the plan is saved. `File.TooLarge` for that one
  reads "The small picture is too large. Choose the drawing again." The field itself makes it no larger than 1 MB.

## 8. Sizes **[verified]**

`eng/bundle-svelte.mjs`, gzip. In `@clorat/tarol-components`; no other package changed.

| Bundle | Before | Now | Budget before | Budget now |
|---|---|---|---|---|
| `PlanView` | 25.68 kB | 27.22 kB | 25.7 | 27.3 (brotli 22.69 → 24.0, 22.7 → 24.1) |
| `PlanCutout` | 6.43 | 6.63 | 6.5 | 6.7 |
| `PlanThumbnail` | | 5.84 | | 5.9 |
| `PlanPlacing`, loaded by `PlanView` | 9.57 | 10.40 | 9.6 | 10.5 |
| `PlanPlacing` alone | 15.69 | 16.89 | 15.7 | 17 |
| `PlanSheetsField`, all of it | 22.18 | 22.68 | 22.2 | 22.8 |
| `PlanSheetsField` before it is shown | 3.51 | 3.71 | 3.6 | 3.8 |
| what a detail with something on its plan loads | 31.96 | 33.54 | 32 | 33.6 |

`ScreenApp` (44.0), `CommandForm` (13.0) and the rest stay within theirs. The budgets wait for the owner (SV-74).

## 9. Tests **[verified]**

In Chromium, against data and functions of the tests themselves.

* `test/plan-things.svelte.test.ts` (21): the line, the switches, the list and the bubbles add up; which pin it is, in the pin, the list, the card and on paper; a room with several pins; a holder; a lost place; numbers from outside; too many pins, on paper too; an entry in two states with numbers from outside; the shown pin that goes, with others on two sheets, and on a phone; 360 px in German with axe, light
  and dark.
* `test/plan-further.svelte.test.ts` (26): where "Another place" is and where not, where placing begins, back to where one was, not on its own pin, under a key that has a place, undone and put again, refused, not read yet; an entry that goes by taking it off and by somebody else; `takeOff` as a function; 360 px in German with axe, light and dark.
* `test/plan-only.svelte.test.ts` (15): no word of entries, by keys, the whole window, all sheets on paper; the small picture as a link, a button and neither, fetched once and only when it is seen, missing and tried again; 360 px in German with axe, light and dark.
* `test/plan-stored.test.ts`: the seven samples of a thing with two plans, three of which failed on the code before, and `placeOn`. `test/plan-sheets.svelte.test.ts`: busy, which picture is the small one, only that again, and too large.
* `test/plan-placing.svelte.test.ts`: the one test that had an entry go was changed, as §1 says. `test/plan.test.ts`: a row has several holders.
* The catalogue has a page for `PlanThumbnail` with a plan to look at: axe and no shift of the layout, light and dark, and its four pictures for the comparison. The 16 pictures of the other pages about plans are the same as before.

Twenty-five deliberate mistakes in the code, one at a time, each fail at least one of these tests; three of them only after a test was added or corrected for it.

Looked at in screenshots: the card with "Another place" and placing a further pin, at 1,100 px in English, light, and at 360 px in German, dark, also with the cross on the thing's own pin and after somebody else took a pin off; the page of `PlanThumbnail`, light and dark.

A review by somebody else tried other things. What it found has a test that failed on the code before: the cross on the thing's own pin, a pin that somebody else took off, the sheet that turned by itself, a key that has a place, and a false
"Only 3 of 40 entries are here" where a thing has two states. Seven mistakes it made on purpose were noticed by no test; each has one now, and with those in what was changed they are twenty-one more that are noticed.

## 10. Limits

* A server that gives the new place an id of its own isn't noticed by the view: the application says which `key` it is (§1).
* "Pin 1 of 2" counts the pins on the plan that is shown, over all its sheets, and of the entries that are given: where an application sends only some, it is the number of those.
* A new place appears in the view once the application gives it. Who presses "Done" before that is back at the entry it came from.
* `further` is asked for every row of the list that is open and for the card: it should answer from what is there.
* A plan to look at is printed from the small pictures where functions fetch them, as every plan is.
* The seconds of `Retry-After` aren't used.
* No screen reader and no real phone has seen it, and no running server: busy, refused and read again are made by the tests.

Suppressions: none. Lint configuration: unchanged.

## 11. Checklist for the skills (`tarol-plans`, `tarol-plans-edit`)

| Task | Expected | Mistakes to avoid |
|---|---|---|
| "This camera looks at two gates; show it at both" | two entries with two keys and one `thing` | one `key` for both (an error); two entries without `thing`; a number behind the name |
| "The server room spans two floors; what is in it?" | `inside: '<thing of the room>'` | the same camera given twice, once for each floor |
| "Let people add a second place" | `further`, and `onplace` saves an entry whose key it doesn't know as a new place | a button of one's own that opens `PlanPlacing` in a dialog; a place saved before somebody has put it somewhere; the key of the entry itself; the new place given back under another id |
| "Show the wiring scheme in the same way" | `PlanView` without `items` | `items={[]}`; an `<img>` with a zoom of one's own |
| "A row of the building's drawings that open" | `PlanThumbnail` with `href` or `onopen` | the large pictures as thumbnails; `PlanCutout` with a made-up place |
| "The building has a plan of its rooms and one of its network" | it is in `plans` twice, and `here` has the plan that is shown | one `PlanSheets` made of both |
