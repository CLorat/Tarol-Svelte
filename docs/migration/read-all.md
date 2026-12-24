# Step 34: read a whole list

Review findings SVC-2, VIS-2, ATL-1 and DATA-3: a list answers at most 200 rows a page (Tarol-Net `ListQuery.MaxLimit`), and the
only way past the first page was `list().more()`, a button. A page that computes on every row (a graph, a join or a sum in the
browser, a record for an auditor) had nothing to call, so Tarol Atlas reads `query<Page<Row>>(() => requests.x({ limit: 200 }))`
in 197 places and never looks at `next`: past 200 rows such a page is incomplete and nothing on it says so.

This step adds the read that follows the pages to the end, with a stated upper bound and a signal when the bound cut the list.
It uses the backend's keyset paging as it is; the backend does not change.

## 1. Changes (every public API and behaviour change)

### `@clorat/tarol-client`

* **`readAll<T, F>(client, path, options?)`**: reads the first page, then each following page by its `next` cursor, and answers
  `Result<Rows<T, F>>`.
  * **`ReadAllOptions`** is `ReadOptions` (`query`, `signal`, `timeout`, `readAfter`, each used for every page) plus
    **`max?: number`**, the most rows to read, default **5000**.
  * **`Rows<T, F>`** is a `Page` without `next`, plus **`complete: boolean`**. `complete` is `true` only when `items` holds
    every row. It is `false` when the list has more than `max` rows (`items` is then exactly the first `max` in the sort
    order, and no further page is asked for), and when the backend answers an empty page that still names a cursor (the read
    stops instead of asking for ever).
  * A page that fails ends the read with that page's failure (`ok: false`, its violation and request id). The rows read before
    it are not answered: a part of a list is never given as the list.
  * Without a `limit` in the query the pages are **200** rows, the backend's largest (`ListQuery.MaxLimit`, read from
    Tarol-Net's `ListQuery.cs`), so a list of 5000 rows is 25 requests. A `limit` of the caller is kept.
  * `count` and `facets` are sent with the first page only; `total`, `facets` and `facetsCapped` in the answer are that page's
    (they describe the whole list, not a page).
  * `stale` is `true` when one page was stale; `notModified` is `true` only when every page was a 304. `version` and
    `position` are not set. Each page is one `client.read`, so each has its own ETag entry in the client's cache: reading an
    unchanged list again costs one 304 a page.
  * An aborted `signal` throws, as `read` does.
  * `client` is `Pick<TarolClient, 'read'>`: a function beside the client, not a new member, so an implementation of
    `TarolClient` of your own needs no change and an app that does not call it does not carry it.
* No behaviour change of anything that existed.

### `@clorat/tarol-svelte`

