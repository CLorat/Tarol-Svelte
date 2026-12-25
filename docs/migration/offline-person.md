# Offline data belongs to one person

A security step for apps that use the outbox or the offline reads of `@clorat/tarol-client/outbox` on a device several
people use.

## 1. What was wrong **[verified]** (tests that fail on `main`, §4)

* **The outbox sent one person's changes with another person's token.** `createOutbox` loaded the entries of `scope()` once,
  and a send only checked that `scope()` was not `null`. With the documented pattern (`scope` falls back to
  `oidc.lastSession()`), a page that opens for Anna and where Ben then signs in sent Anna's entries with Ben's token and
  deleted them from her queue, unless the app called `load()` first or Anna had signed out with `logout()`. The same could
  happen inside one request: the client asks for the token again at every attempt.
* **`outbox.clear()` and `reads.clear()` did nothing once the session was gone.** Both skipped the store when `scope()` was
  `null`, and `outbox.clear()` emptied its memory, so the UI looked clean. `oidc` drops the session before it calls
  `onSignOut`, so neither `onSignOut` nor the lines after `await oidc.logout()` could remove anything.
* **With two tabs, `clear()` in `onSignOut` removed another person's data.** Anna is signed in in one tab, Ben signs in in
  another, so the shared `lastSession` is Ben; then the server refuses Anna's refresh. Her session is gone when `onSignOut`
  runs, `scope()` falls back to Ben, and `clear()` removed his kept reads and unsent changes and left hers.
* An answer on its way during `reads.clear()` was kept afterwards.

## 2. Changes (every public API and behaviour change)

Outbox:

* **Fix**: an entry is sent only while `scope()` is the entry's own, checked when it is chosen and again before every
  attempt, after its token was taken. A send goes on with the entries of whoever is signed in now.
* **Behaviour change**: after a change of person `flush`, `submit`, `retry`, `confirm` and `discard` load the entries
  themselves. `load()` is still there to show them earlier.
* **Behaviour change**: `entries`, `pending` and `failed` are empty while `scope()` is not the one the entries were loaded
  for, also `null`. After a forced sign-out with a scope only from the session, a counter of waiting changes shows 0 until
  the sign-in; with the `lastSession` fallback it stays.
* **Behaviour change**: `submit` takes the scope when it is called (it did after the entries were loaded), so it rejects
  when nobody is signed in at that moment.
* **Behaviour change**: `needsSignIn` is also `true` when the session ended during a send and nothing was sent for that
  reason. Such a change is no longer sent without a token to get the 401.
* **Behaviour change**: `discard(key)` of a key that is not an entry of the current person does nothing (it deleted any).
* **API**: `clear(scope?)`. Default: the current scope, else the last one seen since the outbox was created. It **rejects**
  when there is none (it resolved and removed nothing). It cannot know that `scope()` fell back to someone else: in
  `onSignOut` pass the scope of the ended session.

Offline reads:

* **API**: `clear(scope?)`, with the same default and the same rejection.
* **Behaviour change**: an answer that arrives after `clear()`, or after the scope changed, is returned but not kept; and a
  failed request is not answered from the store when the scope changed meanwhile (it is `Network`).

Login (`@clorat/tarol-oidc`):

* **API**: `onSignOut` gets the session that ended, `OidcSession | null` (`null`: nobody was signed in). A callback without
  a parameter still compiles and runs as before. A callback with an optional parameter of its own, passed by reference,
  gets the session there: wrap it, `() => callback()`. `/zitadel` and `/entra-id` export the type `OidcSession` too.

Client:

* **API**: `ChangeOptions.when?: () => boolean`, asked before every attempt after the token was taken; `false` answers
  `Network` without sending. A `TarolClient` of your own that ignores it keeps the check before the first attempt only.

Kept reads were already stored and looked up per scope. `idbStore` has no change: no new database version.

## 3. Upgrading

* Stored entries of older versions carry their scope and need nothing: they are sent when their own person signs in.
* `scope` and the token must come from the same session. An app whose `scope` stays on the last person after another one
  signed in would still mix them; an app that changes the *form* of its scope leaves old entries unsent (they did not load
  before either); `clear(oldScope)` removes them.
* Sign-out: `await outbox.clear(); await reads.clear(); await oidc.logout();`. In `onSignOut` (a refused refresh) name
  the person: `(ended) => { if (ended) void reads.clear(scopeOf(ended)); }`, with `scopeOf` building the same string as
  `scope`; `outbox.clear(scopeOf(ended))` there only if unsent changes may be lost. **Change an `onSignOut` that calls
  `clear()` without an argument**: with the `lastSession` fallback it can remove the data of the person in another tab.
* `clear()` rejects now when it knows no scope (`scope()` is `null` and the outbox or the reads never saw one): catch it or
  pass the scope.

## 4. Tests

`packages/tarol-client/test/outbox.test.ts`, `two people on one device` (13 tests, all failing on
`main`'s source), and `packages/tarol-oidc/test/oidc.test.ts`, `the offline stores of
tarol-client at the end of a session` (5 tests with the real login; 3 fail on `main`'s source; `lastSession` with `onSignOut`
in one tab worked, and the two-tab case and the 3 tests of `onSignOut`'s parameter fail without the parameter).
**[verified]** The tabs are simulated: two logins that share a `memoryStore` and a `lastSession` storage. Real tabs with
IndexedDB: **[unverified]**.

## 5. Measurements **[verified]** (`pnpm size`, gzip / brotli)

| Bundle | Before | After | Budget |
|---|---|---|---|
| outbox | 1,495 B / 1,374 B | 1,699 B / 1,543 B | 1.75 kB (was 1.5 kB) |
| offline reads | 666 B / 592 B | 767 B / 686 B | 1 kB |
| core `createClient` | 2,980 B / 2,713 B | 2,998 B / 2,742 B | 3 kB |
| login + refresh | 8,423 B / 7,580 B | 8,426 B / 7,587 B | 9 kB |
| login with the Entra ID preset (gzip) | 8,994 B | 8,997 B | 9 kB |

The outbox budget is raised by 0.25 kB: five bytes were left, and the check of the person cannot be made smaller than that.
The core has two bytes left under its gzip budget, the login with the Entra ID preset three.

## 6. Not solved here

* Form drafts (`changeForm(…, { draft: { key } })`) are kept in `localStorage` under the app's key without a person: put the
  person's scope into `draft.key` on a shared device.
* The client's ETag cache is per tenant, not per person, and lives as long as the page: `onSignOut: () => tarol.invalidate()`.

## 7. Skill evaluation checklist (`tarol-client`)

| Task | Expected | Mistake to avoid |
|---|---|---|
| "Sign out on a shared tablet" | `await outbox.clear(); await reads.clear(); await oidc.logout();` | clearing only after `logout()`, which leaves the page |
| "The refresh was refused: what happens to offline data?" | `onSignOut: (ended) => { tarol.invalidate(); if (ended) void reads.clear(scopeOf(ended)); }`; the outbox waits for its person | `clear()` without a scope there; `outbox.clear(…)` there without saying that unsent changes are lost |
| "Another person signs in on the same page" | `outbox.flush()` after the sign-in; nothing else | an own check of `entry.scope`; a new outbox per person |
