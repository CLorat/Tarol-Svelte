# Step 14: a list screen with filters, client-side rows and CSV (Tarol Atlas)

Every catalogue of Tarol Atlas (systems, components, frameworks by major, databases and shares) is the same screen: a title
with "n of m", a row of filters, a search, sortable headers and "Download CSV" of exactly the rows shown. Tarol-Svelte had
the table but not the screen. The request is Tarol Atlas's
`catalogue/docs/upstream/tarol-svelte-01-list-screen.md` (branch `claude/inspiring-newton-c8cinr`; its names are
proposals); the stop-gaps it replaces are `catalogue/ui/src/lib/rows-list.ts`, `table.ts` and `ListScreen.svelte` there
**[verified by reading]**. Labels as in the [philosophy](../architecture/philosophy.md).

## The gaps, confirmed in the code

| Gap | Where | Confirmed by |
|---|---|---|
| `DataTable` takes only a `List<T>`; computed rows need a fake `List` | `DataTable.svelte`: `list.items`, `list.loading`, `list.hasMore` unguarded | `rows.test.ts` red before: `Cannot read properties of undefined (reading 'items')` **[verified]** |
| A column sorts only by a backend value with a fixed direction | `column.ts`: `sort: { value, direction }` only | reading |
| `Select` has no "any" entry: the empty entry is `disabled` | `Select.svelte`: `<option value="" disabled>` | `primitives.test.ts` red before: no "All states" option (15 s locator timeout) **[verified]** |
| `Select` drops the caller's `onchange` | `{...rest}` spread before its own `onchange` | `primitives.test.ts` red before: `{ state: 'HH', changes: [] }` **[verified]** |
| No CSV export | — | reading |
| Cells are `white-space: nowrap` | `DataTable.svelte` `th, td` | `rows.test.ts` wrap test red before (no `rows`) |

## Changes (every public API and behaviour change)

### `@clorat/tarol-design`

* `SelectProps.anyLabel?: string` (new): the text of a first entry that can be chosen and sets `null` (e.g. "All"); it
  replaces the placeholder. Without it the placeholder stays a disabled entry, as before.
* **Behaviour**: a caller's `onchange` on `Select` now runs, after the select's own handler (the bound value is already
  set). Before, it was dropped silently.
* `en`/`de`: `ui.search`, `ui.any`, `ui.count` (`{shown} of {total}`), `ui.countLoaded` (`{shown} loaded`), `ui.csv`. In
  `en`/`de`, not `uiEn`, for the reason of TS-34 (a primitive calling `getMessages()` bundles `uiEn`), so `ListScreen`
  needs a `ThemeRoot` or an app catalogue.

### `@clorat/tarol-components`

* `Column` becomes `Column<T = unknown>` with `sortBy?(row: T): string | number`, `sortFirst?: SortDirection`,
  `text?(row: T): string` and `wrap?: boolean`. `sort.direction` is typed `SortDirection` (same union).
