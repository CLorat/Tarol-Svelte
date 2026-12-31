# Step 47: the items of a list in the history, and the search of a list

An aggregate can hold a list without entities: the fields that an administrator defines in a facet, each with a key. Tarol-Net's change log knows
since `[AuditItem]` which entry an event is about (`AuditRow.item`, `docs/migration/audit.md` there). This step shows it (§1).
And a list can be asked for a part of a text (`[Contains]`, `?q=`, `docs/migration/queries.md` §36 there, BC-30): this step asks (§2). Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. The history

### What was wrong **[verified]**

One save that changed two entries gives rows of the same time, object and event. `toChanges` made one change of them, with every field twice, and
`ChangeHistory` stopped with Svelte's `each_key_duplicate`: the whole history was gone. Nothing said which entry a change was about; Tarol
Meridian guessed it from the key that was last mentioned (`FacetHistory.svelte`).

### Every public API and behaviour change

`@clorat/tarol-svelte`:

* `HistoryRow.item?: string | null`: the generated `AuditRow` has it with a Tarol-Net that sends it; without it nothing changes.
* `Change.item: string | null`: the entry's key (a text or an id as it is, any other key as JSON), `null` for the object itself. An app that builds
  a `Change` itself, in a test for example, has to add it.
* `toChanges`: rows of two items are two changes. `Change.key` ends with the item where there is one, and is what it was where there is none.
* `created` and `removed` are about the item where the change names one: Tarol.Audit writes `Created` for the first event of an item.

`@clorat/tarol-components`:

* `ChangeHistory` starts an entry with its item, as it does with the object with `showTarget`: `height: Field relabelled`, `Vehicle · height: Field
  relabelled`. It uses the text `ui.historyTarget`, so no text is new. An item that is a UUID is named by `label`; a key is never asked for, as a
  function that reads names by id would send it to the server, and it is shown as it is, also where a person's id is the same word.
* `ChangeTexts.item` for a `change` snippet: the item as `ChangeHistory` writes it.
* The line of the event breaks a long word (`overflow-wrap: anywhere`), at 320 px too: a key may be long.

Tarol Meridian's `field()` in `FacetHistory.svelte` becomes a lookup of `c.item` **[verified by reading]**. It needs `[AuditItem]` in the model's events
(Tarol-Language) and a new version of the change log.

### Checked against Tarol-Net **[verified]**

A host like `apps/docs/e2e/history-host`, built from Tarol-Net's `de2cad29` (not released): two `[AuditItem]` events of one save have the same `at` to the
last digit and differ in `item`; the client that tarol-codegen generates from its document fits `changeHistory`, with `changesOnly` and with one item
(`(q) => requests.tarolAudit({ ...q, item: 'height' })`). The host here is not changed: CI builds it from the released Tarol-Net, which has no
`[AuditItem]` yet.

## 2. The search

### What was missing **[verified]**

A list in `ScreenApp` had filters, and nothing to look for a name with. A reference looked through the first 200 rows of the picker's list: a record behind
them could not be chosen at all.

### What the model says

`search name, key` at a list in the model gives its query the parameter `q` (at most 100 characters), and the list in `tarol-ui.json` and `screens.ts`
`search: ['name', 'key']`, next to its `columns` **[verified by reading]** Tarol-Language's generator. A list without it has no such member, and nothing
changes for it.

### Every public API and behaviour change

`@clorat/tarol-components`:

* `ReadModel.search?: readonly string[]`: the columns the list is searched in.
* `ListScreen searchIn?: readonly string[]`: over a `list`, shows the search field; its placeholder names the labels given (`Search: Name, Key`), its name stays
  "Search", and it takes 100 characters. Over `rows` the field is there as before. The `query` snippet still replaces it.
