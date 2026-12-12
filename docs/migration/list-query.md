# Step 24: several values per filter, a query bar, ListScreen's row rule (Tarol Atlas 25, 26, 29)

Tarol Atlas asked for three things its catalogue needs for its milestone M3 (upstream suggestions 25, 26 and 29 in Tarol
Atlas's `docs/upstream-suggestions.md`): to choose several values of a filter (all databases *and* file shares), to type
the filters and the search into one field, and to keep the same rows as the list elsewhere (its map shows the systems the
list keeps; it copied ListScreen's rule to do so). All three live in `ListScreen` and are built here, where the list's
look and rule are decided. The owner asked for them to be built and released (2026-12-11). Labels as in the
[philosophy](../architecture/philosophy.md).

## What it does

* **Several values (`ListFilter.multiple`)**: the chip's menu has a checkbox per value (`menuitemcheckbox`) and stays open
  while values are checked; "All" clears them and closes it. A row with *any* chosen value is kept (OR within the filter,
  AND across filters, as a tab's set of values already did). The chip says "label: first +n". Its value in `chosen` is an
  array; unchecking the last value sets `null`.
* **The query bar (`ListQuery`, new)**: one field that reads `kind:database,file-share c:very-high "nightly import" erp`.
  A term `name:value,value` sets a filter: the name is the filter's key or label, a value its value or text, with case
  and everything but letters and digits ignored (`Very high` = `very-high` = `VeryHigh`); double quotes keep words
  together; every other word is the search. It is bound to the same `chosen` and `search` as the chips: typing changes
  the chips and the rows, a chip rewrites the text (filters in their order, values as their text in lower case with
  dashes, the search last). It completes a filter's name, and after `name:` (and after each comma) the values not yet
  taken, as an ARIA combobox: arrows move, Enter or Tab takes, Escape closes. What it cannot read (an unknown filter or
  value, several values for a filter that takes one) is named under the field (`role="status"`, the field
  `aria-invalid`) and changes nothing. ListScreen renders it through a new `query` snippet in place of its search field.
* **The row rule (`listRows`, new)**: `listRows(rows, columns, filters, { chosen, search, tab }, tabs)` keeps the rows
  ListScreen shows over `rows`, unsorted; ListScreen uses it (with `rowChosen`, `rowMatches`, `tabRows`, `tabValues`,
  `chosenValues`, `filterChoices`), so the two cannot drift apart.

## Changes (every public API and behaviour change)

### `@clorat/tarol-components`

* **`ListFilter.multiple?: boolean`** (new). **`ListScreenProps.chosen`** is now
  `Readonly<Record<string, ChosenValue>>` with `ChosenValue = string | readonly string[] | null` (was `string | null`):
  code that reads `chosen[key]` as a string must handle an array; a `$state<Record<string, string | null>>` bound to it
  still type-checks only where it is read, so bind a `Record<string, ChosenValue>`. Without `multiple` the values are
  strings as before **[verified]**: the existing tests pass unchanged.
* **`ListScreenProps.query?: Snippet`** (new): replaces the search field.
* **`ListQuery`** and **`ListQueryProps`** (new component); **`parseQuery`, `formatQuery`, `completions`, `terms`,
  `filterOf`, `choiceOf`, `fold`** and the types **`QueryFilter`, `ParsedQuery`, `QueryProblem`** (new, pure).
* **`listRows`, `rowChosen`, `rowMatches`, `tabRows`, `tabValues`, `chosenValues`, `filterChoices`** and the types
  **`RowFilter`, `RowState`, `ChosenValue`** (new, pure).
* **Behaviour**: in a filter's menu, the "All" entry takes the menu's role (`menuitemcheckbox` in a `multiple` menu,
  `menuitemradio` otherwise, as before).
* `ScreenList` (the generated lists) has no `multiple` filters; its query reads a filter's one value as before.
* The API report changed accordingly (`pnpm api:update`).

### `@clorat/tarol-design`

* `en`/`de`: `ui.query` ("Filter and search", "Filtern und suchen"), `ui.queryFilter` ("No filter {term}"),
  `ui.queryValue` ("No value {term}"), `ui.queryOne` ("One value only: {term}").

## Tests **[verified]**

* `list-screen.test.ts` (13 tests, 3 new): a `multiple` filter (checkboxes, the menu stays open, OR within and AND
  across, the chip "Framework: JAVA +1", unchecking the last value and "All"); the query bar (it replaces the search
  field, reads filters and the search, a chip rewrites the text, unknown filters and values are named and change nothing,
  axe finds no violation); completion by keyboard (a name, then its values, ArrowDown and Tab, a taken value is not
  offered again, Escape).
* `list-query.test.ts` (7 tests, new): terms and quotes; reading by key or label and by value or text; the three
  problems; writing back so that it reads the same; completions; `listRows` with OR within and AND across, the search,
  and a tab that fixes a filter.
* **Tests that fail on purpose**: with AND instead of OR within a filter (`f.values(row).some(…)` → `want.every(…)` in
  `rowChosen`), the `listRows` test, the `multiple` filter test and the query bar test fail (3 of 20), restored all pass;
  with the bar not rewriting its text after a chip's change (`written !== read` → `… && text === ''`), the query bar test
  fails (`expected 'framework:java,svelte size:large bill'` to be `'framework:java,svelte bill'`), restored it passes.
* The docs app's catalogue has a ListQuery page (a ListScreen with the bar, a `multiple` filter set); its render,
  axe and CLS test passes. Its 4 visual baselines: the CI `visual` job failed on them as missing (and on nothing
  else); its artifact could not be downloaded from this session (the artifact store's host is not allowed), so they were
  rendered in the job's own image (`mcr.microsoft.com/playwright:v1.65.1-noble`, `TAROL_VISUAL=1`, the same command),
  where ListScreen's 4 existing baselines passed unchanged as a control, then reviewed and committed (SV-22's manual
  step, with the image instead of the artifact).
* `pnpm verify` passes; the whole repository: 465 tests pass, 15 are skipped (as on main).

## Bundle sizes **[verified]**

Measured with the package's `size` script (Vite + Svelte compiler, production, tarol-design and Svelte external),
2026-12-11:

| Entry | Before (main, 0.1.0-preview.24) | After | Budget |
| --- | --- | --- | --- |
| tarol-components `ListScreen` (with DataTable) | 8.63 kB gzip, 7.57 kB brotli | 8.96 / 7.87 kB | 9 / 8 kB (unchanged) |
| tarol-components `ScreenApp` | 29.08 kB gzip, 24.52 kB brotli | 29.44 / 24.78 kB | 29.5 / 25 kB (unchanged) |
| tarol-components `ListQuery` (alone, not in ScreenApp) | — | 3.23 kB gzip, 2.82 kB brotli | none |

ListQuery is a separate export: an app that does not use it does not bundle it. `ListScreen` grew by the checkbox mode
and the `query` slot (+0.33 kB gzip); both budgets hold with little room left (40 bytes gzip for ListScreen, 60 for
ScreenApp), so the next change to the list will need a budget decision.

## Not in this PR

* **Several values over a backend `list`**: ListScreen gives the array in `chosen`; a set filter (`type: list`) already
  takes several values ([array-query.md](array-query.md)), a scalar one would need an "any of" query in Tarol-Net. No
  generated list uses `multiple`, so no backend change is proposed until one does.
* Filters in the column headers.

## Skill evaluation checklist (`tarol-components`)

| Task | Expected | Mistake to avoid |
| --- | --- | --- |
| "Let people choose several kinds at once" | `multiple: true` on the `ListFilter`; `chosen.kind` is an array | a second filter per value, or a hand-made checkbox list |
| "Add a query bar to the systems list" | `ListQuery` in ListScreen's `query` snippet, both bound to the same `chosen` and `search`; `filterChoices(rows, f)` for the choices | parsing the text yourself, or binding only one of them (the chips and the bar disagree) |
| "Show the list's rows on a map" | `listRows(rows, columns, filters, { chosen, search, tab }, tabs)` | copying ListScreen's rule (it drifts) |
| "Test choosing two frameworks" | `getByRole('menuitemcheckbox', { name: /^JAVA/ })`, twice, the menu stays open | `menuitemradio` (not found in a `multiple` menu) |
