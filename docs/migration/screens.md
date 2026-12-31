# Step 18: screens, navigation and command forms from the model

An app gets its screens, navigation and command forms from the model, with no screen-specific code: `ScreenApp` reads
Tarol-Language's manifest (`screens.ts`: screens, routes, reads, actions, pickers, error fields, role filters) and
tarol-codegen's `shapes` (the request and response schemas of the OpenAPI document as data), and renders a list per list
read, a detail per view and a form per command. Every level can be replaced in the app's own file. The request is
Tarol Atlas's `catalogue/docs/upstream/tarol-svelte-04-generated-screens.md` (branch `claude/inspiring-newton-c8cinr`); the
generator part is the Tarol-Language PR of the same session (`generator-ui`: detail routes, action targets, `picker`,
error fields). Labels as in the [philosophy](../architecture/philosophy.md).

```svelte
<ThemeRoot messages={[en, uiEn]}>
  <ScreenApp {app} api={{ requests, rules, shapes }} roles={me.roles} texts={en} title="Rentals" navLabel="Screens" />
</ThemeRoot>
```

`apps/screens` is that app over Tarol-Language's rentals example: 58 lines with the development sign-in, no screen code **[verified]**.

## Decisions taken here (each one the owner can overrule)

* **Run time from metadata, not generated `.svelte`**: the owner's decision SV-38 (2026-12-06), on the measurements below.
* **Hash routing** (`#/rentals/<id>`): any static host serves it (no rewrite of every path to `index.html`), it needs no
  dependency and no server configuration in Tarol-Net's hosting, the app's base path doesn't matter, and the router is
  ~40 lines (`routesOf`, `matchRoute`, `hashPath`, a `hashchange` listener). Path routing would need the host to answer
  `index.html` for every route and a base-path setting; nothing in the brief needs it (no server rendering, no SEO for
  signed-in screens). A filter is not part of the URL (no history entry per filter).
* **The model fills what the OpenAPI document lacks, never the client**: list rows carry no `x-tarol-id` (BC-29), so a
  reference column's aggregate comes from Tarol-Language's `reads.<read>.references`; a 409 of a unique key names no field
  (BC-32), so the model's `errorFields` maps the code to its input. Both are facts of the model, written by the generator,
  not guesses in the client.
* **The picker loads the first 200 rows of the aggregate's picker list and filters them in the browser**: lists have no
  text query (BC-30). Documented limit, in the skill. Since [step 47](items-and-search.md) a list with `search` in the model is asked instead.