* `ListScreen bind:search` over a `list` follows the typing after a pause of 150 ms, untrimmed: the list's query reads it (`q: search.trim() || undefined`).
* `ListScreen` over a `list` says that a read failed (`role="alert"`, the violation's text) above the rows, which are then those of the read before.
  It said nothing: with a text in the box the rows contradicted it.
* `ScreenList` shows the field where the model searches the list, above the related lists of a detail too, and sends `q` with the filters and the sort.
* `ReferenceField` asks the server (`q`, 50 rows) where the model searches the picker's list **by the column that names its rows**. Else a name that the user
  sees would not be found by typing it, so then it looks through the 200 rows as before. That is also so for a name that is itself a reference (`labelRef`).
  * While the answer is on its way the list says "Loading…" and offers nothing: with the older rows, the row under the arrow would change before Enter.
  * A row is found by any of the columns searched (a key, for example), and Enter takes it when it is the only one.
  * A row chosen from an answer keeps its name although the first page doesn't have it. Leaving the box shows the choice again.
  * If the search fails, it looks through the rows it has. Where none of them fits, the list says what failed instead of "No matches."
  * Of what is typed the first 100 characters are sent, as many as the server takes.

`@clorat/tarol-design`, `Combobox` (so `SearchBox` too):

* **Behaviour**: Enter while the options are `loading` is remembered, and chooses by the same rule (the exact name, else the only one there can be) when they are
  there. Typing on, Escape or leaving the box takes it back. Without this, somebody who types a name and presses Enter at once chose with
  a list in memory and got nothing from a searched one. It changes one line of [step 46](meridian-requests-3.md) (a list that is `loading` chose nothing).
* **Behaviour**: options without the chosen one no longer empty a text that is the chosen one's name. With Zeno chosen, "Zeno" on the way to "Zenobia" was
  wiped while the answer was on its way. A new name of the choice is still followed.
* New prop `empty`: the text where there is no option to show, instead of "No matches.".

### Limits, on purpose

* A value set before the form opened and behind the first 200 rows still shows its id **[verified by reading]**: that is no search but a question by id.
* What is typed is not in the URL, as the filters aren't.
* Leaving the box takes back an Enter that waits: Enter and then Tab, both before the answer, choose nothing, and the box shows the choice again.

### Checked against Tarol-Net **[verified]**

On the host of §1, whose list has `[Contains]`: `?q=über` finds `Übergabe %`, `?q=%` finds only that one, 101 characters are a 400 with `q: Length`, and
the document says `maxLength: 100`. The generated client has `q` in the request's type. The components themselves ran against a client in memory
that answers as this host does, not against the host. The catalogue's pages of `ScreenList` and `ReferenceField` search the demo's 240 auctions.
Twelve visual baselines have the new field (`ScreenList`, `ScreenApp`, `PageWindows`), made in CI's Playwright container.

## 3. Tests

In Node or Chromium, each seen failing without its part **[verified]**.

| Test | Where |
|---|---|
| two items of one save are two changes with their own fields, an empty key is a key, the object itself has none | `tarol-svelte/test/history.svelte.test.ts` |
| the item before the event, with and without `showTarget`, an id by its name, a key not asked for and not named like a person, two items of one save, axe | `tarol-components/test/history.test.ts` |
| a key of 200 letters at 320 px; the item in a snippet | `history.test.ts` |
| the field over a `list`: what it names, its length, the pause (fake timers), the focus stays, an empty text asks for all | `tarol-components/test/list-screen.test.ts` |
| the field in `ScreenApp`: trimmed `q`, none for spaces, none without `search`, above a list inside a page, a read that failed | `tarol-components/test/search.test.ts` |
| a reference: a row behind the first page by its key, its name kept, the pause (fake timers), 50 rows and 100 characters asked for, nothing offered while waiting, the only row by Enter, also by one before the answer, a text that starts with the choice's name, a row in the answer and in the first page once, the box left with another text, several, a search that fails, a list that isn't searched by the name | `search.test.ts` |
| Enter while loading and what takes it back, the choice's name typed while its option is gone, a new name of the choice, `empty` | `tarol-design/test/typed-text.test.ts` |

## 4. Sizes

gzip, brotli where it says so **[verified]**. Four budgets are raised as far as measured, after making the code smaller (**SV-65**; the owner had set each
of them before, and agreed on 2026-12-31). `CommandForm` first needed 10.19 kB for the search alone. About 50 bytes of `CommandForm`, 100 of `ListScreen` and all of tarol-design's are the
answers to a review of this step: a failed read is said, and an early Enter counts.

| Bundle | Before | After | Limit |
|---|---|---|---|
| `changeHistory` | 2.97 kB | 2.99 kB | 3.25 kB |
| ChangeHistory | 4.60 kB | 4.71 kB | 5 kB |
| DetailLayout + ChangeHistory | 5.28 kB | 5.39 kB | 5.5 kB |
| ListScreen | 9.07 kB | 9.29 kB | 9.25 → 9.29 kB |
| ListScreen (brotli) | 7.99 kB | 8.17 kB | 8 → 8.17 kB |
| CommandForm (with ReferenceField) | 9.74 kB | 10.02 kB | 9.74 → 10.02 kB |
| ScreenApp | 37.12 kB | 37.61 kB | 40 kB |
| ScreenApp (brotli) | 30.86 kB | 31.25 kB | 35 kB |
| Combobox | 3.65 kB | 3.72 kB | 4.8 kB |
| all of tarol-design | 22.04 kB | 22.08 kB | 22.05 → 22.09 kB |

## 5. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-change-history | "Show which field of the facet was changed, by its label" | `change` snippet, the label looked up by `c.item` | reading a field `key`, the change before it |
| tarol-change-history | "Only what happened to the field `height`" | `requests.tarolAudit({ ...q, item: 'height' })` with the facet as target | filtering the loaded page in the browser |
| tarol-components | "A search box over the list of customers, by name and number" | `ListScreen list searchIn={['Name', 'Number']} bind:search`, `q: search.trim() \|\| undefined` in the query | reading every row to search in the browser, a timer of its own |
| tarol-screens | "The manager's field doesn't find people behind the first 200" | `search name, …` at the list in the model, with the column that names the row | an `inputs` override with a `Combobox` of its own |

## 6. Seen on the way, not changed

* The same event twice in one save about the same object and item, with the same field, is still one change with that field twice, and
  `ChangeHistory` stops at it **[verified]**: the rows don't say which event they are from.
