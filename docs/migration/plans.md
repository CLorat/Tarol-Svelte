# Step 50: things on a picture

Applications need to show **where** something is: cameras on a floor plan, a dent on the drawing of a vehicle, pumps on a diagram. That
is a picture and two numbers, but by hand it becomes an image with absolutely placed dots: no keyboard, nothing for a screen reader, a pile
of dots where things stand close together, and no word about what isn't placed. `PlanView` is that view once, on plain data. Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. What was built (every public API)

New entry `@clorat/tarol-components/plans`. Nothing of the other entry changed.

* **`PlanView`** (`PlanViewProps`): `label`, `sheets`, `items`, and optional `kinds`, `states`, `filter`, `sheet`, `at` (these three bindable),
  `narrowed`, `more`, `note`, `onopen`, `onspot`, `spotLabel`, `symbol` and `card` (snippets).
* **`PlanCutout`** (`PlanCutoutProps`): `name`, `sheet`, `place`, and optional `plan`, `kind`, `tone`, `href`, `onopen`, `zoom`.
* Types: `PlanSheet`, `PlanItem`, `PlanPlace`, `PlanKind`, `PlanState`, `PlanTone`, `PlanFilter`, `PlanNarrowed`.
* `plansEn`, `plansDe`: the words. They count without being passed; the application's own messages (`plan.<id>`) come first.

