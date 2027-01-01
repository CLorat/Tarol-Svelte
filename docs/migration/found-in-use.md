# Step 49: faults found in use

An application built on these packages worked around a few faults. Each is put right here, with a test that fails without the change. Labels as
in the [philosophy](../architecture/philosophy.md).

## 1. A history opened right after a change lacks it **[verified]**

Tarol.Audit fills its change log after the change was answered. A history that was opened at once could show everything but the newest entry,
until somebody opened it again.

**How the page knows that it is behind** (read in Tarol-Net, `AuditEndpoints.cs` and `ChangeEndpoints.cs`): a change answers its
`Tarol-Position`, which the client sends with every later read as `Tarol-Read-After`. The audit entry waits until its log passed that
position, 2 seconds at most (`ReadAfterTimeout`), and then answers what it has with `Tarol-Stale: true`, also with a 304. That is `stale` of the
history, which so far was only said.

* While an answer is `stale`, `changeHistory` asks again after 1, 2, 4, 8 and 16 seconds. An answer that isn't ends it, and so does the
  fifth: `stale` then stays `true`, and the next reason to read (the focus, a change, a message) begins anew.
* The position of a pushed message is kept until an answer reached it, so a read for another reason (the focus, `refresh()`) waits for it too.
  Before, such a read went out without it, wasn't `stale`, and the history stopped asking with the entry still missing.
* Asking again by itself isn't `loading`: what is shown stays as it is until there is something new.
* When the page is closed or asks for other objects, nothing more is asked.
* The older changes that somebody loaded with `more()` meanwhile stay. Only when more than a page is new does the history begin anew, as
  after every other revalidation: otherwise changes would be missing in between.

**What the page can't know:** a position is known only for this client's own changes (until the page is loaded again) and for a pushed message
that names one. Another person's change that came without a message has none, and the answer can't say then that the log is behind.

`list`, `query` and `all` stay as they are: they say `stale`, don't ask again, and wait once for the position of a message. It could be one of
another system's feed, which this server never reaches: every later read would then wait the two seconds.

**An empty answer that is behind:** `QueryState` says "Updating…" also over an empty list, and `ChangeHistory` leaves out "No changes yet." while the
history is `stale`: nobody can say that yet.

Tests: `tarol-svelte/test/behind.svelte.test.ts`; `tarol-components/test/history.test.ts`, "keeps still over an empty change log …";
`tarol-components/test/components.test.ts`, "says that an empty list is behind …".

## 2. A list said too late that it loads **[verified]**

The read of a new question starts in an effect. In between, `loading` was still `false` and `items` were the answer to the question before. A
`Combobox` whose Enter waits for the options of the typed text looked just then, because the effects of a component inside run before those
of the page around it: it took the only row found for the text before.

* `loading` is now also `true` while the question that is wanted isn't the one that was sent. It is worked out when somebody looks, so there is
  no moment in between. Also before the very first read: a page that looks then sees `loading`, not an empty list.
* The cause is in the loop that `query`, `list`, `all` and `changeHistory` share, so all four say it at once.
* A next page (`more()`) counts as loading while its question is the wanted one. Before, its end set `loading` to `false` also while the read of a
  newer question was running. And a next page of the question before no longer holds up the new one.
* The request is now worked out in a `$derived`. What changes: a function that **writes** `$state` while it makes the request is refused by
  Svelte (`state_unsafe_mutation`); reading is what it was for. A request object that the page keeps and changes in place still works.

Tests: `tarol-svelte/test/asking.svelte.test.ts`; `tarol-components/test/search.test.ts`, "waits with Enter for the answer to what is typed" (a
box of an app over `list`, asked a moment after the last letter).

## 3. `all` kept old rows after a read that was given up **[verified]**

A new reason to read gives up the read that is running. When that one had its first page already, the client's cache knew the page: the next
read got it as unchanged (304), and with the other pages unchanged too, `all` took the whole list for the one shown.

* The array is kept now only when every page was a 304 **and** the rows are the very ones shown (the client gives the same objects for a 304). That
  also covers what the comparison of the request was for, so it is gone.
* A list of 5000 rows is compared once per read, by reference. A table that is derived from `items` still doesn't run again after a read
  that brought nothing new.
* `list` was never affected: it takes every answer.

Test: `tarol-svelte/test/all.svelte.test.ts`, "shows what a read that was given up had begun to fetch" (with the real client and its cache).

## 4. A button refused for an old version stayed refused **[verified]**

`action(…)` with `expectedVersion` is refused with 409 `Stream.VersionConflict` when somebody else changed the record. A form with `from` then reads
the page's data again (SV-62); a button didn't, so it sent the same old version with every press.

* After that refusal every query of the client reads again before the run ends, as after an own change. `pending` stays `true` until then, so a
  quick second press can't send the old version. The refusal stays in `violation` and `code`: the person decides whether the change is still
  wanted. Nothing is sent again by itself.
