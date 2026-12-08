# Tarol Atlas's requests (round 2)

Tarol Atlas (CLorat/Tarol-Atlas, `catalogue/ui`) wrote around what the default screens could not do; its requests are in
its `docs/upstream-suggestions.md`, section "Tarol-Svelte". This step builds those still open in 0.1.0-preview.19. Every
public API or behaviour change is listed here. Labels as in the [philosophy](../architecture/philosophy.md). Each item
was reproduced by a test that failed before the change (named per item; the failure was proven once by running the test
on the code before).

| Request | What | Here |
| --- | --- | --- |
| 7 | A type for a list's row, findings included (`tarol-codegen`) | built (`<Operation>Row`) |
| 8 | The model's commands on a page of one's own; `humanize`, `text` | built (`ScreenActions`) |
| 11, 13 | A reference picker shows no name for a value it didn't choose; a list's chips before its label; a list marked required | built |
| 15 | Two related lists of one list break a detail page | built |
| 16 | ListScreen takes no tabs | built |
| 17 | An app's own navigation entries can't join a group | built (`navGroups`) |
| 18 | The findings page shows only the server's findings | built (`extra`) |
| 19 | A related list shows every column of its list | built for the fixed column; derived filter columns: see below |

## 15: two related lists of one list

**Finding confirmed.** ScreenDetail keyed its related lists by `request`; a view listing one list twice (`related Links
by source`, `related Links by target`) has two entries with that key, Svelte throws `each_key_duplicate` and the page
shows nothing.

**Change.** The related lists are keyed by `request` and `column`.

**[verified]** `tarol-components/test/records.test.ts`, "shows two related lists of one list, each by its own column": the
fixture's trailer lists its probes by `trailer` and by `home`; each region shows its own rows and the list is read with
`home=["t1"]`. Before the change every detail test of the file failed with `each_key_duplicate`.

## 19: a related list's columns

**Finding confirmed.** A related list (`ScreenList` with `fixed`) showed every column of its list, also the one the page
fixes: on a framework's page each component row said "Uses frameworks: PostgreSQL".

**Change.** `ScreenList` with `fixed` leaves out each fixed column and each column copied through it (`copies`: a
`system.name` when `system` is fixed); the first remaining column links to the row's detail. Its own page (no `fixed`)
shows every column as before.

**Derived filter columns: not done.** The manifest cannot tell them: `ReadModel.columns` lists the visible columns and
`shapes` the filters, and a column that is also a filter is often one a person wants to see (`state`). In Atlas's case the
derived column (`usesFrameworks`) is the one the related list is fixed by, so it is left out now. A list that shows a
derived column only to filter by it should leave it out of its `columns` in the model (a Tarol-Language question, as the
request says). A record column in a list cell stays inline text (`Framework: PostgreSQL; Major: 16`).

**[verified]** `records.test.ts`, "leaves out the column a related list is fixed by": the list by `trailer` has no "On
trailer" header and the list by `home` no "Home" header; the probes' own page has both. It failed on the code before
(the header was there).

## 16: tabs on ListScreen

**Finding confirmed.** The model's tabs (`tab "firewall" Links where state = Active`) reached only ScreenList over a
server list. Atlas's pages that compute their rows render ListScreen and drew tarol-design's `Tabs` themselves
(`LandscapeList.svelte`, about 25 lines).

**Change.** `ListScreenProps` takes `tabs` (the manifest's `ListTabModel`s), `tab` (bindable, the selected key, `*` for
"All", the default) and `tabText` (a tab's text; default: its `label` from the messages when the catalogue has it,
`Translate.has`, else its key in words). With tabs, ListScreen renders `Tabs` labelled by its title: "All" (`ui.allRows`)
and each tab, the list inside the panel. A tab hides the filters whose key its `query` names. Over `rows` it keeps the
rows whose filter of that key has the tab's value (one of its values when the value is a set; compared as text, as the
filter's `values` are texts), so the count and the CSV are the tab's rows; a key with no filter of `values` keeps every
row. Over a `list` ListScreen cannot change the query: the caller reads the selected tab's `query` into it (`bind:tab`).
ScreenList now does exactly that and lets ListScreen draw the tabs and hide their filters (before: its own `Tabs` around
ListScreen); what it renders and reads is unchanged (the S-11 test passes as it was).

