# Step 17: the change history (Tarol Atlas)

Tarol.Audit gives every Tarol app a change log: one row per changed field, with the actor, the time and the values
before and after (`MapAudit`). Showing it was each app's job. Tarol Atlas's catalogue writes it by hand
(`catalogue/ui/src/lib/history.ts`, 90 lines, and about 50 lines of `SystemDetail.svelte`); the request is Tarol Atlas's
`catalogue/docs/upstream/tarol-svelte-05-change-history.md` (branch `claude/inspiring-newton-c8cinr`) **[verified by
reading]**. This step builds a loader in `@clorat/tarol-svelte` and a component in `@clorat/tarol-components`, from
Tarol-Net's `src/Audit/Tarol.Audit` at `main` `c9acfe0` (CLorat/Tarol-Net#161: `target` as an array of ids). Labels as
in the [philosophy](../architecture/philosophy.md).

## The backend, read from its code **[verified by reading]**, checked on the wire **[verified]**

* `MapAudit(pattern, policy)` maps `GET {pattern}?target=…&target=…&after=&limit=` (`AuditEndpoints.cs`); the OpenAPI
  document describes `target` as an array of uuids since #161, so tarol-codegen generates
  `TarolAuditQuery.target?: readonly string[]` and the client repeats the key (step 16).
* `AuditQuery.MaxTargets = 100`, `MaxLimit = 200`, default limit 50; more than 100 targets is a 400
  `Invalid.Field("target", "Range", …)` (`AuditLog.cs:45`). The maximum is **not** in the OpenAPI document except as
  prose, and `x-tarol-constants` holds only an app's `[ContractConstant]`s: BC-27, since closed by Tarol-Net #164 (see
  "The server's bounds" below).
* `AuditRow`: `id, at, kind (Created | Changed | Removed | Read | Denied), actor { kind, id, onBehalfOf? }, streamType,
  target, stream, event?, field?, before, after`; keyset paging with `after` / `next`, newest first.
* The event is the stored alias: `snake(root)[.snake(entity)].snake(event)` (`item.was_retired`,
  `rental.damage.reported`); a lifecycle step has a row without a field.
