# Step 47: the items of a list in the history

An aggregate can hold a list without entities: the fields that an administrator defines in a facet, each with a key. Tarol-Net's change log knows
since `[AuditItem]` which entry an event is about (`AuditRow.item`, `docs/migration/audit.md` there). This step shows it. Labels as in the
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

## 2. Tests

In Node or Chromium, each seen failing without its part **[verified]**.

| Test | Where |
|---|---|
| two items of one save are two changes with their own fields, an empty key is a key, the object itself has none | `tarol-svelte/test/history.svelte.test.ts` |
| the item before the event, with and without `showTarget`, an id by its name, a key not asked for and not named like a person, two items of one save, axe | `tarol-components/test/history.test.ts` |
| a key of 200 letters at 320 px; the item in a snippet | `history.test.ts` |

## 3. Sizes

gzip **[verified]**; no budget is raised.

| Bundle | Before | After | Limit |
|---|---|---|---|
| `changeHistory` | 2.97 kB | 2.99 kB | 3.25 kB |
| ChangeHistory | 4.60 kB | 4.71 kB | 5 kB |
| DetailLayout + ChangeHistory | 5.28 kB | 5.38 kB | 5.5 kB |

## 4. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-change-history | "Show which field of the facet was changed, by its label" | `change` snippet, the label looked up by `c.item` | reading a field `key`, the change before it |
| tarol-change-history | "Only what happened to the field `height`" | `requests.tarolAudit({ ...q, item: 'height' })` with the facet as target | filtering the loaded page in the browser |

## 5. Seen on the way, not changed

* The same event twice in one save about the same object and item, with the same field, is still one change with that field twice, and
  `ChangeHistory` stops at it **[verified]**: the rows don't say which event they are from.
