# @clorat/tarol-components

Default Svelte 5 components bound to Tarol data, built from `@clorat/tarol-design` primitives and the runes of
`@clorat/tarol-svelte`: the first screen of a Tarol app in a few lines, and every piece replaceable.

```svelte
<script lang="ts">
  import { AppShell, DataTable, QueryState, type Column } from '@clorat/tarol-components';
  import { list } from '@clorat/tarol-svelte';

  let sort = $state('HighestBid');
  const auctions = list<AuctionRow>(() => ({ path: '/auctions', query: { sort, limit: 50 } }), { live: 'artflow.bid-placed' });
  const columns: Column[] = [
    { key: 'title', header: 'Title' },
    { key: 'highestBid', header: 'Highest bid', align: 'end', sort: { value: 'HighestBid', direction: 'descending' } },
  ];
</script>

<AppShell title="ArtFlow">
  <QueryState state={auctions}>
    <DataTable list={auctions} {columns} caption="Auctions" rowKey={(a) => a.id} bind:sort>
      {#snippet cell(a, c)}{c.key === 'title' ? a.title : a.highestBid}{/snippet}
    </DataTable>
  </QueryState>
</AppShell>
```

| Component | What |
|---|---|
| `DataTable` | a WAI-ARIA data grid: one tab stop, arrow keys, Home/End, Ctrl+Home/End, Page Up/Down; keyset paging ("load more"), headers that switch the backend `sort` (`aria-sort`; a second click reverses with `sort.reverse`), virtual scrolling above 200 rows; or over `rows` in memory, sorted in the browser by `Column.sortBy` (a second click reverses) |
| `ListScreen` | a list page: title with "n of m", a chip per filter ("All" and the values with their row counts; a sheet on a phone), search, sortable `DataTable`, "Download CSV" of the rows shown (`toCsv`, formula guard); over `rows` in the browser, over a `list` by the backend (its search with `searchIn`) |
| `Graph` | a directed graph in layers (`graphLayout`: cycles cut, skipped layers through the gaps, fewest crossings): boxes as links or buttons with a snippet, arrows with a width from `weight`, the arrows as a list, zoom and pan; keyboard order by layer and row |
| `PlanView`, from `@clorat/tarol-components/plans` | where things are on a picture (a floor plan, a drawing): several sheets, a pin for each thing, pan, zoom and pinch; kinds and states as switches with their numbers; a list beside it with everything, also what isn't placed and why; one thing with its card (`at`), a spot for something new (`onspot`), print with numbers; pictures by address or by a function that fetches them once they are seen; the numbers of more entries than are sent (`numbers`); one thing with several pins counted once (`thing`); with `onplace`, "Place" and "Move" for who may, and with `further` "Another place"; without `items` a drawing to look at. Arrow keys and Page Up/Down go from pin to pin (skill `tarol-plans`) |
| `PlanCutout`, from `@clorat/tarol-components/plans` | the piece of a sheet around one thing, for that thing's own page, linking to the plan; several on a page share what they fetch with `sharePlanPictures()` around them |
| `PlanThumbnail`, from `@clorat/tarol-components/plans` | the small picture of a whole sheet with its name, a link or a button that opens it: for the drawings of a thing in a row |
| `PlanPlacing`, from `@clorat/tarol-components/plans` | puts an entry on a sheet, moves it or takes it off: a cross in the middle and the sheet moves under it, by mouse, finger, arrow keys or a typed measure, or the same spot as another entry; a refusal keeps the spot, "Undo" and the next entry without a place afterwards. `PlanView` loads it with `onplace`; on the page of one thing it stands alone (skill `tarol-plans-edit`) |
| `PlanSheetsField`, from `@clorat/tarol-components/plans` | the sheets of a plan in a change form: pictures uploaded as sheets (turned upright, made smaller, with a small one), names, order, out and back, and a new drawing with the question whether the entries still fit; the conflict when two people change one plan |
| `sheetsOf`, `placeOn`, `placeToDo`, `readPlan`, `readPlace`, from the same | what the server stores (`PlanSheets`, `PlaceOnPlan` of Tarol.Plans, which a generated client takes from here) as what the views take |
| `ChangeHistory` | the change history of `changeHistory(…)`: an ordered list, newest first, one entry per event (time, actor and on whose behalf, the list's item it is about, event, fields before → after); labels from the messages (`event.<Stream>.<Event>`, `field.<Owner>.<field>`, `enum.<Type>.<Value>`), ids named by an async or batched `label` (`batchLabels`), dates and numbers in the locale, withheld values as withheld, "Load more"; snippets for a change and a value |
| `DetailLayout` | the page of one aggregate over `query(...)`: `h1` from the value, `meta`, `actions` (e.g. a `MenuButton`), `aside`, with `QueryState`'s loading, error and stale states |
| `SearchBox` | the global search over `MapTarolSearch` (`GET /search`): a server-side `Combobox`, debounced and aborting; the title and the snippet with its matches in `<mark>`, all as text (`highlight()` for your own rendering); `onselect(hit)` |
| `Calendar` | month (a WAI-ARIA grid of six weeks, entries as dots), week (seven rows with the entries' text) and day views; arrow keys, Home/End, Page Up/Down; a day's name is its full date and contains the visible number; `entries(day)`, an `entry` snippet, `tone`, `onselect(day)`, `locale`, `firstDay`, `today` |
| `QueryState` | loading skeletons (fixed height), empty text, error with the code's message and retry, stale note (also over an empty list) |
| `PhotoField` | a photo member of a change form (Tarol-Net `[File] FileRef`): take or pick a picture, preview, the stored photo through a signed link, the generated file rules; optional `maxSide` scales a camera photo down before sending; `CommandForm` renders it for image files in `shapes`; `ScreenDetail` shows a view's photos (`app.reads.<view>.photos`) through signed links, and an edit form opened there shows the photo for its input of the same name, kept unless another is chosen |
| `ScanField` | a text member typed or scanned (Tarol-Language `scan`): `ScanInput` bound to a change form with the member's rules; a keyboard scanner's Enter moves to the next field, "Scan" reads the code with the camera where the browser can; `CommandForm` renders it for a `scan` hint with the formats of `app.scans` |
| `FieldConflict` | the "changed meanwhile" notice of a form with `from`, for an input of your own: what somebody else saved, in your words, "Use the new value" and "Keep mine"; the form's own inputs have it |
| `FormattedField` | a formatted text of a change form (`@clorat/tarol-richtext`): the editor with the member's rules, the server's errors at their places; `CommandForm` renders it for a field of the shape `formatted` |
| `ChangeForm` + `FormField` | a form over `changeForm(...)`: fields bound by backend path (`type="checkbox"` for a boolean such as a consent, `select`/`radio` with `options`, `date`, `time`, `datetime`, `textarea`), errors as messages with the rule's bounds, refusals announced |
| `AskBeforeLeaving`, `mayLeave()` | who leaves a page or closes a dialog with something unsaved is asked first: `ChangeForm` and the forms of `ScreenApp` do so by themselves (`ask={false}` for one that shouldn't), at a link, the browser's back, Escape, the cross, another tab of `Tabs` and a closed window; these two are for anything else that would be lost, and for a way that is no link |
| `ScreenApp` | an app from the model, no screen code: Tarol-Language's `screens.ts` and tarol-codegen's `shapes` give a hash router (`#/rentals/<id>`), navigation by role, a list per list read, a detail per view (`DetailLayout`, an "Actions" menu), a form per command (`CommandForm`: fields from the request body, a reference as a `Combobox` over the aggregate's picker list, a record or a list of records as `RecordFields`, errors at their fields), records on a detail as `RecordTable`, what the model puts on a plan as one `PlanView` (skill `tarol-plans-edit`), an optional findings page (`Findings`, with a count in the navigation, read again on a timer and on a push topic: `findings.live`) and not-found; values in the app's locale and `notation` (dates, instants, durations), users by name (`users`, `usersFrom(client)`), a detail headed by its view's `title`; overrides for a screen, page, cell, detail field, aside, form input and extra routes (skill `tarol-screens`) |
| `PageWindows` | passed to `ScreenApp` (`windows={PageWindows}`): a button in every page's corner opens the page in a browser window of its own, e.g. on a second screen; a link followed there leads the app's window, one with `data-t-stay` the window's own page. A page with a part in a window (`Undock`, `UndockTabs`) is kept while the app goes on |
| `AppShell` | skip link, header, named navigation beside the page (it stays in view while the page scrolls, and scrolls by itself when it is higher than the window), main landmark; below 40rem a menu button in the header opens the navigation, the header's `actions` and the foot as a full-screen site menu (or `navPosition="bottom"`: a bottom bar); the menu's `navHead` and `navFoot`, and with `navClosed` a toggle that closes it to its icons on wider screens |

Size (gzip, compiled, without Svelte and the other @clorat packages): DataTable 2.26 KB, ChangeForm + FormField 5.62 KB,
QueryState 1.48 KB, AppShell 4.16 KB, PlanView 27.2 KB (and 10.4 KB when somebody places), PlanSheetsField 3.7 KB (22.7 KB once it is shown),
ScreenApp 46 KB (and 33.5 KB for a detail with something on its plan).

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
