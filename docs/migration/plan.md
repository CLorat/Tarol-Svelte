# Plan: tarol-svelte

tarol-svelte is new, so there is nothing to migrate. Its "migration" is from the backend contract to a browser client,
one package family per step, built the way Tarol-Net was: a design session first (this PR), owner decisions
([decisions.md](decisions.md), prefix **SV-**), then small PRs with a measured choice each.

The backend is `CLorat/Tarol-Net@main`, verified on 2026-11-19 at `73b35ff`:
* step 17 (release) is merged, including 17F; step 18 (global search) is merged (#78, #82, #83);
* `v0.1.0-preview.1` is **published** as a GitHub pre-release (2026-11-18T14:06:55Z);
* 29 packable projects (28 packages plus the meta-package `Tarol`), 106 test projects with 1,463 `[Fact]`/`[Theory]`
  attributes, and 28 AOT smoke apps (counted by `find`/`grep` in `src` and `tests` [verified]);
* the sample `samples/Sagas` builds with SDK 11.0.100 and starts through its Aspire AppHost in this session's container
  (PostgreSQL 18.3, NATS 2.14, Zitadel v4.20.3; `/health/ready` 200) [verified].

## Status

| # | Step | Packages | Evaluation | Waits for | Status |
|---|---|---|---|---|---|
| 0 | Design | — | this file, [philosophy](../architecture/philosophy.md), [overview](../architecture/overview.md), [backend changes](../backend/changes.md) | — | merged (#1) |
| 1 | Foundation | workspace, CI, release skeleton | [foundation.md](foundation.md) | — | merged (#2): pnpm workspace, TS 6 strict, ESLint/Prettier, Vitest, check-deps (6 tests), CI, CodeQL, Dependabot |
| 2 | Client core | `@clorat/tarol-client` (+ `/push`) | [client.md](client.md) | — (BC-2 closed) | merged (#3): 36 unit + 6 contract tests against the sample, core 1.96 KB, push 1.35 KB gzip; step 12: push against the real hub (B2), hub refusals as codes, request ids, field details (A1) |
| 3 | Svelte bindings | `@clorat/tarol-svelte` | [svelte.md](svelte.md) | — | merged (#4): `query`, `list`, `changeForm`, `live`; 25 tests in Chromium; 2.62 KB gzip compiled; optimistic changes follow with step 4 |
| 4 | Design system and first components | `@clorat/tarol-design`, `@clorat/tarol-components` (`DataTable`, form fields, `Dialog`, `Toaster`, `QueryState`, `AppShell`) | [design.md](design.md) | — | merged (#5): tokens + 10 primitives + 5 components, 21 tests in Chromium with axe (0 violations), contrast and literal-text checks; visual regression moves to step 9 |
| 5 | Typed client generator | `@clorat/tarol-codegen` | [codegen.md](codegen.md) | — (BC-3, BC-4 closed) | merged (#6): 12 unit + 2 contract tests; the live document generates the committed snapshot; 489 B gzip for 6 entries; step 12 B5: kinds, error codes, ids and rules from the `x-tarol-*` extensions |
| 6 | Auth | `@clorat/tarol-oidc` (+ `/zitadel`, `/entra-id`) | [oidc.md](oidc.md) | — (BC-9 closed; BC-18 closed, Tarol-Net #109) | built (PR 6): `createOidc` + `/zitadel`; 29 unit + 3 contract tests; 7.77 KB gzip (8.19 KB with the preset); browser login against Zitadel waits for BC-9; step 12 B3: browser login against the sample's PKCE app, contract tests sign ada and ben in; `/entra-id` preset (§7 of the note): 20 unit + 8 Testcontainers tests |
| 7 | More components | combobox, menu, tabs, date field, search box, detail layout | [design.md](design.md) §7 | — (BC-8 closed) | part 1 built (PR 7a): `Combobox`, `MenuButton`, `Tabs`, `DateField`; 11 tests in Chromium, axe 0; Combobox budget 3 KB (2.99 KB). Part 2 built (PR 7b): `DataTable` grid keys, `DetailLayout`, `SearchBox` (titles only until BC-8), optimistic `changeForm`; 7 + 7 tests; step 12 A2: snippets as text with the matches marked |
| 8 | End-to-end | Playwright against `samples/Sagas`; INP, CLS; visual regression (SV-12) | [e2e.md](e2e.md) | — (BC-1, BC-2, BC-9 closed; BC-18 closed, Tarol-Net #109) | built (PR 8): `apps/docs` example screens + Playwright against the sample: 7 scenarios pass, push is `fixme` (BC-2, BC-9); INP 16–24 ms, CLS 0; CI job `e2e`; step 12: cross-origin (B1), push (B2), browser login (B3), real expiry (B4), the real 400 (B6), admin (C): 15 scenarios, no `fixme` |
| 9 | Docs app | own Svelte + Vite catalogue (SV-11), runnable examples, GitHub Pages | [docs-app.md](docs-app.md) | — | built (PR 9): 21 component pages (live example, source, props from the types, keys), tokens, 5 guides; 58 catalogue tests (axe, CLS) in both themes; visual job with 84 screenshots, baselines from the CI container (none yet: no runner); GitHub Pages (SV-21): the catalogue only, `pages.yml` |
| 10 | Admin UI | `@clorat/tarol-admin` | [admin.md](admin.md) | — (BC-10 landed in Tarol-Net #91) | built (step 12 PR C): `AdminApp` (dead letters, projections, data subject), `adminEn`/`adminDe`, generated admin client; 7 component tests (axe 0), 2 e2e scenarios (ada, ben 403); 5.98 KB gzip (budget 6 KB, SV-18) |
| 11 | Release | `release.yml`, first tag by the owner | [release.md](release.md) | — | released (PR 11): `release.yml` (ci → pack → publish behind `release`, dry runs otherwise), `eng/release.mjs` with 6 tests; the first tag is the owner's; `tag.yml` (Actions → Tag) cuts it from `main`, first version `0.1.0-preview.2` (SV-20); **released 2026-11-21** by the owner (Tag run #1, Release run #8, 7 packages on GitHub Packages, dist-tag `next`; [release.md](release.md#the-first-release-010-preview2-2026-11-21)) |
| 12 | Backend fixes | adopt Tarol-Net #91 (BC-1 … BC-17), remove the client's limitations, build step 10 | [backend-fixes.md](backend-fixes.md) | — (BC-18 closed: Tarol-Net #109 merged) | built in two PRs: #15 (the note, A1 … B6: the contract and the client's limitations) and #25 (C: step 10; D: the sweep and the verification), one commit per part; open BC-19 … BC-22 |
| 13 | Keyed push topics (Tarol Atlas) | `@clorat/tarol-client` (`/push`), `@clorat/tarol-codegen`, `@clorat/tarol-svelte` | [app-events.md](app-events.md) | Tarol-Net application events (messaging.md §29) | built: `subscribe(topic, key, handler)`, generated `keyed` topics, `live(…, { key, onMessage })`, presence topics in codegen; push 1.74 KB gzip |
| 14 | List screen (Tarol Atlas) | `@clorat/tarol-components` (`DataTable` over `rows`, `ListScreen`, `toCsv`), `@clorat/tarol-design` (`Select`) | [list-screen.md](list-screen.md) | — | built: `DataTable` `rows` with client-side sort, `Column` `sortBy`/`text`/`wrap`, `ListScreen` (filters with "All", search, count, CSV with the formula guard), `Select` `anyLabel` and the caller's `onchange`; DataTable 3.85 KB gzip (was 3.36), ListScreen 5.42 KB |
| 15 | Graph (Tarol Atlas) | `@clorat/tarol-components` (`Graph`, `graphLayout`, `graphEdgePath`), `@clorat/tarol-design` (texts) | [graph.md](graph.md) | — | built: layered layout (cycles cut, longest-path layers, dummies for skipped layers, barycentre sweeps keeping the fewest crossings), boxes as links/buttons with a snippet, arrows with weight and a list, zoom and pan; Graph 5.51 KB gzip, graphLayout 2.30 KB; skill `tarol-graph` |
| 16 | Array query values (Tarol Atlas) | `@clorat/tarol-client` (`QueryValue`, `url`), `@clorat/tarol-codegen` (array query parameters, `qs`) | [array-query.md](array-query.md) | — (Tarol-Net N-19 set filters) | built: an array value repeats its key per element in order (`?tags=a&tags=b`), the read cache key with it; generated `readonly T[]` for array query parameters of scalars, objects refused; core 2.43 KB gzip (was 2.42) |
| 17 | Change history (Tarol Atlas) | `@clorat/tarol-svelte` (`changeHistory`), `@clorat/tarol-components` (`ChangeHistory`, `batchLabels`), `@clorat/tarol-design` (`Translate.has`, texts), e2e host with `MapAudit` | [change-history.md](change-history.md) | Tarol-Net #161, #164 (merged; e2e pins `main` `f218a22`); BC-27 closed, BC-28 recorded | built: ids chunked by the generated `limits` (server `maxItems`), pages merged newest first, `more()`, one change per event; ChangeHistory 4.59 kB gzip, changeHistory 2.81 kB; skill `tarol-change-history` |
| 18 | Screens from the model (Tarol Atlas) | `@clorat/tarol-components` (`ScreenApp`, `ScreenList`, `ScreenDetail`, `CommandForm`, `ReferenceField`), `@clorat/tarol-codegen` (`shapes`), `@clorat/tarol-svelte` (`errorFields`), `@clorat/tarol-design` (`TextField` `multiline`), `apps/screens` | [screens.md](screens.md) | Tarol-Language generator-ui (routes, action targets, `picker`, `errorFields`); SV-38 (run time from metadata) | built: hash router, default list, detail and forms from the manifest and `shapes`, overrides at every level; 26 component and unit tests, 8 e2e against the rentals host; ScreenApp 17.82 KB gzip; BC-29 … BC-32 recorded |
| 19 | ThermoSphere's requests (S-6 to S-12) | `@clorat/tarol-components` (`RecordFields`, `RecordTable`, `Findings`, navigation groups), `@clorat/tarol-codegen` (`record`, read options), `@clorat/tarol-design` (texts) | [thermosphere-requests.md](thermosphere-requests.md) | Tarol-Language (`nav.<group>`, row commands, tabs, related lists) | built: records in forms and details, a findings page with a count, group headings from the texts, commands on a row, tabs of fixed filters, related lists; budgets raised (SV-39, SV-41, decided) |
| 20 | Tarol Atlas's requests, round 2 | `@clorat/tarol-components`, `@clorat/tarol-design`, `@clorat/tarol-codegen` | [atlas-requests.md](atlas-requests.md) | — | built: related lists keyed by list and column and without their fixed column, `ListScreen` tabs, ScreenApp `navGroups`, the app's own findings (`extra`), `ScreenActions` and `humanize`/`text`, Combobox follows its value, a list's entries after its label, `<Operation>Row`; ScreenApp 24.05 kB gzip (SV-42) |
| 21 | ThermoSphere's requests, round 2 (S-8, S-13 to S-16) | `@clorat/tarol-components` (`notation`, `users`, `title`, `findings.icon`, the menu), `@clorat/tarol-design` (`Translate.locale`), `@clorat/tarol-codegen` (`duration`) | [thermosphere-requests-2.md](thermosphere-requests-2.md) | Tarol-Language (`users`, `title` in the manifest), Tarol-Net (`GET /users`, BC-33) | built: values in the app's locale and notation, durations in words, users by name, a detail's title, the findings icon, the menu's head, foot and closed state; ScreenApp 25.92 kB gzip, AppShell 2.65 kB (SV-43) |
| 22 | Findings pushed to the page (ThermoSphere gap 48, N-10) | `@clorat/tarol-components` (`FindingsPage.live`, `Findings`' `live`) | [findings-push.md](findings-push.md) | Tarol-Net (`FindingsChanged`, BC-34) | built: the findings page and count read again on the findings-changed topic, the timer stays for clock-only findings; ScreenApp 25.96 kB gzip |
| 23 | A list's filters as chips (Tarol Atlas, tablets) | `@clorat/tarol-components` (`ListScreen`, internal `FilterPanel`, `FilterChoice`), `@clorat/tarol-design` (texts) | [filter-chips.md](filter-chips.md) | — | built: a chip per filter with a menu of "All" and the values with their row counts (a sheet on phones), a find field above 8 values, "Clear filters"; 91 px above the first row on an iPad (was 249/308); AppShell's header fits a phone; ListScreen 8.63 kB gzip, ScreenApp 29.08 kB (SV-44) |
| 24 | Several values per filter, a query bar, ListScreen's row rule (Tarol Atlas 25, 26, 29) | `@clorat/tarol-components` (`ListFilter.multiple`, `ListScreen`'s `query`, `ListQuery`, `listRows`), `@clorat/tarol-design` (texts) | [list-query.md](list-query.md) | — | built: checkboxes in a filter's menu (OR within, AND across), a query bar with completion bound to the same state as the chips, ListScreen's rule exported; ListScreen 8.96 kB gzip, ScreenApp 29.44 kB, ListQuery 3.23 kB |
| 25 | Figures without rows, a list's tab in the route (Tarol Atlas 47, 48) | `@clorat/tarol-client` (`Page` facets), `@clorat/tarol-codegen` (`<List>Facets`, `shapes` facets), `@clorat/tarol-components` (`Figures`, `ScreenModel.figures`, `?tab=`), `@clorat/tarol-design` (texts) | [figures.md](figures.md) | Tarol-Net facet counts (BC-35, branch `claude/list-facets`); Tarol-Language `figures` (branch `claude/list-facets`) | built: figures from the backend's counts and facets, named as the list names values, linking to the list's tab; ScreenApp 30.94 kB gzip (budget 31.5 kB, SV-45) |
| 26 | Photos (Tarol-Net files FI-B, FI-D) | `@clorat/tarol-client` (`ChangeRequest.files`, `fileLink`), `@clorat/tarol-codegen` (`x-tarol-files`, file views), `@clorat/tarol-svelte` (`FileSize`/`FileType`, files in `changeForm`), `@clorat/tarol-design` (`PhotoInput`), `@clorat/tarol-components` (`PhotoField`, `CommandForm`) | [photos.md](photos.md) | Tarol-Net files (PRs #207, #209, merged); Tarol-Language `Photo` (the detail page's photo) | built: multipart changes, signed links, take or pick a photo with preview and scaling, file rules before sending; ScreenApp 31.73 kB gzip (budget 32 kB, SV-46) |
| 27 | A detail's photos (Tarol-Language `Photo`, D-69) | `@clorat/tarol-components` (`ReadModel.photos`, `PhotoModel`, `ScreenDetail`) | [detail-photos.md](detail-photos.md) | Tarol-Language #52 (merged) | built: each photo of a view the roles may read, through a signed link to its file view; ScreenApp 32.14 kB gzip (budget 32.5 kB, SV-47) |
| 28 | A field typed or scanned (S-21; Tarol-Language `scan`, D-68) | `@clorat/tarol-design` (`ScanInput`, texts), `@clorat/tarol-components` (`ScanField`, `FieldKind` `scan`, `ScreenAppModel.scans`, `CommandForm`) | [scan.md](scan.md) | Tarol-Language #52 (merged) | built: typing, keyboard scanners whose Enter moves on (Zebra DataWedge), the camera with `BarcodeDetector` on Android; ScanInput 4.96 kB gzip, ScreenApp 32.48 kB (budgets SV-48) |
| 29 | The stored photo on edit forms (Tarol-Language D-70) | `@clorat/tarol-design` (`PhotoInput`: the kept hint, `ui.photoKept`), `@clorat/tarol-components` (`CommandForm.photos`, `ScreenActions.photos`, `ScreenDetail`) | [edit-photos.md](edit-photos.md) | Tarol-Language D-70 (left out, an optional photo input keeps the stored photo) | built: a change opened on a detail shows the view's photo for its photo input of the same name, kept unless another is chosen; ThemeRoot 3.91 kB gzip (budget 4 kB, SV-50 proposed) |
| 30 | Tarol Workbook's requests (WS-6, 16, 17, 18, 20) | `@clorat/tarol-design` (`ScanInput`: `labelHidden`, `onscan` for Enter; `PhotoInput`: `compact`), `@clorat/tarol-components` (`ScreenApp.navPosition`), `@clorat/tarol-codegen` (a file view's `fields`) | [workbook-requests.md](workbook-requests.md) | none | built: no budget raised; `onscan` is called for Enter too |
| 31 | Operations (Tarol-Language D-75, S-22) | `@clorat/tarol-client` (`run`, `FileAnswer`, `saveFile`), `@clorat/tarol-codegen` (`x-tarol-kind: operation`) | [operations.md](operations.md) | Tarol-Net N-47 | built: `TarolClient` has the new member `run` |
| 32 | A request timeout (review finding SVC-14) | `@clorat/tarol-client` (`ClientOptions.timeout`, `fileTimeout`, `timeout` per call; the push negotiate and handshake) | [timeout.md](timeout.md) | none | built: a stalled attempt ends after 30 s (5 min with files) as a network failure; core 2.91 kB gzip (budget 3 kB) |
| 33 | A token provider that throws (review finding SVC-1) | `@clorat/tarol-client` (`TokenProvider.token` / `refresh` that throw or reject) | [token-failure.md](token-failure.md) | none | built: the client answers `Network` instead of throwing and sends nothing without the token; a kept offline read is answered from the store; core 2.98 kB gzip (budget 3 kB) |
| 34 | Read a whole list (review findings SVC-2, VIS-2, ATL-1, DATA-3) | `@clorat/tarol-client` (`readAll`, `Rows`), `@clorat/tarol-svelte` (`all`) | [read-all.md](read-all.md) | none | built: the pages are followed to the end, at most `max` rows (default 5000), `complete` / `truncated` say whether that was all; `readAll` 320 B gzip, `all` 1.53 kB (new budgets 0.5 kB and 2 kB) |
| 35 | A revalidated list keeps its loaded pages (review finding SVC-4) | `@clorat/tarol-svelte` (`list`) | [list-revalidation.md](list-revalidation.md) | none | built: a revalidation reads the pages loaded with `more()` again (at most 20) instead of dropping them; bindings 4.84 kB gzip (budget 5.25 kB) |
| 36 | The outbox sends what is stored during a send (Tarol Workbook WS-32 (a)) | `@clorat/tarol-client` (`createOutbox`) | [outbox-wakeup.md](outbox-wakeup.md) | none | built: a send takes the oldest pending entry until none is left; `submit` resolves with its own entry's attempt; a listener's `flush()` joins the send; outbox 1,495 B gzip (budget 1.5 kB) |
| 37 | The site menu on phones | `@clorat/tarol-components` (`AppShell`, `ScreenApp`) | [phone-menu.md](phone-menu.md) | none | built: below 40rem a menu button in the header opens the navigation full screen instead of stacking it above the page; AppShell 3.97 kB gzip (budget 4.25 kB, SV-51) |
| 38 | Offline data belongs to one person (security) | `@clorat/tarol-client` (`createOutbox`, `offlineReads`, `ChangeOptions.when`) | [offline-person.md](offline-person.md) | none | built: an entry is sent only with its own person's session; `clear(scope?)` works after the sign-out or rejects; outbox 1,697 B gzip (budget raised to 1.75 kB), core 2,998 B (budget 3 kB) |
| 39 | The generated client holds only the generator's code (security) | `@clorat/tarol-codegen` | [codegen-escaping.md](codegen-escaping.md) | none | built: every text of the document is escaped where it is written or refused with a `GenerateError`; ordinary documents give the same bytes |
| 40 | Tabs of screens, the app's own pages in the menu, groups that fold (Tarol Atlas) | `@clorat/tarol-components` (`ScreenApp`: `navigation.under`, `code`, `navFold`; `AppShell`) | [menu-tabs.md](menu-tabs.md) | Tarol-Language D-81, D-82 | built: a screen under another one is a tab of its page; ScreenApp 34.83 kB gzip, budget proposed at 35 kB (SV-53) |

Order: each step only needs the ones before it. Steps 2–5 are the first build PRs (definition of done of the design
session). The docs app starts small in step 4 (a page per component, used by the axe and screenshot tests) and becomes
the full catalogue in step 9.

## How a step is done

Definition of done for every package (the counterpart of Tarol-Net's conventions §8):

1. **Note**: `docs/migration/<step>.md` records the inventory, the candidates with measurements, the decisions, every
   public API or behaviour change, every suppression with its reason, and the verification output.
2. **Code**: TypeScript `strict` (plus `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`); no `any` in public types;
   ESLint and Prettier clean with warnings as errors; no suppression without a reason in the note.
3. **Public API**: the API Extractor report (`packages/<pkg>/api/<pkg>.api.md`) is generated by `pnpm api:update`, never
   written by hand; CI fails when it differs from the build.
4. **Tests**: unit (Vitest), component tests in a real browser (Vitest browser mode, Chromium) with axe, and type tests;
   counts in the note.
5. **Size**: `size-limit` budgets met (SV-15); the numbers in the note.
6. **Package shape**: `publint` and `attw` clean; ESM only; `sideEffects` set; `exports` for each entry.
7. **README** (npm readme) and **skill** `packages/<pkg>/skills/tarol-<topic>/SKILL.md` (shipped in the tarball), plus an
   evaluation checklist for the skill in the note.
8. **Docs**: CHANGELOG `[Unreleased]`, plan status, and the docs app page when the package has UI.
9. **Verification recorded** in the PR: lint, type-check, unit and component tests (counts), size budgets, e2e against the
   sample (once step 8 exists), build of every package.

## Pull requests

* One clear feature per PR: one step, or one self-contained part of it. Title `<area>: <what>`.
* The body follows `.github/pull_request_template.md` (added in step 1; a copy of Tarol-Net's with the frontend checks and
  one line per principle in [philosophy.md](../architecture/philosophy.md)).
* **Stacked PRs**: when PR B is based on PR A's branch, retarget B to `main` **before** A is merged (Tarol-Net step 17:
  two PRs landed in their base branches by mistake).
* Commits are small, with an imperative subject (`client: map problems to violations`) and a body that explains why.
* The session never merges, never creates tags, never publishes a package by hand (SV-52), and never changes the licence.

## Lessons carried over from Tarol-Net

* **Edits by script** assert every anchor (`assert old in s`).
* **A flaky test that fails twice is a bug**: reproduce it deterministically first (the SignalR reconnect flake was the
  restart-loop bug #71).
* **Timing tests** wait for events, never for a wall clock (fake timers in Vitest, `expect.poll` in Playwright).
* **Public API reports** are generated by the tool.
* **The session's worker restarts and kills background jobs**: commit and push after every green step; long work runs
  through a resumable script with a marker file per step, started with `setsid nohup`. (Seen twice in the design session:
  the Docker daemon and an AppHost were killed.)
* **Publishing**: a package name already linked to another repository gets a 403 on publish; check names before the first
  tag (SV-14: none exist yet).
