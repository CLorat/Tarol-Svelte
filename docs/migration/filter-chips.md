# Step 23: a list's filters as a row of chips (Tarol Atlas, tablets)

`ListScreen` showed each filter as a labelled `Select` in a grid above the table ([step 14](list-screen.md)). On a tablet
in portrait that grid is a block before the first row: Tarol Atlas's systems list (search and six filters) spent 249 px
of the iPad's 1080 on it, the components list 308. Four replacements were built as a prototype in `ListScreen` (branch
`claude/festive-einstein-rora2h`, commit 63784a8) and shot in Tarol Atlas's real lists on an iPad in portrait and
landscape, a phone and a desktop; the measurements and scripts are in Tarol Atlas, `catalogue/docs/filter-layouts/`. The
owner chose the chip row (2026-12-11) and approved the budgets it needs (SV-44). Labels as in the
[philosophy](../architecture/philosophy.md).

The look is decided here, not in Tarol Atlas or the language: `ListScreen` renders the filters for an app's own rows
(Tarol Atlas's catalogue passes `filters`) and for the generated lists (`ScreenList` builds them from the manifest's
`shape.filters` and tabs). The manifest says which filters exist, not how they look, so Tarol-Language does not change
**[verified by reading]** (`ScreenList.svelte`: the filters' labels are the columns' labels).

## What it does

* Below the title row: the search (over `rows`) and then one chip per filter, in a row that scrolls sideways when it is
  longer than the page (on a phone it takes its own line). A chip shows the filter's label; once a value is chosen it
  shows "label: **value**" in the accent colour and its accessible name is "label: value".
* A chip opens a panel on the native `popover` (light dismiss, Escape): on a wide screen below the chip, below 40rem a
  sheet at the bottom of the screen with a backdrop. The panel holds the filter's values as a single-choice menu:
  "All" first, then each value. Choosing closes the panel and returns the focus to the chip.
* Over `rows` each value shows the number of rows it would keep, given the search and the other filters; a value that
  keeps none is disabled (unless it is the chosen one). Over a `list` the backend filters, so there are no numbers.
* Above 8 values a field ("Find a value") narrows them; ArrowDown moves from it into the menu.
* "Clear filters" follows the chips while a filter is set; it sets every filter to "All".
* Keys: Enter or Space opens a chip; the focus goes to the chosen value ("All" when none); arrow keys, Home and End move;
  Enter chooses; Escape closes. Keys inside the panel do not reach a surrounding grid.

## Changes (every public API and behaviour change)

### `@clorat/tarol-components`

* **No public type changes.** `ListFilter`, `ListScreenProps` and the API report are unchanged (`pnpm api:update` wrote
  no diff) **[verified]**. The panel and the menu are internal components (`FilterPanel`, `FilterChoice`), not exported.
* **Behaviour**: `ListScreen` and every generated list (`ScreenList`, ScreenApp's default list) show their filters as
  chips instead of `Select`s, for every app, without a switch. Tests and end-to-end suites that found a filter as a
  `combobox` by its label and called `selectOptions` find a `button` by its label and then a `menuitemradio`.
* **Behaviour**: the search is a search field labelled by its placeholder (`aria-label` "Search") instead of a
  `TextField` with a visible label above it; its role and name are unchanged (`searchbox` "Search").
* **Behaviour over `rows`**: the values of a filter carry the number of rows they keep; values that keep none are
  disabled. The filtering itself is unchanged.
* New CSS classes on the page: `t-list-bar`, `t-list-search`, `t-list-chips`, `t-list-chip`, `t-list-clear`;
  `t-list-filters` is gone.

* **Behaviour, `AppShell` below 40rem (a fix)**: the header's `actions` (an app's own search) take a line of their own
  and shrink to the screen. Before, the header did not wrap: Tarol Atlas's title and "Find" field made a 393 px phone's
  page 521 px wide, so lists, their filters and the sheet were partly off screen (the grid had it too). Owner, 2026-12-11:
  in this PR.

### `@clorat/tarol-design`

* `en`/`de`: `ui.clearFilters` ("Clear filters", "Filter zurücksetzen"), `ui.findValue` ("Find a value", "Wert suchen").
  `ui.any` ("All") is reused for the first entry.

## Room above the first row **[verified]**

The filters' room is the table's top minus the bottom of the list's title row, in CSS px, with two filters set, measured
with Tarol Atlas's `shoot.cjs` against its seeded host with this build in place of preview.23:

| | iPad portrait | iPad landscape | Phone (iPhone 15) | Desktop 1440×900 |
| --- | --- | --- | --- | --- |
| Before: systems / components | 249 / 308 | — | 425 / 600 | 132 / 132 |
| Chips: systems / components | 91 / 91 | 91 / 91 | 91 / 91 | 58 / 91 |