* **Overrides are snippets keyed by name**, flat (`cells: { 'myRentals.state': … }` or `{ state: … }` for every read):
  `screens` (a whole screen at its route), `pages` (a read's page), `cells`, `values` (a detail field), `asides`
  (beside a detail), `inputs` (a form field), `routes` (extra routes, matched first), `nav` (extra navigation entries).

## Changes (every public API and behaviour change)

### `@clorat/tarol-codegen`

* New export **`shapes`** in the generated module: `{ enums, changes, reads }`. `enums` are the named enums' values;
  `changes.<request>` is `{ kind, params, fields }` (a creation or change: its path values and body fields); `reads.<request>`
  is `{ kind, params, fields, filters?, sort? }` (a view's or a list row's fields, a list's filter parameters and sort
  members). A field is `{ type, nullable?, optional?, enum?, values?, id?, of?, fields? }`, `type` one of `text`, `number`,
  `integer`, `boolean`, `date`, `datetime`, `time`, `uuid`, `id` (with `id`: the aggregate, from `x-tarol-id`), `enum`,
  `list` (`of`), `record` (`fields`), `unknown`. Only what the document says; keys sorted (deterministic). An app that
  doesn't import `shapes` doesn't ship it: the docs app and `tarol-admin` bundles are byte-identical before and after
  (22,785 B, 5.99 KB gzip) **[verified]**.

### `@clorat/tarol-svelte`

* `FormOptions.errorFields?: Readonly<Record<string, string>>` (new): code → field path. **Behaviour**: a coded refusal
  (`kind: 'error'`, e.g. a 409) whose code is mapped is shown at that field (`form.error(path)`), as a 400's field error,
  instead of `formError`. Without the option: unchanged.

### `@clorat/tarol-design`

* `TextField`: `multiline?: boolean` (a `textarea`, 3 rows, grows with the text to 12 lines: `field-sizing: content`)
  and `type: 'datetime-local'`.
* `en`/`de`: `ui.notFound`, `ui.home`, `ui.actions`, `ui.cancel`, `ui.choose`, `ui.remove` (`{name}`), `ui.onePerLine`,
  `ui.inputMissing` (`{name}`), `ui.yes`, `ui.no`.

### `@clorat/tarol-components`

* `FormField`: `type: 'datetime'` (an ISO 8601 instant edited in local time, `null` when empty) and `type: 'textarea'`.
* New components: `ScreenApp` (+ `ScreenAppProps`), `ScreenList`, `ScreenDetail`, `CommandForm`, `ReferenceField`. The
  last four need a `ScreenApp` (or `setScreenContext`) above them.
* New context: `setScreenContext`, `getScreenContext`, types `ScreenContext`, `ScreenOverrides`, `CellSnippet`,
  `ValueSnippet`, `InputSnippet`.
* New model functions and types (pure, no Svelte): `fieldKind`, `initialInput`, `cleanInput`, `routesOf`, `matchRoute`,
  `hashPath`, `detailRoute`, `createActions`, `changeActions`, `formatValue`; `FieldShape`, `ChangeShape`, `ReadShape`,
  `Shapes`, `ScreenApi`, `ScreenModel`, `ScreenReadModel`, `ScreenActionModel`, `ReadModel`, `ScreenAppModel`,
  `FieldKind`, `Route`.
* Behaviour of the defaults:
  * **Navigation**: `app.navigation(roles)`, screens without a group first, then each group under its name (a labelled
    list), in the model's order; the current screen is `aria-current="page"`. A screen with several lists gets a
    sub-navigation. Unknown route: "This page does not exist." with a link to the start (`home`, else the first screen).
  * **List** (`ScreenList`): the model's columns (else the row's fields), labels `field.<Agg>.<col>` (a copied column
    falls back to its source's label), values by shape (enum labels `enum.<Enum>.<value>`, numbers and dates by the
    browser's locale, booleans yes/no, `—` for nothing); the first column links to the record's detail; a reference
    column links to the referenced detail, and a copied name that stands for it is shown instead of the id; sortable
    columns from the list's `sort` members (ascending: BC-31); enum and boolean filters as selects ("All"); `count` on.
    The screen's creating actions the roles may run are buttons; each opens its `CommandForm` in a `Dialog`; after a
    creation the app goes to the new record's detail.
  * **Detail** (`ScreenDetail`): `DetailLayout` with the heading from the picker label (else the screen's title), every
    view field in a `<dl>`, a reference as a link with the referenced record's name, a list of references as a list of
    links; the screen's changing actions on the aggregate the roles may run form a `MenuButton`; each opens its form in a
    `Dialog`, pre-filled from the view, sending the view's version as `If-Match`, closed after success.
  * **Form** (`CommandForm`): the request body's fields: text (with the backend's length and pattern rules in the
    browser), `textarea` for a `multiline` hint, numbers, dates, date-times, times, boxes, enum selects with the model's
    labels, a reference as a `Combobox` over the aggregate's picker list (several with removable entries for a list), boxes
    for a list of enum values, one line per entry for a list of texts; a record or a list of records is not edited (a note
    says so; the app gives an `inputs` override). An empty optional text is sent as `null`. A 400's field error, and a
    coded refusal the model maps (`errorFields`), show at the field; other refusals above the button with the request id;
    a warning to confirm (SV-36) offers "Confirm". Reads revalidate before the dialog closes (read-after-write).
  * Role filters only show and hide; the server decides (a rider who opens an invoice link gets the server's answer).
  * **Below a base** (`base="/admin"`): for an app inside a page with a hash router of its own (the docs catalogue). The
    app's routes and links are `#/admin/…`; a hash outside the base is the page's, and the app shows its home. Context
    `link(route)` gives a route's hash link, `go(link)` takes such a link (`href` or `link`); `hashPath(hash, base?)`.

### `apps/docs`

Catalogue pages for `ScreenApp`, `ScreenList`, `ScreenDetail`, `CommandForm` and `ReferenceField`, on the demo auctions
(`src/catalogue/screens-demo.ts`: an `app` as Tarol-Language writes it for one screen, and the sample's generated client).
Each example's `ScreenApp` has `base="/components/<name>"`, so its routes stay on its page.

### `apps/screens` (new, private, never published)

`@clorat/tarol-screens-example`: `ScreenApp` over the rentals example's generated files (`src/rentals/`: `openapi.json`,
`api.ts` from tarol-codegen, `screens.ts`, `access.ts`, `messages.ts` from Tarol-Language), served by Vite on :5174 with
`/api` forwarded to the rentals host (no CORS needed). `?as=sam:staff` picks the user of the host's development sign-in.
`check:package` regenerates `api.ts` and fails on a difference.

## Tests and proof that each check fails when broken

| Check | Where | Broken on purpose | Result |
|---|---|---|---|
| Field kinds, initial and cleaned input, id parameter, routes, detail links, role filters, value formats (12 tests) | `tarol-components/test/screens.test.ts`, over the real generated rentals files | `cleanInput` sends an empty nullable text as is | 1 failed **[verified]** |
| `ScreenApp`: grouped navigation, hiding, not-found, all overrides (5 tests) | `screen-app.test.ts` | `ScreenDetail` ignores the roles | 1 failed **[verified]** |
| A creating action only for the roles that may run it | `screen-app.test.ts` | `ScreenList` ignores the roles | 1 failed **[verified]** |
| List: columns, labels, filter query, links, copied reference names; create → detail (3 tests) | `screen-app.test.ts` | — | pass, axe 0 |
| Detail: fields, reference link by name; change pre-filled, sent, dialog closed (2 tests) | `screen-app.test.ts` | — | pass, axe 0 |
| Form: client rules before sending | `screen-app.test.ts` | `CommandForm` without `rules` | 1 failed **[verified]** |
| Form: 409 at its field, 422 above the button | `screen-app.test.ts` | `CommandForm` without `errorFields` | 1 failed **[verified]** |
| Form: picker searches the model's picker list | `screen-app.test.ts` | `ReferenceField` reads `myRentals` | 1 failed **[verified]** (first version passed: both fake lists had the same rows; fixed by giving "my rentals" only ada's) |
| Form: 400 field error at its field; enum select with labels (2 tests) | `screen-app.test.ts` | — | pass, axe 0 |
| Below a base: nav and row links, the new record's route, a foreign hash shows home | `screen-app.test.ts`, `screens.test.ts` | links without the base | 1 failed **[verified]** |
| Docs catalogue: a page per new component (rendered, axe 0, CLS, both themes) and the embedded app (a record opens on the page, a bid below 100 refused at its field) | `apps/docs/e2e/catalogue.spec.ts` | the `ScreenApp` example without `base` | the embedded-app test failed **[verified]** |
| `changeForm` `errorFields` | `tarol-svelte/test/form.svelte.test.ts` | — | pass |
| `shapes` (3 tests) | `tarol-codegen/test/generate.test.ts` | nullability detection | 1 failed **[verified]** |
| **e2e** against the rentals host (8 tests): navigation per role, create → detail, a taken bike's 409 at the bike field, a too-long code refused before a request, a damage confirmed (409 with `confirm`), staff pick a rental by bike and get the "not returned" refusal above the button, a role without a command sees no button | `apps/screens/e2e/screens.spec.ts` | `errorFields` dropped **and** `ScreenList` ignoring roles, one run | exactly those 2 failed, 7 passed **[verified]** |

The e2e setup starts the host itself when it doesn't run (`dotnet run` of `$TAROL_LANGUAGE/examples/rentals/net/Rentals.Host`
in Development, default the sibling checkout) and stops it after; verified both with a running host and without one.
Like the ArtFlow e2e it isn't part of `pnpm verify` (it needs .NET and the Tarol-Language checkout).