* `SortDirection` (new type), `toCsv(columns, rows)` (new), `ListScreen`, `ListScreenProps<T>`, `ListFilter<T>` (new).
* `DataTableProps<T>` becomes a type alias: the common props and either `list` **or** `rows` (exactly one; both or neither
  is a type error). New props: `rows`, `sortDirection` (bindable); `cell` is optional (default: the column's `text`).
  `columns` and `cell` are read through `NoInfer<T>`.
* **Behaviour over `rows`**: a header sorts by its column's `sortBy` in the browser: numbers as numbers, other values by
  `Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })` (case-insensitive, `a2` before `a10`), stable in both
  directions; the first click takes `sortFirst` (default ascending), a second click on the same header reverses;
  `bind:sort` holds the column key, `bind:sortDirection` the direction; `aria-sort` and the visually hidden "sorted …" text
  follow. No "load more", no `aria-busy`.
* **Behaviour over a `list`: unchanged.** The header selects `sort.value`, the list's query reads it; `sortBy` on such a
  column is ignored (the rows stay in the backend's order: tested).
* `wrap: true` gives the cell `white-space: normal`; other cells stay `nowrap`.
* `toCsv`: RFC 4180 (comma, CRLF after every line including the last, a cell with `,`, `"`, CR or LF quoted, quotes
  doubled), a header line of the columns' `header`, then each row's `text`; columns without `text` are left out. A cell
  starting with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'` (OWASP "CSV injection"), also a negative
  number (`'-5`): a spreadsheet then shows it as text. The BOM is not part of `toCsv` (a string API); `ListScreen` adds it
  to the downloaded file.
* `ListScreen` (new): the page's `h1` `title`, "n of m" (`aria-live="polite"`), filters as `Select`s with `anyLabel`
  "All", a search (`TextField type="search"`), the `DataTable`, and "Download CSV" when `csv` (the file name without
  `.csv`) is given: a `Blob` of a UTF-8 BOM and `toCsv(columns, shown)` in the table's order. Over `rows`, all in the
  browser: a `ListFilter` keeps a row when one of its `values(row)` is the chosen value (choices: the distinct values,
  sorted by `textOf(value)`, unless `options` are given); the search keeps a row when a column's `text` contains it
  (case-insensitive). Over a `list`: `bind:chosen` holds `{ [filter.key]: value | null }` for the list's query
  (`options` are the choices), no search box (a list has no text filter: SearchBox is the way), the headers select the
  backend sort, the count is "n of total" with `count: true` or "n loaded", and the CSV has the rows loaded so far.
  An empty result over `rows` shows "No matches." (`ui.noResults`) instead of the table.

### `apps/docs`

* `scripts/props.mjs` reads a `<Name>Props` **type alias** too (the members of its object types; a member of one branch of
  a union is listed as optional and its `?: undefined` twin left out), so DataTable's props table keeps its props.
* A catalogue page `#/components/ListScreen` (rows in memory: painters, a movement filter, CSV).

## Decisions

* **Names**: `rows` (as proposed), `sortBy`, `sortFirst` (the direction of the first click; Tarol Atlas sorted numbers
  descending), `text`, `wrap` (proposed `Column.wrap`), `anyLabel` (proposed; `clearable` alone would need a second text
  prop), `ListScreen` (one component, not `FilterBar` + `DataTable`: the count and the CSV need the filtered rows),
  `ListFilter`, `chosen`, `csv` (the file name).
* **`Column<T = unknown>` with method signatures** for `sortBy` and `text`: methods are bivariant in their parameter, so an
  app's `Column[]` (`Column<unknown>`), its `cell` snippet typed `(row: Row, c: Column)` and a `Column<Row>[]` all keep
  compiling. Measured: with property signatures `test/fixtures/LiveTable.svelte` (a `cell` snippet typed
  `(row: Row, c: Column)`) fails svelte-check: `Type '(row: Row, c: Column) => any' is not assignable to type
  'Snippet<[NoInfer<Row>, Column<NoInfer<Row>>]>'` **[verified]**. `NoInfer` on `columns` and `cell` keeps `T` inferred
  from `list`/`rows`/`rowKey`; without it the same fixture inferred `T = unknown` and failed on
  `rowKey={(r: Row) => r.id}`: `Type '(r: Row) => string' is not assignable to type '(row: unknown) => string'`
  **[verified]**.
* **A union for `list | rows`** rather than two optional props: the mistake is a compile error, not an empty table.
* **`toCsv` in `tarol-components`**, not `tarol-client`: it works on `Column`; nothing outside Svelte asked for it.
* **The BOM and the download in `ListScreen`**: `toCsv` returns the text, so a caller can send it elsewhere.
* **No client filtering over a `list`**: large lists stay filtered by the backend (the request's last point); filtering
  the loaded page in the browser would show "n of m" wrongly.
* Not done: a `loading` prop for `rows` (the app wraps the screen in its own state; Tarol Atlas's `loading` only fed the
  fake `List`), a heading level other than `h1` (as `DetailLayout`).

## Size **[verified]**

Measured on the compiled bundle (`eng/bundle-svelte.mjs`, incl. CSS, without svelte and `@clorat`), gzip level 9 and
brotli quality 11 (`node:zlib`), and `pnpm size` (size-limit):

| Bundle | Before gzip / brotli | After gzip / brotli | Budget |
|---|---|---|---|
| `DataTable` | 3,355 / 2,911 B | 3,845 / 3,345 B (+490 / +434) | 6 kB gzip, 6 kB brotli (new) |
| `ListScreen` (with `DataTable`, `sortRows`, `toCsv`) | — | 5,422 / 4,745 B | 6 kB gzip, 6 kB brotli (new) |
| `toCsv` alone | — | 265 / 237 B | — |
| `Select` (tarol-design) | 2,123 / 1,865 B | 2,148 / 1,865 B | (in "all") |

## Tests **[verified]**

* `tarol-design` `primitives.test.ts` (2 new): `anyLabel` is choosable, sets `null`, shows `''`, axe 0; the caller's
  `onchange` runs with the value already bound. Both red on the previous `Select` (see the table above).
* `tarol-components` `rows.test.ts` (4 new): rows in order and text cells without a snippet, no "load more", axe 0;
  sort by text (case-insensitive), reverse, `aria-sort`; numbers as numbers, `sortFirst` descending, ties in input order in
  both directions; `wrap` (`white-space: normal` vs `nowrap`). Red before (no `rows`).
* `components.test.ts` (list path kept): the existing backend-sort test now also asserts that the rows keep the backend's
  order while the column has a `sortBy`; it still checks `aria-sort`, the `sort` query and page 1.
* `types.test.ts` (svelte-check): `list` and `rows` both, or neither, are errors; a `sortBy` of another row type is an
  error; an app's `Column[]` fits.
* `csv.test.ts` (9): quotes, separators, CRLF and LF inside cells, the formula guard for `=`, `+`, `-`, `@`, tab, CR, inside
  a quoted cell, no rows. **The guard removed: 7 of 9 fail** **[verified]**.
* `list-screen.test.ts` (5): over rows: "n of m", a multi-value filter, its choices by text, "All" clears it (`null`), axe
  0; search across columns' text, "No matches."; the CSV of exactly the rows shown in the table's order with BOM, quoting
  and the guard, the file name. Over a list: the chosen value reaches the list's query and "All" removes it, no search box,
  no client sort, "n loaded"; the CSV of the loaded rows. **`anyLabel` removed from ListScreen: the "All" test fails**
  (`[ '', 'DOTNET', … ]`) **[verified]**.
* The browser tests ran with the container's pre-installed Chromium (the lockfile's Playwright wants build 1255, the
  container has 1243; a local symlink, nothing committed), as in step 13.
* `pnpm verify` and `pnpm api:update`: see [Verification](#verification).

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
|---|---|---|---|
| tarol-components | "A table of systems we compute in the browser (a join), sortable by name and count" | `<DataTable rows={systems} {columns}>`, columns with `sortBy`, `sortFirst: 'descending'` for counts | a fake `List`, sorting the array in the app |
| tarol-components | "A catalogue page: filters, search, 'n of m', Download CSV" | `<ListScreen title rows columns filters rowKey csv="…">`, `ListFilter.values(row)`, `Column.text` | a `'*'` option for "All", an own `toCsv` without the formula guard |
| tarol-components | "The same page over a large backend list" | `list={…}`, filters with `options`, `bind:chosen` read in the list's query | filtering `list.items` in the browser |
| tarol-components | "A column with a list of names makes the table too wide" | `wrap: true` on the column | CSS overriding the table's `white-space` |
| tarol-design | "A filter select that can be reset to 'All'" | `<Select anyLabel="All" bind:value>` (`null` = all) | a sentinel value mapped back by hand |
| tarol-design | "Run code when a Select changes" | `onchange` on `Select` (runs after the value is bound) | a function binding only to get notified |

## Verification

**[verified]** `pnpm verify` exit 0 (format, build, lint, typecheck, test, size, package checks, API reports, eng tests):
Vitest 32 files passed, 3 skipped; 315 tests passed, 15 skipped (the contract tests: no sample running here
**[unverified against the sample]**); `eng:test` 20 of 20. `pnpm api:update` regenerated
`tarol-components.api.md` and `tarol-design.api.md`; run again it reports no change. `apps/docs` catalogue e2e
(`npx playwright test --project catalogue`): 70 of 70, including `ListScreen` and `DataTable` in both themes (axe 0,
CLS ≤ 0.01) and the props tables. The tarol-components skill is 8,190 B (≤ 8 KB: other rules were shortened to make
room), the tarol-design skill 6,522 B.