**[verified]** `tarol-components/test/list-screen.test.ts`, "shows the tabs": over four rows, "On Svelte" (a label from
the messages) keeps the two with Svelte ("2 of 2") and hides the Framework filter, the bound `tab` is `svelte`; a tab
without a text is named by its key in words and with a set of values keeps the rows having one of them; "All" shows four
again; axe 0. It failed on the code before (no tab list).

## 17: an app's own entries in a navigation group

**Finding confirmed.** ScreenApp rendered `nav` (the app's `<li>` entries) before the model's screens and groups, so
Atlas's "Databases and shares" page stood above the groups instead of in "Landscape".

**Change.** ScreenApp takes `navGroups`: the model's group name → a snippet of `<li>` entries, rendered inside that
group's list after its screens. A name no screen the roles may open is in still gets its group (heading `nav.<group>`,
else the name), after the model's groups, so an entry doesn't vanish with a role. `nav` is unchanged (entries before the
screens). Chosen over a group per `routes` entry: a route has no title or link text, and the snippet keeps the app's
entries as free as `nav`'s.

**[verified]** `records.test.ts`, "puts the app's own entries into a navigation group": the "Fleet assets" group lists
Trailers, Trailer kinds, Probe types, then the app's Depots; a "Reports" group the model doesn't have holds the app's
entry alone; axe 0. It failed on the code before (no Depots in the group).

## 18: findings the app computes

**Finding confirmed** [verified by reading] `Findings.svelte`, `ScreenApp.svelte` (0.1.0-preview.19): the page listed
`requests.tarolFindings` only, and the navigation's count was the backend's `total` for `count` (`count=true`, one row).
Atlas computes 13 of its 23 findings in the browser (among them both errors of its seed), so with `findings` its count
would read 0.

**Change.**

* `Findings` takes `extra` (findings of the backend's shape: `code`, `severity`, `aggregate`, `id`, `values`, a message
  under `finding.<code>`). Those that pass the page's `filter` (`code`, `severity`, `aggregate` as a value or a set, `id`;
  `limit` applies to the backend's only) join the backend's in its order: severity (errors first), aggregate, code, id
  (Tarol-Net `Findings.Order`; a Guid's order equals its text's, lower case). An extra finding with the code, aggregate
  and id of one the backend answered is shown once. The list's rows are keyed by code, aggregate and id (before: code
  and id).
* `FindingsPage.extra` (ScreenApp's `findings`): passed to the page, and the navigation's count adds the extra findings
  that pass `count` (default: the errors) to the backend's total. The count cannot leave out an extra finding the backend
  has too (it reads one row), so an app passes only findings the backend doesn't have.

**[verified]** `records.test.ts`, "merges the app's own findings into the page": with an app's error and info, the count
is 3 (the backend's error and warning and the app's error; the info is not counted), the page lists Error, Error, Warning,
Info with the app's error first (aggregate `Depot` before `Trailer`) and its message from the texts; axe 0. It failed on
the code before (the count was 2). `screens.test.ts`: the merge order, a duplicate left out, the filter applied as the
backend does (`mergeFindings`, `findingPasses`: internal, not exported).

## 8: the model's commands on a page of one's own

**Finding confirmed** [verified by reading] `index.ts` (0.1.0-preview.19): `createActions` and `changeActions` were
exported, but no part that offers them, nor `humanize` or `text`; Atlas wrote `ScreenCommands.svelte` (114 lines).

**Change.**

* `ScreenActions` (new export): props `read` (the request name), `screen` (default: the first screen showing the read),
  `id` (a view's record), `view` (`{ value, version }`, a `query`). On a list read: the screen's creating commands
  (`createActions`) as buttons; on a view read: its changing commands on the aggregate (`changeActions`) as the "Actions"
  menu, without the commands the model puts on a record's rows (`rowActions`). The roles decide (`app.actions`). Each
  opens `CommandForm` in a `Dialog`: a change with the id parameter found as ScreenDetail finds it (`idParam`), starting
  from the view's values and sending its version; after a creation the new record's detail opens (this screen's view of
  the aggregate first, else `href`). `start(request, preset)` (an instance export, `bind:this`) opens a command's form with
  a row's values (`ScreenActionPreset`: `fixed`, `choices`, new export). Its label: `text(texts, [label],
  humanize(request))`, as before.
* `ScreenList` and `ScreenDetail` render their commands through it (before: each its own buttons or menu and Dialog). A
  detail's row buttons open their form through `start`; the Dialog now sits in the detail's header actions (it is a modal
  `<dialog>`, so nothing moves). One behaviour change: a creating command of another aggregate on a list's page opens the
  new record on the list's screen's view of that aggregate when it has one (before: any screen's, `href`); for the list's
  own aggregate nothing changes.
* `humanize` and `text` are exported from the package's index.

**[verified]** `records.test.ts`, "the model's commands on a page of one's own": a route of the app's own renders
`ScreenActions` for the list and for the view; "Define trailer" opens its form, sends the creation and opens
`#/trailers/t2`; the view's "Actions" menu offers "Rename" but not "Adjust" (a row command), the form starts from the
view's name and sends `{ name }` to the record's path; axe 0. They failed on the code before (no `ScreenActions` export).
Every test of ScreenList and ScreenDetail passes unchanged (creation, row commands, change forms), except that the row
command test now opens the detail's menu to see that "Adjust" is not in it (the fixture's detail got a "Rename" command).