| What | How |
|---|---|
| A spot | `{ sheet, x, y }`, 10,000 = the width of the sheet, the same unit across and down. So it holds for the small and the large picture and for paper |
| The list | everything that belongs to the plan, once: by sheet, in something that stands on this plan, on another plan, not placed yet, no longer on the plan. The numbers add up to the total. What has no place of its own says so in every group and is one more switch |
| A spot that doesn't count | its sheet isn't there, it is beside the picture, or the application says so (`gone`): in the list with that reason, never drawn |
| The filter | the legend's entries are switches, each with the number it keeps together with the other row. The line above always says "9 of 200 shown: Overdue" and "Show all". A key that nothing here has, e.g. from an old link, counts too and goes by its key |
| Not everything read (`more`) | every number is "at least" and has a plus: "Cameras 40+" |
| Something that holds others | its pin counts those that fit, with the colour of the worst; dashed if it doesn't fit itself, also on paper. A bubble with it in says so too |
| Close together | pins that would touch (34 px, 46 for a finger) are one bubble with their number. It zooms in until they part; what stands on the very same spot is listed |
| Colour | only for a state, and every one but `muted` has a sign too (cross, exclamation mark, dot, tick) |
| Pictures | the small one until somebody zooms in |
| Moving | drag, two fingers (they also move), Ctrl and wheel at the pointer, buttons, keys. The wheel alone scrolls the page, and so does one finger on the whole sheet. "Large" fills the window, where the wheel zooms too |
| Keys | the list comes first, behind "Skip the list"; an entry with the focus marks its pin. All pins are one Tab stop, the arrows go to the nearest, Page Up and Page Down through all of them in the order of the list, Enter opens, Space shows the card, +, − and 0 zoom, Escape leaves. "Skip the plan" stands before them |
| The card | never over the spot it is about: in the other half of a wide view, below one narrower than 700 px. Below it, it is scrolled into the window together with the plan. It names the sheet |
| A phone, large letters | "Large" gives the window to the sheet: the switches and the list are left out, the line still says what is hidden, with "Show all"; in a low window the sheets and buttons stand beside it. The open list is at most half the window high. 44 px for a finger |
| `at` | another sheet if need be, zoomed in, marked, with its card, also if a switch would hide it (said in the card). One that isn't there is said |
| `onspot` | a tap on an empty spot, or a cross that the arrows move (Shift: finer); said once it rests, with what is near it (a tenth of the sheet's width at most). Nothing happens before the button or Enter |
| Print | one page per sheet with numbers instead of pins, what each is, then the lists without a spot; on **every** page the name, the day, the filter and the `note`. It waits five seconds for the pictures, then takes what is there. The browser's own print has the whole sheet with all its pins |
| Many | at most 1,000 pins on a sheet, then a sentence says so; what is out of view isn't in the page |

## 2. Where it belongs **[verified]**

`eng/bundle-svelte.mjs` (compiled, with CSS, without svelte and `@clorat`), gzip / brotli:

| Bundle | Size | Budget |
|---|---|---|
| `PlanView` | 20,319 / 17,798 B | 20.6 / 18 kB |
| `PlanCutout` | 3,907 / 3,425 B | 4 kB |

What `PlanView` is made of, by leaving one part out: the words in two languages 1.3 kB, the styles 1.9, the list 1.4, the printing 1.7 (measured at 18.3 kB,
before section 5's corrections added 2 kB).

An application that doesn't import it pays nothing in each of the three places it could be: with `PlanView` exported from the main entry
too, `DataTable` and `ScreenApp` had not a byte of it. So the size doesn't decide, and the rest does:

* **not the main entry**: its words belong to it alone (elsewhere they stand in `tarol-design`, for everybody), and its API has a report of its own;
* **not a package**: one more name to install and to release, for two components;
* **so an entry of `tarol-components`.** It imports only `tarol-design`; the tarball grows with it, 121 kB of files unpacked.

## 3. Time **[verified]**

Chromium on the build machine, which was busy, minimum of 9, with layout:

| | 100 things | 1,000 things | 1,000 that hold 4,000 more |
|---|---|---|---|
| draw the view | 18 ms | 31 ms | 49 ms |
| press a switch | 5 ms | 20 ms | 23 ms |

1,000 things evenly spread are 178 pins and bubbles on a desktop. On a phone it is **[unverified]**.

## 4. Decisions

* **A list that says the same, not a hidden text for a screen reader.** It is what most people use on a phone, and one thing that is tested.
* **The sheet stays when a switch leaves nothing on it**: it says so, and the buttons of the sheets show where something is. The plan only
  *opens* on the first sheet with something to show.
* **A click shows the card, Enter follows the link.** A pin is a link (middle click, "open in a new tab" work); a screen reader's click follows it.
* **Letters and numbers in a pin are drawn by the style.** As text they would be a visible label that the pin's name doesn't contain (axe
  `label-content-name-mismatch`, WCAG 2.5.3).
* **Pins keep the order of the entries in the page.** One that is marked moved to the end of them at first, and lost the focus by it.
* **The height follows the highest sheet**, at most 65vh (`--t-plan-height` sets another): at 360 px a wide drawing otherwise stood in an empty column.
* **No animation**, so there is nothing to reduce.
* **`popover` for the whole window**: above everything without moving the element, so nothing in it starts anew. It ends when the focus leaves it.

Suppressions, each with its reason beside it in `PlanView.svelte`: `a11y_no_noninteractive_element_interactions` (the section hears Escape for all
of it; the sheet hears drags and keys that buttons and pins offer too), `a11y_no_noninteractive_tabindex` (the sheet can have the focus when it
has no pin; the cross is an `application`).

## 5. Tests **[verified]**

* `test/plan.test.ts` (13): the groups with a circle and a chain, the edges of a picture, a key or a sheet given twice, the filter, a thousand
  random spots (none lost, no two results closer than they may be), the nearest in a direction, zoom at a pointer and its limits, the same ids
  and placeholders in both languages.
* `test/plan-view.svelte.test.ts` (63, Chromium): the table above, axe in light, dark and German, at 1,100 and 360 px, in the whole window;
  spots in a page from right to left; nothing left behind when it goes.
* `apps/docs/e2e/catalogue.spec.ts`: a real mouse that leaves the view while it drags, the printed PDF has three pages upright and sideways, the
  browser's own print has every pin, and a phone with a real finger: a spot is tapped, seen and tapped again.

Two reviews then used it with 204 things on four floors and with a vehicle, and tried to break it. What they found and what came of it:

| Found | Now |
|---|---|
| the card covered the spot, and the pin somebody asked for | beside it or below the view |
| on a phone no word of the sheet, its button out of sight, "Large" smaller than the page | said in the card, scrolled to, and the window is for the sheet |
| a filter with an unknown key hid everything and said "4 entries" | counted, named, with "Show all" |
| numbers that were wrong with `more` | "40+" |
| the list went past the entry when the group above it closed | it looks again when the sheet has turned |
| a red bubble whose name didn't say why | it counts what stands in its entries |
| sideways on paper a name without its drawing; no mark for a room that holds what is shown; only the first page with the day and the filter; "Print" waited for ever for a picture | each fixed, seen in the PDF |
| the focus was lost by "Show all", and when a pin went into a bubble by the wheel or another size of the view | it stays at the line, and goes along with the pin |
| a finger that was lifted unheard made the next one zoom | the first finger starts anew |
| a hundred Tab stops before the plan; one pin no arrow led to | "Skip the list", Page Up and Page Down |
| a list of 3,400 px above the plan on a phone; buttons of 32 px; long words wider than a phone; "Near" something at the other end; a lower picture out of sight; time that grew with holders times entries | each fixed |

An address (`href`, `plan`, `above.href`) becomes a link as it is, as in the other components: an application that lets people type one checks it. The
skill and the types say so.

46 deliberate mistakes in the final code, one at a time, each fail at least one test: 43 the tests of the components, among them the fifteen that
went unnoticed before, and 3 the catalogue's (the height of a sheet on paper, the browser's own print, the size for a finger).

**Not tried:** a screen reader (it needs a person), a real phone, other browsers than Chromium, a picture of 24 million pixels.

## 6. Not done

Putting a thing on the plan, moving it and uploading sheets came with step 51 ([plans-2.md](plans-2.md)). Not done: areas, layers, drawing on a sheet, PDF. Loading the printing only when somebody prints
(SV-69).

## 7. Checklist for the skill

| Task | Expected | Mistakes to avoid |
|---|---|---|
| "Show our cameras on the floor plan, the overdue ones first" | `PlanView`, all cameras in `items`, `states` with a `tone`, `filter={{ states: ['due'] }}` | a map library; only the placed ones; a colour per kind |
| "A link in a mail that opens the plan at one camera" | `bind:at`, `bind:sheet`, `bind:filter` in the address | scrolling or zooming by hand |
| "On the camera's page, show where it is" | `PlanCutout` with `href` | a second `PlanView` |
| "Report damage where it is on the drawing" | `onspot` for who may, a form with `sheet`, `x`, `y` | saving in `onspot`; a click handler on the image |
| "The cameras in the server room don't show" | `inside: '<key of the room>'`, `placed` if they have a place on the room's plan | a spot invented for them |
| "The server filters by site" | `narrowed` | a second line of text with other numbers |