* An erased or withheld personal value is `null` on the wire, the same as a value that was empty: BC-28.
* The audit projection is behind the commit; a read with `Tarol-Read-After` waits for it (checked on the test host:
  without it, the rename's row was missing in the first read).

## The gaps of the stop-gap, confirmed in its code **[verified by reading]**

| Gap | Where | Fixed by |
|---|---|---|
| Builds `target=a&target=b` itself | `history.ts` `readHistory` | the generated read takes an array (step 16, #161) |
| A page of 200 rows per chunk; "more" shown but never loaded | `readHistory` returns `more` | `more()` follows each request's `next` |
| Rows of all chunks concatenated: a newer row of chunk 2 can sit behind an older one of chunk 1's next page | `readHistory` | `mergePages`: rows are shown only down to the newest last row of a request with more |
| Sorted by the `at` text | `changes()` | by the instant (offsets, 7 fraction digits), then id |
| Event name strips the stream type; labels hand-written | `changes()`, `SystemDetail.svelte` | message ids `event.<Stream>[.<Entity>].<Event>`, `field.<Owner>.<field>`, `enum.<Type>.<Value>` |
| `onBehalfOf` as "id (id)" | `changes()` | "`actor` on behalf of `user`", both named by `label` |
| Records as JSON, ids named only from loaded lists | `SystemDetail.svelte` | key/value records, an async or batched `label(id)` |
| A failed chunk throws | `readHistory` | the violation and request id in QueryState, `role="alert"` |

## Changes (every public API and behaviour change)

### `@clorat/tarol-svelte`

* New `changeHistory(read, targets, options)`: `read` is the generated audit read (`requests.tarolAudit`), `targets` a
  function returning the ids or `null`. Options: those of `query`/`list` (`live`, `revalidateOnFocus`,
  `revalidateOnChange`, `tarol`), `limits` (the generated `limits.tarolAudit`), `maxTargets` (default
  `limits.target.maxItems`, else 100), `limit` (default 50), `access` (keep
  `Read`/`Denied`, default `false`). State: `items` (changes), `hasMore`, `loading`, `ready`, `violation`, `requestId`,
  `stale`, `more()`, `refresh()`.
* New pure functions `chunkTargets`, `compareRows`, `mergePages`, `toChanges`; types `HistoryRow`, `HistoryQuery`,
  `Change`, `ChangedField`, `ChangeHistory`, `ChangeHistoryOptions`.
* `HistoryRow.withheld?: readonly ('before' | 'after')[]` is read when the server sends it (BC-28) and becomes
  `ChangedField.beforeWithheld` / `afterWithheld`; until then both are `false`.
* Internal (not exported from the package): the read loop of `query`/`list` (`track`) takes an optional
  `accepts(subject)` on its source, so a history revalidates on a message about any of its ids or a stream it shows. A
  `query` or `list` without it behaves as before (+20 B gzip in the bindings bundle).

### `@clorat/tarol-components`

* New `ChangeHistory` (props `ChangeHistoryProps`: `history`, `label`, `enums`, `locale`, `showTarget`, `title`, `rows`,
  snippets `change`, `value`, `empty`; types `ChangeTexts`, `ChangeValue`). An ordered list (`<ol>` named by `title`,
  default "Change history"), each change with `<time datetime>`, the actor (and on whose behalf), the event, "created" /
  "removed", the fields with before "→ to" after ("→" hidden from assistive technology, "to" visually hidden); a
  creation shows only the values set. Values: `null` "—", booleans yes/no, numbers and dates (`YYYY-MM-DD`, in UTC) and
  date-times in `locale`, UUIDs by `label`, enum values from `enum.<Type>.<Value>` via `enums`, arrays as a list, records
  as a `<dl>`, a withheld side as "withheld" in `<em>`. Loading (`rows` change-sized skeletons), empty and error states
  through QueryState; "Load more" while `hasMore`.
* New `batchLabels(load)` (one call for the ids asked in the same tick, each id once, a failed id asked again),
  `changeEventId`, `changeFieldId`, `changeOwner`, `readableName`, `readableEvent`.

### `@clorat/tarol-design`

* `Translate` gains an optional `has(id)`: whether a catalogue has the exact id, without the code fallbacks
  (`translator()` and the ThemeRoot context provide it). A hand-written `Translate` without it still type-checks;
  ChangeHistory then compares `t(id) !== id`.
* New texts (en, de): `ui.history`, `ui.historyTo`, `ui.historyCreated`, `ui.historyRemoved`, `ui.historyOnBehalfOf`,
  `ui.historyChange`, `ui.historySet`, `ui.historyNone`, `ui.historyWithheld`, `ui.historyEmpty`, `ui.historyTrue`,
  `ui.historyFalse`, `ui.historyTarget`.

### `apps/docs` and CI

* `e2e/history-host`: a Tarol-Net app built from source (`TAROL_NET`, default the sibling checkout) with one aggregate
  `Item` (`Opened(Name, Kind, Tags)`, `Renamed(Name)`, `WasRetired`), in-memory store and audit, a bearer scheme that
  takes the user name as the token, CORS for the docs app, `MapAudit("/history", "audit:read")`.
* `history.html`: an item page with the generated client (`src/history/api.ts`, checked by `check:package`),
  `changeHistory` and `ChangeHistory`.
* Playwright projects `history host` (starts the host unless `TAROL_HISTORY_URL` is set or one answers) and `history`;
  `pnpm e2e` runs them. The CI e2e job builds and starts the host and pins Tarol-Net at `f218a22` (main after #164;
  was `b2fe649`; between them no sample changed: `git diff --stat b2fe649 f218a22 -- samples` is empty).
* The catalogue's in-memory client answers `GET /history`; a ChangeHistory page.

## The server's bounds (BC-27, Tarol-Net #164)

Tarol-Net #164 (merged 2026-12-06, `main` `f218a22`) publishes `maxItems: 100` on the audit's `target` and `minimum: 1`,
`maximum: 200` on `limit` **[verified on the host's `/openapi/v1.json`]**. Taken up here:

* `@clorat/tarol-codegen`: a new export `limits` with each read's query bounds, numbers (Tarol-Net writes `minimum` and
  `maximum` as strings), e.g. `limits.tarolAudit = { target: { maxItems: 100 }, limit: { minimum: 1, maximum: 200 } }`;
  a bound that is not a number is a `GenerateError`; no export when no read has bounds, so ArtFlow's and the admin's
  generated files are unchanged.
* `@clorat/tarol-svelte`: `ChangeHistoryOptions.limits` (`HistoryLimits`): the chunk size is `target.maxItems`, the
  page size is clamped to `limit.minimum … limit.maximum`.
* `apps/docs`: `src/history/openapi.json` from the host built at `f218a22` (only the three bounds differ),
  `api.ts` regenerated, the page passes `limits.tarolAudit`.
* Tests **[verified]**: codegen "exports maxItems, minimum and maximum …" (typechecks with `changeHistory`) and "writes no
  limits without bounds, and refuses …"; loader "splits and pages by the bounds the server publishes" (250 ids,
  `maxItems` 40 → 7 requests; `limit` 500 sent as 30). Each fails when broken: codegen without `maxItems`; codegen
  copying the string (`minimum: 1.0`); loader ignoring `maxItems`; loader not clamping `limit`.

## Decisions

* **Message ids.** The brief proposes `event.<StreamType>.<Event>` and `field.<StreamType>.<field>`. The component
  uses the stored alias's segments in PascalCase: `item.marked_overdue` → `event.Item.MarkedOverdue`, an entity's
  `rental.damage.reported` → `event.Rental.Damage.Reported`; fields belong to their owner, the entity for an entity
  event (`field.Damage.kind`), else the aggregate (`field.Rental.note`). These are the ids the forms already use
  (`field.<Type>.<field>`), so one text serves the form and the history; Tarol-Language generates them (its PR).
* **Readable fallback, never the raw id.** A missing message shows `marked overdue` / `amount due`.
* **Never half an event, never a row out of order.** Each request's rows are shown down to the newest last row among
  requests that have more; `more()` reads the next page of each of those only.
* **Withheld is the server's word.** `null` is shown as "—"; "withheld" only when the row says so (BC-28). The client
  does not guess from the field name.
* **Revalidation like a list.** Focus, own changes (with `Tarol-Read-After`) and `live` topics; a message about another
  object is skipped, unless it is about a stream the history already shows (an entity's aggregate).
* **The chunk size comes from the server** (`limits.tarolAudit.target.maxItems`, BC-27 / Tarol-Net #164), `maxTargets` overrides it; the loader
  never works around a refusal by retrying with smaller chunks.
* **Non-generic component.** A generic `ChangeHistory<R>` tripped `no-unnecessary-type-arguments` at every use; the
  history's type is `ChangeHistory` (default row type). The loader stays generic.

Suppressions: one, `HistoryQuery` is a type alias, not an interface (`@typescript-eslint/consistent-type-definitions`),
because an interface is not assignable to the read's query record (`Record<string, QueryValue>`), which the generated
read requires; the reason is in the code.

## Size **[verified]**

`pnpm size` (size-limit), gzip / brotli:

| Bundle | gzip / brotli | Budget |
|---|---|---|
| tarol-svelte bindings (unchanged API) | 4.43 / 3.95 kB (main 4,411 → 4,431 B gzip: `accepts`) | 5.25 kB |
| `changeHistory` with `setTarol` (the read loop of `query`) | 2.81 / 2.51 kB (2.76 / 2.47 before `limits`) | 3.25 kB (new) |
| `ChangeHistory` (with QueryState; tarol-design external) | 4.59 / 3.96 kB | 5 kB (new) |
| tarol-design `ThemeRoot` (with Toaster, messages de+en) | 3.36 kB gzip (main 3.17: 13 texts in two languages, `has`) | 3.5 kB (was 3.25) |
| `DetailLayout` (a detail page without the history) | 2.26 kB gzip | 2.5 kB |
| `DetailLayout` + `ChangeHistory` (with the history) | 5.26 kB gzip | 5.5 kB (new) |

A detail page with its history costs **3.0 kB gzip** more in components plus 2.8 kB for the loader. Apps that do not
import them pay nothing (tree-shaken: the bindings bundle grew by the 20 B of `accepts` only).

## Tests **[verified]**

* `tarol-svelte/test/history.svelte.test.ts` (9): 250 targets → requests of 100, 100, 50, merged newest first; paging
  with `after` and the frontier (only the request with more reads on); Read/Denied out, in with `access`; grouping, a
  lifecycle step without fields, on-behalf-of; withheld marks; order by instant (offsets, 7 digits) then id; a push
  about t1 reads again with its position (`readAfter` `7.1`), one about another subject does not; targets from
  `$state` (null reads nothing); a violation with its request id.
* `tarol-components/test/history.test.ts` (9, Chromium): labels from messages and readable fallbacks, an enum, a list,
  a record, a date, axe 0; German numbers and dates ("1.200 → zu 1.500,5", "24.12.2026", "angelegt"); an async label
  asked once per id, `showTarget` ("Webshop/shop-api: Renamed"), "importer on behalf of Ada Lovelace"; `batchLabels`
  calls `[['a','b'],['c']]`; withheld "first name: withheld → to withheld" and "note: x → to —"; Load more (`after`
  `undefined`, `2`, `4`); `role="alert"` with the reference, axe 0, and "No changes yet."; the `change` snippet; the
  message ids.
* `apps/docs/e2e/history.spec.ts` against `history-host`: open an item, rename it to "Desk lamp", retire it: three
  changes newest first, "Item Lamp: Opened" with created, "Kind: Lamp" (enum), "Name: Lamp", "Tags: new, cheap";
  "Renamed" with "Name: Lamp → to Desk lamp"; "Retired" without fields; axe 0.
* Catalogue e2e: 74 of 74, ChangeHistory in both themes axe 0 and CLS ≤ 0.01. It first failed with CLS 0.02 (QueryState's
  2.5rem skeletons were shorter than changes): hence `rows` and change-sized skeletons.

### Each check shown to fail when broken **[verified]**

| Mutation | Fails |
|---|---|
| no chunking (`chunkTargets(ids, 100000)`) | "250 targets → 3 requests" (the fake server refuses > 100 like `AuditLog.cs`), "pages each request" |
| frontier cut removed | "never shows a row a request with more could still precede" |
| Read/Denied filter removed | "leaves Read and Denied out" |
| the row id in the grouping key | "groups one event into one change" |
| `accepts` always true / `live` ignored | "reads again on a change event … not for others" |
| order by the `at` text / sub-millisecond digits dropped | "orders by the recorded time" (its first version stayed green and was rewritten with offsets and ids) |
| messages ignored (`known` false) | labels, async label and snippet tests |
| label result dropped | "names ids by an async label" |
| withheld ignored | "shows a value the server withheld" |
| Load more hidden | "appends older changes" |
| `role="alert"` removed from QueryState | "shows a failure as an alert" |
| created tag colour `#eee` | axe `color-contrast` |
| dates as text | labels and locale tests |
| `batchLabels` flushes per id | "batches labels" |
| e2e: event id without PascalCase | "Item Lamp: opened" instead of "Opened" |
| e2e: `revalidateOnChange: false` | after Rename still 1 change |

## Skill evaluation checklist

| Skill | Task | Expected API | Mistake to avoid |
|---|---|---|---|
| tarol-change-history | "Show the history of this item on its page" | `changeHistory(requests.tarolAudit, () => [id])`, `<ChangeHistory {history} />` | a hand-written fetch of `/history`, rows shown one per field |
| tarol-change-history | "A system page with its components' changes too" | all ids in one `changeHistory`, `showTarget` | one history per component, or chunking by hand |
| tarol-change-history | "Names instead of ids, from one request" | `label={batchLabels(load)}` | a request per id, loading every list first |
| tarol-change-history | "Translate the events and fields" | messages `event.Item.Renamed`, `field.Item.name`, `enum.ItemKind.Light`, `enums={fieldEnums}` | labels in the page's code, keys like `history.renamed` |
| tarol-change-history | "An access log with reads and refusals" | `changeHistory(…, { access: true })` | a second loader without the filter |
| tarol-change-history | "Show a text diff for long fields" | the `value` snippet (`side`, `withheld`) | replacing the component |
| tarol-design | "Show my own text when no message exists" | `t.has?.(id)` | comparing `t(id)` with the id after a code fallback |

## Verification

* **[verified]** `pnpm verify` exit 0 (format, build, lint, typecheck, test, size, package checks, API reports, eng
  tests): Vitest 36 files passed, 3 skipped; 359 tests passed, 15 skipped (the contract tests: no sample running here);
  `eng:test` 20 of 20; check-text 32 components, 0 literal texts. It first failed on the ThemeRoot budget (3.36 kB
  over 3.25 kB), raised to 3.5 kB above. `pnpm api:update` regenerated the reports of tarol-svelte, tarol-components
  and tarol-design.
* **[verified]** `apps/docs`: typecheck 0 errors; `history` e2e 3 of 3 (host started and stopped by the setup);
  catalogue 74 of 74.
* **[verified]** The host builds with warnings as errors against Tarol-Net `c9acfe0` and again at `f218a22`; curl showed the rows of
  `Created`, `item.renamed` (Lamp → Desk lamp) and `item.was_retired`.
* **[unverified]** The CI e2e job with the bumped pin (the artflow suite against the sample at `f218a22`): Docker is not
  available here; only Tarol.Audit changed since the old pin.
* The browser tests ran with the container's pre-installed Chromium (the lockfile's Playwright wants build 1255, the
  container has 1243; a local symlink, nothing committed), as in steps 13 to 16.
* Skills: `tarol-change-history` (new), pointers in `tarol-svelte` and `tarol-components`, `has` in `tarol-design`.

## Then (Tarol Atlas, not this PR)

The catalogue deletes `history.ts` and its test, replaces the history part of `SystemDetail.svelte` with
`changeHistory` + `<ChangeHistory showTarget label={…}>`, and takes its message keys from the generated `messages.ts`
(Tarol-Language's PR); recorded in its `catalogue/docs/model.md`.