## 11 and 13: reference pickers

**Findings confirmed.** tarol-design's `Combobox` set its text once, from the value at mount: a value set later (by another
input, 13) or chosen before its options arrived (a pre-filled form whose picker list loads, 11) was `aria-selected` with
an empty text box. ReferenceField drew a list's chosen entries above its Combobox, so above its label. CommandForm marked
a field required when its rules had `Required`, which tarol-codegen writes for every required member, also for a list,
where it only asks for the member: an empty list passes it (tarol-svelte `check`), so "(required)" was wrong.

**Changes.**

* `@clorat/tarol-design` `Combobox`: the text shows the label of the value whenever the value or its label changes from
  outside (a bound value set elsewhere, options that arrive later); typing changes neither, so a half-typed text stays
  until the field is left, as before. After a choice the text is the label of the value as the caller left it: a caller
  that takes the choice and empties the box (a list adding entries) gets an empty box at once (before: the chosen
  option's label until the field was left).
* `@clorat/tarol-components` `ReferenceField`: a list's chosen entries follow the field (label, box, then the entries).
* `CommandForm`: a list field is required (the label's "(required)", `aria-required`) only when its rules say it needs
  entries: `NotEmpty`, or `Count` with a minimum above 0. Other fields as before (`Required` or `NotEmpty`).

**[verified]** `tarol-design/test/widgets.test.ts`, "shows the label of a value set from outside or chosen before its
options arrived": a Combobox whose value is set before its options load shows "Berthe Morisot" once they arrive; a value
set by a button shows "Édouard Manet"; a half-typed text stays until Tab, then the label is back. Failed on the code
before (empty text). `tarol-components/test/records.test.ts`, "reference pickers": the detail's Rename form, pre-filled
from the view's `probe`, shows "Door switch" in the box (failed before: empty); the Define trailer form's list of probes
(`spares`, rule `Required`) is not marked required, a chosen probe is listed after the label and the box is empty again;
axe 0 (failed before: "Spares (required)", and with only the required fix the entries came before the label).

## 7: a type for a list's row

**Finding confirmed.** tarol-codegen wrote a list's result as `Page<…>` of the row schema's name, or of the item inline
when the document has no schema for it: `GET /findings` (Tarol-Net writes its item inline), so Atlas declared a
structural `ReportedFinding` of its own.

**Change.** For every list operation the module exports `export type <Operation>Row = <the item's type>;` (after its
query type) and reads `Page<<Operation>Row>` (`api.queries.x`, `client.read<…>`): `TarolFindingsRow` with `severity:
"Error" | "Warning" | "Info"`, `AuctionSearchRow = AuctionRow`. When the row schema already has that name (Tarol-Net
names a list's row `<List>Row`: the rentals' `InvoicesRow`) nothing is added; a schema of that name with another type is
a `GenerateError` (two declarations would not compile). The docs app's generated clients (`apps/docs/src/artflow`,
`src/history`) were regenerated; those of `apps/screens` and `tarol-admin` are unchanged (their rows are named so already,
or they have no list).

**[verified]** `tarol-codegen/test/generate.test.ts`, "a named row type per list operation": `VendorListRow = Vendor`,
an inline findings item as `TarolFindingsRow` and its page, no second `AuctionRow`, the clash refused, and a consumer
typed with `TarolFindingsRow` compiles under the strict settings. Failed on the code before (no such export, no error).
The reviewed snapshot (`test/__snapshots__/artflow.ts`) gains `AuctionSearchRow` and `MyAuctionsRow`.

## Bundle sizes **[verified]**

Measured with the packages' `size` scripts (Vite + Svelte compiler, production, tarol-design and Svelte external),
2026-12-08, on `main` (0.1.0-preview.19) and after this step:

| Entry | Before | After | Budget |
| --- | --- | --- | --- |
| tarol-components `ScreenApp` | 23.17 kB gzip, 19.86 kB brotli | 24.05 kB gzip, 20.5 kB brotli | 23.5 / 20 → **24.5 / 21 kB** (proposed SV-42) |
| tarol-components `ListScreen` | 5.5 kB gzip, 4.81 kB brotli | 5.94 kB gzip, 5.2 kB brotli | 6 / 6 kB |
| tarol-components `CommandForm` | 7.3 kB gzip | 7.34 kB gzip | 7.5 kB |
| tarol-design `Combobox` | 3.24 kB gzip | 3.27 kB gzip | 4.8 kB |
| tarol-design `ThemeRoot` | 3.55 kB gzip | 3.55 kB gzip | 3.6 kB |

ScreenApp per commit (gzip -9 of the same bundle, bytes): 23,038 on main; +11 (15), +23 (19), +227 (16: the tabs in
ListScreen, which ScreenList renders), +74 (17), +321 (18: the merge, the filter check and the count), +187 (8: the
shared ScreenActions; the two Dialogs it replaces were removed), +37 (11: the list's required rule), 23,918 in all.

**Proposed SV-42** (the owner's decision; not recorded in [decisions.md](decisions.md) until answered): raise ScreenApp
to 24.5 kB gzip / 21 kB brotli. The commit "size: raise ScreenApp's budget (proposed SV-42)" is separate so it can be
dropped or changed. Not chosen: loading `Findings` on demand (SV-39 measured that a split saves little, adds a request
and lets size-limit measure the entry without its chunks).

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
| --- | --- | --- | --- |
| tarol-screens | "Offer the model's create and change commands on our own systems page" | `<ScreenActions read="systems" />`, `<ScreenActions read="systemDetails" {id} view={detail} />` | copying ScreenDetail's id lookup, menu and Dialog |
| tarol-screens | "Put our Databases page into the Landscape group" | `navGroups={{ Landscape: databases }}` with an `<li>` | a `nav` entry above the groups, or a hand-written navigation |
| tarol-screens | "Show the findings we compute in the browser with the model's" | `findings={{ …, extra }}` (or `<Findings extra>`) | a page of one's own that drops the backend's count |
| tarol-components | "Tabs on a list whose rows the page computes" | `<ListScreen {rows} tabs={read.tabs} bind:tab>` | drawing `Tabs` and filtering the rows by hand |
| tarol-codegen | "Keep the findings in our snapshot type" | `TarolFindingsRow` from the generated module | a structural copy of the finding's shape |

## Tests and verification

* **[verified]** `NODE_AUTH_TOKEN=x pnpm verify` passes (format, build, lint 0 warnings, typecheck, tests, size with the
  proposed SV-42 budget, package checks with the docs app's props and the generated clients, API reports, `eng:test` 20
  of 20). Tests per package: tarol-admin 7, tarol-client 61 (8 skipped), tarol-codegen 59 (2 skipped; was 56),
  tarol-components 148 (was 137), tarol-design 40 (was 39), tarol-oidc 36 (5 skipped), tarol-svelte 76.
* API reports regenerated with `pnpm api:update` (tarol-components: `ListScreenProps.tabs`/`tab`/`tabText`,
  `ScreenAppProps.navGroups`, `FindingsPage.extra`, `ScreenActions`, `ScreenActionPreset`, `humanize`, `text`).
* The browser tests ran with the container's pre-installed Chromium (build 1243; the lockfile's Playwright wants 1255),
  through a local `PLAYWRIGHT_BROWSERS_PATH` outside the repository, nothing committed.
* **Not done here:** a docs app catalogue page for `ScreenActions` and its visual baselines (they come from the CI
  container, SV-22); the e2e suites against the samples (Docker not used). **[unverified]** Atlas's catalogue on these
  packages: it can drop `ScreenCommands.svelte`, the tab code of `LandscapeList.svelte`, its own nav entry for "Databases
  and shares" and (once its findings page takes `extra`) its findings page and `ReportedFinding`.