## Bundle sizes

`size-limit` (gzip, without Svelte and tarol-design): `ScreenApp` 17.82 KB (budget 18.5 KB), brotli 15.47 KB (16 KB);
`CommandForm` with `ReferenceField` 5.92 KB (6.5 KB); "ChangeForm + FormField" 2.77 KB (3 KB, was within before too)
**[verified]**. New budgets, confirmed by the owner with SV-38 (SV-15).

Two tarol-design budgets are raised (SV-15: a raise needs a note entry with the measurement; confirmed by the owner with
SV-38), measured with `pnpm size` before and after this step's design changes **[verified]**:

| Entry | Before | After | Budget |
|---|---|---|---|
| TextField (with Field) | 1.89 KB | 2.06 KB (`multiline`: the text area branch and its CSS) | 2 → 2.1 KB |
| ThemeRoot (with Toaster, messages de+en) | 3.17 KB | 3.29 KB (the 10 screen texts in `en` and `de`) | 3.25 → 3.35 KB (3.5 KB on `main` since the change history) |

Before and after for an app with one screen and for the catalogue (Vite production build, main chunk JS + CSS, bytes,
[measurements/screens/sizes.txt](measurements/screens/sizes.txt)) **[verified]**:

| App | gzip | brotli |
|---|---|---|
| Baseline: ThemeRoot, client, an empty AppShell | 25,264 | 22,667 |
| One screen (rentals model with `MyRentalsScreen` only), `ScreenApp` | 53,414 | 47,735 |
| The same, generated `.svelte` (prototype) | 47,002 | 41,916 |
| Rentals (4 screens), `ScreenApp` | 53,627 | 47,927 |
| Rentals, generated | 49,227 | 43,920 |
| Atlas catalogue (6 screens, 14 reads, 49 commands), `ScreenApp` | 59,146 | 52,626 |
| Atlas catalogue, generated | 61,658 | 53,088 |
| Atlas catalogue today (hand-written, with its map, graph, findings; preview.14) | 59,563 | 52,658 |

