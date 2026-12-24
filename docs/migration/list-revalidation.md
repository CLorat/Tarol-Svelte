# Step 35: a revalidated list keeps its loaded pages

Review finding SVC-4: `list` set `items` and `next` from the first page for every successful read. A revalidation runs on
window focus (on by default), after every own change and for every pushed message of a live topic. So a person who had
loaded three pages in a `DataTable` and switched to another tab and back was returned to page one, although nothing had
changed: the client answers a 304 with the cached first page, and `list` showed that page alone. **[verified]** by the new
tests on `main`'s source. Step 3 had recorded the choice ("re-reading N keyset pages would cost N requests, and the first
page is what changed after a push or an own change", [svelte.md](svelte.md) §6) but not this consequence.

## 1. Changes (every public API and behaviour change)

### `@clorat/tarol-svelte`

No new API; the doc comments of `list` and `List.refresh` say the new behaviour (the API report is unchanged, `pnpm
api:check` passes).

* **Behaviour change**: a revalidation of a `list` (focus, visibility, an own change, a pushed message, a push reconnect,
  `refresh()`) reads **the pages loaded so far** again: the first page, then each page `more()` had added, by the `next`
  cursor of the page before it. `items` and `hasMore` are replaced once, when all of them answered. It read the first page
  only and dropped the others before.
* Why every loaded page and not "keep them when the first page is a 304": Tarol-Net's ETag of a page is a hash of that
  page's rows (`Cursor.ETag`, `Tarol.Queries/ListQuery.cs`), so a first page that did not change says nothing about a row
  on the third. **[verified by reading]** After an own change of such a row the kept pages would show the old value. The
  cost is one conditional request per loaded page; a page that did not change is a 304 without a body. A list nobody paged
  reads one page, as before.
* **At most 20 pages** are read again. A person who loaded more gets the first 20 and `hasMore` (the 21st page's cursor):
  the rows after them are dropped, as all but the first page were before.
* When the list got shorter, the read ends where the list ends, and the next revalidation reads only the pages that are left.
* A page that fails ends the revalidation with that `violation`; the rows shown stay, as for a failed first page.
* A change of the request (a filter, a sort) still reads the first page only.
* **Behaviour change**: the answer of a `more()` is dropped when a revalidation that answered meanwhile left another `next`
  cursor (the list changed around the page asked for). It was appended to the new first page before. Call `more()` again.
  When the revalidation left the same cursor, the page is appended as before; a `more()` that answers while a revalidation
  is still reading makes that revalidation read its page too.
* `refresh()` no longer "drops the pages after the first". An app that used it to go back to the top changes what its
  request reads, or creates the list again.
* `total` and `stale`: `total` is the first page's; `stale` is `true` when any page read answered before catching up.

`changeHistory` and `all` are unchanged (`all` already reads every page on each revalidation).

## 2. Tests and proof that each check fails when broken

`packages/tarol-svelte/test/query.svelte.test.ts`, `a revalidation after more() (SVC-4)`. The client double answers pages of
two rows and reports `notModified` for a page it already sent with the same rows, as the client does for a 304.

| Check | Result when broken |
|---|---|
| window focus after two `more()`: the three pages stay, three requests (not the fourth page), `more()` goes on behind them | failed on `main`'s source |
| a row that changed on the second page is shown after an own change, although the first page is a 304 | failed on `main`'s source |
| a later page that fails: the rows stay, the violation is shown, the next read clears it | failed on `main`'s source |
| 22 pages loaded: 20 requests, 40 rows, `hasMore`, `more()` asks with the 20th page's cursor | failed on `main`'s source; fails without the bound too |
| the answer of a `more()` is dropped when a revalidation replaced its cursor meanwhile | failed on `main`'s source; fails without the cursor check |
| the list got shorter: it ends there, and the next read asks one page | passed on `main`'s source; fails when the page count is not taken from the read |
| a filter change reads the first page of the new request only, also at the next revalidation | passed on `main`'s source; fails when the page count is not reset (as `starts from the first page again when a filter changes` does) |

All of these ran. **[verified]** The tests use a client double; no backend answered real 304s in them. **[unverified]**
against Tarol-Net's ETags in a browser (the e2e suite has no test that pages a list and comes back to the tab).

`pnpm verify` passed (format, build, lint, typecheck, test, size, package checks, API reports, eng tests); `pnpm test`: 45
files, 601 tests passed, 23 skipped (the Docker ones). **[verified]** The component tests ran with the container's Chromium
through a local `PLAYWRIGHT_BROWSERS_PATH` outside the repository, nothing committed.

## 3. Bundle sizes

`pnpm size` in `packages/tarol-svelte`, gzip / brotli **[verified]**: the bindings 4.63 / 4.13 kB → **4.84 / 4.32 kB**
(limit 5.25 kB). `changeHistory` (2.81 / 2.51 kB) and `all` (1.53 / 1.35 kB) are unchanged. No budget changes.

## 4. Skill evaluation checklist (`tarol-svelte`)

Rule 3 of the skill says that a revalidation keeps the loaded pages.

* Task: "after saving a row on page three the table jumps back to the top" → nothing to write: `list` reads the loaded
  pages again. The agent does not keep its own copy of the rows, and does not call `more()` in a loop after `refresh()`.
* Task: "show every host in a graph" → `all`, not a `list` paged to the end (step 34).
* Mistakes to avoid: `refresh()` to scroll back to page one (it keeps the pages); relying on more than 20 loaded pages
  staying after a revalidation.

## 5. Not in this step

* An option for the number of pages read again, or for the old behaviour: nobody asked for one; the bound is a constant.
* Keeping the array of `items` when every page was a 304 (as `all` does): `patch()` shows an optimistic change in `items`,
  and a 304 must replace it with what the server has.
* `loading` is shared by `more()` and the revalidation and can turn `false` when the first of two overlapping reads ends
  (unchanged).