* **`all<T>(() => request, options?)`**: the rune over `readAll`, with the read loop of `query` and `list` (reads again when the
  request's `$state` changes, on focus, after this client's own changes, on `live` topics and after a push reconnect).
  * **`All<T>`**: `items`, `total`, **`complete`**, **`truncated`**, `loading`, `ready`, `violation`, `requestId`, `stale`,
    `refresh()`.
  * `complete` is `false` until the first answer; `truncated` is `true` once an answer said the list is longer than `max`.
    Before the first answer both are `false`: nothing read yet is neither.
  * A failed read keeps the rows, `complete` and `truncated` of the last good one and sets `violation` and `requestId`.
  * When every page of a revalidation was a 304, `items` stays the same array, so what is derived from it (a graph's layout)
    does not run again on each window focus.
  * **`AllOptions`** is `QueryOptions` plus `max`.
  * `All<T>` has what `QueryState` of `@clorat/tarol-components` reads (`loading`, `violation`, `requestId`, `stale`, `items`,
    `refresh`), so `<QueryState state={hosts}>` gives loading, error with retry and stale. **[verified by reading]**
* No behaviour change of `query` or `list`.

## 2. What it is not

* **Not a snapshot.** The pages are read one after another. With a sort over a column that changes, a row that moves between
  two pages can be read twice or not at all; the default order and a sort by an id do not have this. A projection that moves
  on between two pages can likewise add or remove a row. The helper cannot detect either (a row has no key it knows).
  **[verified by reading]** (keyset paging in Tarol-Net `ListQuery.cs`); not reproduced against a backend. **[unverified]**
* **Not for tables.** A table a person scrolls reads page by page (`list`, `DataTable`).
* **Not without a bound.** `max` exists because the rows are held in memory and each revalidation asks for every page. Raise it
  on purpose for a list known to be longer; a computed page over tens of thousands of rows belongs on the server (a facet
  count, a finding, a view).

## 3. Tests and proof that each check fails when broken

`packages/tarol-client/test/all.test.ts` (12 tests, a real `createClient` over a fake list endpoint with keyset cursors and
ETags) and `packages/tarol-svelte/test/all.svelte.test.ts` (9 tests, Chromium). Broken on purpose, one change at a time in
`all.ts` / `query.svelte.ts`, then put back: **[verified]**

| Broken on purpose | Result |
|---|---|
| read one page only | 8 tests failed |
| no `max` (follow `next` without a bound) | 2 failed |
| `complete` always `true` | 4 failed |
| the rows past `max` not cut off | 2 failed |
| a failed page answers the rows read so far | 1 failed |
| an empty page with a cursor is followed | the test did not end (stopped by hand): the endless read the check prevents |
| `count` and `facets` sent with every page | 1 failed |
| no default `limit` of 200 | 6 failed |
| `stale` of a later page dropped | 1 failed |
| `notModified` taken from the last page only | passed at first; the test now changes the first page only, then 1 failed |
| rune: `items` replaced on a revalidation of 304s | 1 failed |
| rune: `items` kept on 304s of a changed request (the `shown === last` guard dropped) | 1 failed (test added in review) |
| rune: `truncated` before the first answer | 2 failed |
| rune: `max` not passed on | 2 failed |
| rune: `complete` not taken from the answer | 3 failed |

`pnpm verify` passed: 49 test files (4 skipped), 593 tests passed, 23 skipped (the Docker ones) **[verified]**, before the ninth rune test was added in review (594 with it). The component
tests ran with Chromium at `/opt/pw-browsers/chromium_headless_shell` through a local, uncommitted `launchOptions`.

Not tested against a running Tarol-Net host: the paging contract (`limit`, `after`, `next`, `count`, `facets`) is the one
`list()` and the e2e suites already use. **[unverified]** for `readAll` itself against a backend.

## 4. Bundle sizes

`pnpm size`, gzip / brotli **[verified]**:

| Entry | Before | After | Budget |
|---|---|---|---|
| tarol-client core (`createClient`) | 2.98 / 2.71 kB | 2.98 / 2.71 kB | 3 kB |
| tarol-client `readAll` alone (new entry) | | 320 / 294 B | 0.5 kB |
| tarol-svelte `query, list, changeForm, live, setTarol` | 4.63 / 4.13 kB | 4.63 / 4.13 kB | 5.25 kB |
| tarol-svelte `all, setTarol` (new entry, with the read loop of `query`) | | 1.53 / 1.35 kB | 2 kB |

An app that already uses `query` and `list` pays 254 B gzip (203 B brotli) more in tarol-svelte for `all` (the same bundle with
and without it: 4632 → 4886 B gzip, 4134 → 4337 B brotli), plus the 320 B of `readAll`. An app that does not call it pays
nothing: both are tree-shaken. No existing budget changed; two entries were added.

## 5. Skill evaluation checklists

`tarol-svelte`:

* Task: "draw the network graph from all hosts and interfaces" → `all(() => requests.hosts())`, the graph over `hosts.items`,
  and a visible note when `hosts.truncated`; not `query(() => requests.hosts({ limit: 200 }))`.
* Task: "sum the open amounts of every invoice" → `all`, and no sum shown as final while `!complete`; better still a facet
  count or a server view when one exists.
* Task: "a table of hosts" → `list` with `more()` or `DataTable`, not `all`.
* Mistakes to avoid: a `while (hasMore) await more()` loop in an `$effect`; `limit: 1000` (the backend answers 400,
  `limit`: `Query.Limit`); ignoring `truncated`.

`tarol-client`:

* Task: "export every row as CSV in a script" → `readAll(tarol, path, { query, max })`, check `ok` and `complete`.
* Mistakes to avoid: a hand-written cursor loop without a bound; using `value.items` without looking at `complete`; paging by
  `offset`.

## 6. Not in this step

* A combiner of several reads for `QueryState` (VIS-2: one loading, error and stale state for a page that joins lists). Each
  `all()` fits `QueryState` on its own.
* `Findings` of `@clorat/tarol-components` reading past its first 200 rows, and `ReferenceField` / `names` with `limit: 200`
  (SVC-2's last evidence line): own steps, each a behaviour change of a component.
* A streaming or snapshot read, and joins computed on the server (DATA-3, ATL-1): backend work, in Tarol-Net and
  Tarol-Language.
* Tarol Atlas's own pages: they change in Tarol Atlas, to `all()` with a note when `truncated`.