The catalogue with `ScreenApp` has no map, graph or findings yet (they become overrides), so the last two rows are not the
same app.

## Runtime from metadata or generated `.svelte` (SV-38, decided)

Run time from metadata. The fixed cost is `ScreenApp` (~18 KB gzip); then it grows only with the model's data (+0.2 KB gzip
from one to four screens, +5.7 KB to the catalogue). Generated code is smaller for a small app (6.4 KB gzip less for one
screen) but grows with every page and form (+2.2 KB from one to four screens, +14.7 KB to the catalogue) and is larger from
about the catalogue's size on. The prototype generator ([gen-svelte.mjs](measurements/screens/gen-svelte.mjs)) leaves out
reference names on a detail, two input kinds and the overrides, so its numbers are a lower bound **[verified: it builds;
its pages were not run]**. The other reasons and how it meets Tarol-Language's rule "the generator writes what a person
would write" are in [decisions.md](decisions.md) SV-38: Tarol-Language writes the typed screen table a person writes and
passes to a library component; nobody hand-writes a hundred near-identical pages.

## Backend changes recorded (docs/backend/changes.md)

BC-29 (`x-tarol-id` on row and view id columns), BC-30 (a text query on lists), BC-31 (sort default and direction as data),
BC-32 (a unique key's 409 names its field). None is worked around in the client: the model supplies references and error
fields, the picker's 200-row limit and ascending-only sort are documented.

## What it does not do (yet)

* Text filters on a list (`bike` on the station's list is an equality filter of free text): only enum and boolean
  filters become selects.
* A record or a list of records in a form (`CountRide.at`): the app gives an `inputs` override; the form says so.
* Paging of a picker beyond 200 rows (BC-30), where the model doesn't search the list ([step 47](items-and-search.md)).
* The catalogue's own views (map, graph, findings): overrides in the Atlas app, the "Then" part of the brief, not done here.

## Skill

`packages/tarol-components/skills/tarol-screens/SKILL.md`. Evaluation checklist:

| Task | Expected API | Mistakes to avoid |
|---|---|---|
| Show the model's screens in an app | `ScreenApp` with `app` (screens.ts), `api={{ requests, rules, shapes }}`, `roles`, `texts`; `ThemeRoot messages={[en, uiEn]}`; `setTarol` | forgetting the model's texts in `ThemeRoot` (error codes show "Something went wrong."); writing routes by hand |
| Replace one list cell | `cells={{ 'myRentals.state': snippet }}` | a nested object `{ myRentals: { state } }` (not matched) |
| A form field the default can't edit (a record) | `inputs={{ 'countRide.at': snippet }}` with `(form, path, label)` | editing `form.values` without `form.touch(path)` |
| An extra page | `routes={{ '/map/:station': snippet }}` | a route that collides with a generated one (the extra wins) |
| A 409 at its field | `errorFields` from the model (`unique … raises`) | mapping codes in the app |
| Hide a button from a role | nothing: `navigation(roles)` / `actions(screen, roles)` | treating hiding as security (the server decides) |