The phone's "before" row was measured in the prototype, which had AppShell's header fix (above); the chips row with this
build before that fix was added (the filters' room does not depend on it, the page's width does). Two taps choose a value (the chip, the value); the grid needed two as well (the select, the option). A third filter
does not add a row.

## Accessibility **[verified]**

* axe-core finds no violation with the panel closed and open, in the component tests (`list-screen.test.ts`) and in Tarol
  Atlas's systems list on desktop and iPad portrait (`a11y.cjs` against this build).
* In Tarol Atlas, on both devices: the focus moves to "All" on open; Escape closes and returns it to the chip; ArrowDown and
  Enter choose ("2 of 8"), the focus returns to the chip, whose name is then "Availability: High".

## Bundle sizes **[verified]**

Measured with the packages' own `size` scripts (Vite + Svelte compiler, production, tarol-design and Svelte external),
2026-12-11:

| Entry | Before (main, 0.1.0-preview.23) | Chips | Budget |
| --- | --- | --- | --- |
| tarol-components `ListScreen` (with DataTable) | 5.94 kB gzip, 5.20 kB brotli | 8.63 / 7.57 kB | 6 / 6 → **9 / 8 kB** (SV-44) |
| tarol-components `ScreenApp` | 26.15 kB gzip, 22.28 kB brotli | 29.08 / 24.52 kB | 26.5 / 22.5 → **29.5 / 25 kB** (SV-44) |
| tarol-components `AppShell` (the phone header) | 2.65 kB gzip | 2.69 kB | 2.75 kB (unchanged) |
| tarol-design `ThemeRoot` (with Toaster, messages de+en) | 3.59 kB gzip | 3.62 kB | 3.6 → **3.7 kB** (SV-44) |

Tried first: the four prototype layouts measured side by side (columns 9.24 kB, sheet 8.25, fold 6.97, chips 8.78 kB gzip
for ListScreen); the chip build keeps only its own code (−0.15 kB against the prototype's chips), six of the prototype's
eight texts were dropped, "All" reuses `ui.any`. The rest is the feature: the panel with its placement and focus
handling, the menu with its keys, the counts and the find field. AppShell's header rule keeps its comment in the doc
comment, not the CSS (Svelte keeps CSS comments in the bundle): 2.75 kB → 2.69 kB, within its budget.

## Tests **[verified]**

* `list-screen.test.ts` (10 tests, 5 new): the chip opens "All" and the values with their counts, choosing filters and
  names the chip, "All" clears; counts follow the search and the other filters and disable a value that keeps none; the
  focus moves into the menu, keys choose, Escape returns the focus; "Clear filters"; the find field above 8 values; a tab
  hides its chip; over a `list` the values have no numbers and the query gets the value. `records.test.ts` and
  `screen-app.test.ts` find the generated lists' filters as chips. `components.test.ts`: AppShell with an app's search on
  a 393 px viewport keeps the page within the screen; red before the fix (`expected 495 to be less than or equal to
  393`), green after. The whole package: 173 tests pass.
* **A test that fails on purpose**: with the search left out of the counts (`matches(r) &&` → `true &&` in `counted`),
  "counts each value among the rows the search and the other filters keep …" fails (`Received element is not disabled`),
  the other 9 pass; restored, all pass.
* **Visual baselines**: the CI `visual` job failed on the 12 images of ListScreen, ScreenApp and ScreenList (the chip
  instead of the select, the rows higher). The new images come from that run's artifact (SV-22); their diffs show only the
  filter row and the rows below it moved.
* **A real bug the tests found**: reopening a chip focused "All" instead of the chosen value: the panel's
  `querySelector('[data-autofocus], input, [aria-checked="true"], button')` returns the first match in document order,
  not the first selector. `FilterPanel` now tries the selectors in order.

## Not in this PR

* **Tarol Atlas** takes the chips up after a release (the owner's step): its end-to-end tests choose filters with
  `getByLabel(…).selectOption(…)` and move to the chip, its screenshots are retaken. Its colours stay.
* Filters of more than one value per filter, and filters in the column headers (the prototype's "columns" layout).

## Skill evaluation checklist (`tarol-components`, `tarol-screens`)

| Task | Expected | Mistake to avoid |
| --- | --- | --- |
| "Add a framework filter to the systems list" | a `ListFilter` with `key`, `label`, `values(row)`; nothing about its look | building chips, a `Select` or a popover by hand around `ListScreen` |
| "Test that choosing Java in the Framework filter shows one row" | `getByRole('button', { name: 'Framework' })`, then `getByRole('menuitemradio', { name: /^JAVA/ })` | `getByRole('combobox', { name: 'Framework' })` / `selectOptions` (not found) |
| "Filter a backend list by status" | `options` on the `ListFilter`, `chosen[key]` in the list's query | expecting row counts over a `list` (the backend filters; there are none) |
| "Hide the lifecycle filter on the Sunset tab" | the tab's `query` fixes `lifecycle`: its chip goes by itself | removing the filter from `filters` per tab |