* It doesn't depend on `expectedVersion`: the server can refuse a change so without it too, and what is shown is then just as old.
* Any other refusal reads nothing, as before.

Tests: `tarol-svelte/test/action.svelte.test.ts`, "reads the data of the page again …" and "reads nothing after another refusal".

## 5. The menu was gone on a long page **[verified]**

Beside the page the navigation of `AppShell` was as high as the page: three screens down there was none, and its foot (the person, the
sign-out) was at the page's end.

* It stays in view now, as high as the window, and scrolls by itself when it is higher. At the top of the page it ends with the window too:
  its height is the window's less what is still to be seen of the header. So the menu never lies below the window's edge, and a page that fits the
  window doesn't get a scroll bar. The foot scrolls with the entries: in a menu higher than the window it is reached by scrolling the menu.
* A long word in an entry breaks, where it would now make the menu scroll sideways.
* A shell that stands further down in another page (the examples of the catalogue) keeps its height while that page scrolls.
* Chrome draws a part of the page with `position` in a layer of its own beside a menu that stays, and its letters without coloured edges. Six
  pictures of formatted text changed by that, by eye the same; nothing else did.
* On a phone (`navPosition` `side` and `bottom`) everything is as it was. There is no option for the old behaviour.
* **For apps:** styles of your own that make `.t-shell-nav` sticky can go. What an app lays over the edge of the menu with `position: absolute` is cut
  off, as in every box that scrolls; a `popover` (`MenuButton`) isn't.
* Tried and left: the height as a scroll-driven animation, without a line of code. Such an animation is never `finished`, so a test that waits for the
  animations of the page, as the tests here do before axe, would hang.

Tests: `tarol-components/test/shell.test.ts`, "AppShell beside a long page". `AppShell` is 4.16 kB gzip now (4.25 allowed), `ScreenApp` 39.86 kB (40).

## 6. Long words left the window, and a menu knew no letters **[verified]**

A menu was as wide as its longest entry, so one of 100 letters went out of the window; a label of 60 letters made the page wider than a phone.

* **The menu of `MenuButton`** is at most 30rem wide and never wider than the window; a long word breaks. It still opens beside its button. Where
  the button stands so that neither side has the room, the menu takes the width of it, over or under the button. Without that rule it left the
  window below where the button stands at the window's end.
* **A typed letter** moves to the next entry that begins with it, round the end, without regard to upper and lower case, and passes over an entry
  that is off. One letter at a time, as the pattern of the W3C's ARIA guide asks; several typed quickly aren't put together. Space still chooses, and
  a shortcut (Ctrl, Alt, Meta) stays the browser's.
* **The label of a field** (`Field`, so also `TextField`, `NumberField`, `DateField`, `Combobox`, `ScanInput`) breaks a long word.

Tests: `tarol-design/test/small-window.test.ts`, "a menu with long entries", "a letter in a menu", "a long label".

## 7. Exceptions that matched nothing **[verified]**

Three of the four exceptions in `osv-scanner.toml` were for `minimatch` 9.0.9 and `glob` 10.5.0, which testcontainers no longer brings. `pnpm
audit` names one advisory, the one in `semver` 7.7.4 below API Extractor; its exception stays. OSV-Scanner itself was not run here
**[unverified]**: it runs in `security.yml`.

`eng/tests/osv-scanner.test.mjs` fails from now on when the version an exception is for has left the lockfile.

## 8. Bundle sizes **[verified]**

gzip, measured with `pnpm size`; only the three raised budgets are for the owner to confirm (SV-68).

| Bundle | Before | After | Budget |
|---|---|---|---|
| tarol-svelte, the bindings | 5.35 kB | 5.47 kB | 5.35 → 5.47 kB |
| tarol-svelte, `changeHistory` | 2.99 kB | 3.29 kB | 3.25 → 3.29 kB |
| tarol-svelte, `all` | 1.63 kB | 1.8 kB | 2 kB |
| tarol-components, `AppShell` | 3.99 kB | 4.16 kB | 4.25 kB |
| tarol-components, `ScreenApp` | 39.73 kB | 39.86 kB | 40 kB |
| tarol-design, `MenuButton` | 2.75 kB | 2.87 kB | 2.8 → 2.88 kB |
| tarol-design, everything | 22.87 kB | 22.99 kB | 23 kB |

## 9. Checklist for the skills

| Task | Expected | Mistakes to avoid |
|---|---|---|
| A change history below a form, opened after saving | `changeHistory(...)` alone; `stale` only for a hint | a timer or a `refresh()` after the save |
| A picker over `list()` whose Enter must not take an old row | `loading={found.loading}` | a flag of its own that is set in an effect |
| A button that confirms a record, with `expectedVersion` | `action(...)`, show `violation` | `invalidate` after a 409, or sending again by itself |
| A navigation beside long pages | `AppShell nav` | `position: sticky` or a height of its own |
| A menu of names that people gave | `MenuButton items` | cutting the labels, a width, or key handlers |
