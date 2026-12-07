# ThermoSphere's requests (S-6 to S-12)

ThermoSphere's MVP prototype (CLorat/Thermosphere, `ui/`) wrote around what the default screens could not do. The requests
are in Tarol-Language's `docs/framework-changes.md` (S-6 to S-12). This step builds those that need only Tarol-Svelte, plus
the navigation group labels in Tarol-Language. ThermoSphere then drops its overrides.

| Request | What | Here |
|---|---|---|
| S-6 | A record's members named by the model's texts; a reference inside a record by its name and link | built |
| S-7 | `CommandForm` edits a record and a list of records | built (`RecordFields`) |
| S-8 | Navigation group headings from the messages, in sentence case; links in the accent colour | built; the labels come from Tarol-Language (`navigation group "Assets" en "Assets" de "Anlagen"` → `nav.Assets`) |
| S-9 | Typed queries take `ReadOptions` | built (`api.queries.x(query, { readAfter, signal })`) |
| S-10 | A findings component | built (`Findings`, `ScreenApp`'s `findings`) |
| S-11 | A screen with tabs of fixed list filters, a detail listing another list's rows that refer to it | built: a list read's `tabs` and a view's `related` from the manifest (Tarol-Language D-44, D-45) |
| S-12 | A detail shows a list of records as a table; a command on a row opens with that row's values | built: the table (`RecordTable`), and the commands on a row from the manifest's `rowActions` (Tarol-Language D-43) |

## The backend, read from its code **[verified by reading]**

* Tarol-Net's findings endpoint (`src/Changes/Tarol.Changes.AspNetCore/FindingsEndpoints.cs`) answers
  `{ items: [{ code, severity, aggregate, id, values }], next, total }`, errors first; `severity` is `Error`, `Warning`
  or `Info` (`FindingSeverity`); filters `code`, `severity`, `aggregate` (each repeatable), `id`, `limit`. Values are
  text; an instant is written `yyyy-MM-ddTHH:mm:ssZ` (`FindingValues`).
* A record's schema is a component (`#/components/schemas/<Record>`) referenced by `$ref`; its name is the model's record
  name, which Tarol-Language's `messages.ts` uses for its members (`field.<Record>.<member>`). A reference member is a
  `$ref` to `IdOf<Aggregate>` with `x-tarol-id`: tarol-codegen already wrote it as `{ type: 'id', id }`.

## Changes (every public API and behaviour change)

* `@clorat/tarol-codegen`
  * `shapes`: a record's shape carries `record: '<SchemaName>'` when its schema is a named component.
  * `tarol(client).queries.<read>(…, options)`: a last parameter `options: Omit<ReadOptions, 'query'> = {}`, passed to
    `client.read` with the read's query. The module imports `ReadOptions` from `@clorat/tarol-client` when it has a read.
* `@clorat/tarol-components`
  * `FieldShape.record` (the record's name); `FieldKind` adds `record` and `records`. `fieldKind` answers `record` for a
    record with members and `records` for a list of them (before: `unsupported`). A record without members stays
    `unsupported`. An `inputs` override still wins.
  * `initialInput` starts a required record field with its members (`blankRecord`); before it was `null`.
  * `ReadModel.rowActions` (`RowActionModel`: `field`, `request`, `when`, `fill`, `choose`), from Tarol-Language's
    `tarol-ui.json`. `ScreenDetail` shows such a command as a button on each row of the field's table whose `when` member is
    true and leaves it out of the "Actions" menu; its form opens without the view's values (`from`), with the version.
  * `ScreenReadModel.tabs` (`ListTabModel`: `key`, `label`, `query`). `ScreenList` over a read with tabs shows design's
    `Tabs` labelled by the list's title: "All" (`ui.allRows`, new in `en`, `de`) and each tab, whose `query` it sends (a set
    filter's value as a set) and whose filters it hides.
  * `ReadModel.related` (`request`, `column`, `label`) and `ScreenAppModel.may(request, roles)` (optional; Tarol-Language's
    `app` has it). `ScreenDetail` shows each related list the roles may read below its fields: `ScreenList` with
    `fixed: { [column]: id }` and `title`, its heading an `h2`, without actions or tabs.
  * `ScreenList` takes `fixed` and `title`; `ListScreen` takes `level` (1 or 2; the heading's class is `t-list-title`, the
    style was on `h1`).
  * `RecordTable` takes `action` (a snippet per row) and then adds a last column headed `ui.actions`.
  * `CommandForm` takes `fixed` (inputs sent as given, not shown) and `choices` (an input's only values, as a
    `RadioGroup`; the only one is chosen already, else none).
  * `formatValue` labels a record's members with `field.<Record>.<member>` (before: the member's name in words, which
    stays the fallback). `referencedAggregates` also finds references inside records and lists of records, so a detail
    reads their picker lists once and shows names.
  * `CommandForm` renders `RecordFields` for a record and a list of records: one input per member (text, number, date,
    date-time, time, box, enum select, reference picker), labelled `field.<Record>.<member>`, paths
    `<field>[<i>].<member>`, so the client rules `<field>[].<member>` and the backend's errors land at the member. A list
    has a Remove button per entry, below its members (`ui.removeEntry`; the row is a group named `ui.entry`), and Add. A member that is a record or a list says that the
    app has no input for it.
  * `ScreenDetail` renders `RecordTable` for a record or a list of records: a table with member labels, values by
    `formatValue`, references by name and link.
  * `Findings`: a page of `GET /findings` (`requests.tarolFindings`), each finding with its severity (`ui.severity*`),
    its message `finding.<code>` with its values (`findingText`: an instant in the locale, other values as written, the
    code when the texts lack the message) and a link to its item's detail (else `fallback`), read again every 15 s
    (`refresh`).
  * `ScreenApp`: option `findings` (`FindingsPage`: `route`, `title`, `filter`, `count`, `empty`, `refresh`,
    `fallback`) adds the page and a navigation entry with the number of findings `count` selects (default: the errors), the backend's
    `total` (`count=true`, one row read).
  * `ScreenList` reads the names of the references inside the records its columns show (before: only the model's
    references), so a list cell names them as a detail does.
  * `ScreenApp`'s navigation marks only the screen shown as current (before: also a screen whose route is a prefix of
    the current one, `/assets` on `/assets/types`).
  * `ScreenApp`'s navigation: a group's heading is the text `nav.<group>` (else the group's name), no longer upper case;
    the links are in `--t-color-accent`.
  * New exports: `Findings`, `RecordFields`, `RecordTable`, `blankRecord`, `findingText`, `memberLabel`, types `Finding`,
    `FindingsPage`.
* `@clorat/tarol-design`: texts `ui.add`, `ui.entry`, `ui.removeEntry`, `ui.severityError`, `ui.severityWarning`, `ui.severityInfo` in `en`
  and `de`.

## Bundle sizes **[verified]**

Measured with the packages' own `size` scripts (Vite + Svelte compiler, production, tarol-design and Svelte external),
2026-12-06, before and after:

| Entry | Before | After | Budget |
|---|---|---|---|
| tarol-design `ThemeRoot` (with Toaster, messages de+en) | 3.49 kB gzip | 3.54 kB gzip | 3.5 → **3.6 kB** (SV-39) |
| tarol-components `ScreenApp` | 17.93 kB gzip, 15.56 kB brotli | 21.2 kB gzip, 18.16 kB brotli | 18.5 / 16 → **21.5 / 18.5 kB** (SV-39) |
| tarol-components `CommandForm` | 5.91 kB gzip | 7.09 kB gzip | 6.5 → **7.5 kB** (SV-39) |

S-11 and S-12, measured 2026-12-07 on the records and findings without the navigation look: `ScreenApp` 21.23 kB gzip,
18.18 kB brotli before; 22.02 kB gzip with commands on a row; 22.68 kB gzip, 19.46 kB brotli with tabs and related lists.
On main with the navigation look (SV-40's 21.65 / 18.51 kB): 23.16 kB gzip, 19.84 kB brotli; budget **23.5 / 20 kB**
(SV-41). `CommandForm` 7.29 kB gzip
(budget 7.5 kB). `ThemeRoot` 3.55 kB gzip with `ui.allRows` (budget 3.6 kB).

Tried before raising: reusing `ui.remove` and `ui.empty` (−24 B on ThemeRoot); loading `Findings` and `RecordFields` by
a dynamic import. The split saved 0.56 kB up front (ScreenApp 20.61 kB gzip in 4 files, its chunks compress worse
apart), added a request and a layout shift in a form, and size-limit measured the entry file without its shared chunks
(15.65 kB: a false pass), so it was dropped.

## Tests **[verified]**

* tarol-codegen: the record's name in `shapes`; a typed query passes `readAfter` and keeps the list's query (run against
  the transpiled module); the import line and every typed query's signature. 55 passed, 2 skipped.
* tarol-components, unit: `fieldKind` (`record`, `records`, a record without members), `formatValue` with member labels
  and a named reference inside a record, `referencedAggregates` through records, `blankRecord` and `initialInput`,
  `findingText` (values, an instant in `de`, the code without a message).
* tarol-components, in Chromium with axe (`test/records.test.ts` over `fixtures/Trailers.svelte`, a hand-written model
  with a list of records and findings): the detail's table (headers from the texts, enum labels, references linked by
  name); the form adds two entries, fills one (select, number, reference picker), removes the other and sends
  `{ name, policies: [{ kind, minimum, probe }] }`; a member's client rule (`policies[].minimum`, Range 0..50) shows at
  its row; the group heading from `nav.Assets`, not upper case, links in the accent colour; the findings page with the
  count in the navigation, messages with a formatted instant, a link to the item, a finding without a screen as text by
  its code, the severities, and the count's filter with the backend's total; only the screen shown is current in the
  navigation, also below another screen's route (both fail on the code before). A command on a row (S-12): the
  compartments' table has an "Actions" column, only the outdated row offers "Adjust", the detail has no menu for it, the
  form doesn't ask for the probe the row fills and offers the row's two values as radio buttons, none chosen, and sends
  `{ probe, minimum }` with the chosen one (fails on the code before: no button). Tabs and related lists (S-11): the
  probes' page has "All" and "Spare probes", the tab reads `spare=true` and hides the Spare filter; the trailer's detail
  lists its probes under an `h2` with `trailer=["t1"]`, and leaves out a related list the roles may not read. 135 passed
  (was 121).
* All packages: tarol-admin 7, tarol-client 61 (8 skipped), tarol-codegen 55 (2 skipped), tarol-components 135,
  tarol-design 39, tarol-oidc 36 (5 skipped), tarol-svelte 76.

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
|---|---|---|---|
| tarol-screens | "Let users enter the sensor policies of an asset type" | nothing: `CommandForm` edits the list of records | an `inputs` override with a hand-written row editor |
| tarol-screens | "Show the placements of a flow on its page" | nothing: the detail shows the list of records as a table | a `values` override joining the records into text |
| tarol-screens | "A 'needs attention' page with a count in the navigation" | `findings={{ route: '/findings', title, count: { code: [...] } }}` | a hand-written page with its own timer and message lookup |
| tarol-screens | "Translate the navigation group 'Assets'" | `navigation group "Assets" en "Assets" de "Anlagen"` in the model (`nav.Assets`) | a `nav` override with hand-written groups |
| tarol-codegen | "Read the list after another client's change" | `api.queries.x(query, { readAfter: result.position })` | `client.read(requests.x().path, …)` |

## Verification

* **[verified]** format check, build, lint (0 warnings), typecheck (every package and app: 0 errors, 0 warnings), every
  package's tests (numbers above), `pnpm size` (with the budgets of SV-39), `pnpm check:packages` (check-text: 40
  components, 0 literal texts; contrast; deps), `pnpm api:update` (reports of tarol-codegen and tarol-components),
  `eng:test` 20 of 20. `apps/screens`, `apps/docs` and `tarol-admin` regenerated their clients with the new codegen.
* The browser tests ran with the container's pre-installed Chromium (the lockfile's Playwright wants build 1255, the
  container has 1243; a local config under `node_modules`, nothing committed), as in steps 13 to 17.
* **[verified]** The docs app's catalogue has a page for `Findings`, `RecordFields` and `RecordTable` (examples on the
  demo auctions; the demo client answers `GET /findings`): the project `catalogue` passes, 91 of 91, axe 0, in the
  container's Chromium. Their 12 visual baselines come from the CI container (docs-app.md, "New components").
* **[unverified]** The e2e suites against the samples (Docker is not used for them here).
* ThermoSphere's portal against these packages: see its `docs/14-implementation/gaps.md` (gaps 39, 40) and PROGRESS.
