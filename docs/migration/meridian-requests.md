# Step 43: what the Tarol Meridian prototype found

Tarol Meridian (a prototype of an integrated management system: assets with fields that an administrator defines) was built with these
packages and reported ten faults. Each was reproduced by a test on `main` at `cbb9763` first. Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. What was wrong, and what is fixed **[verified]**

| # | Fault | Now |
|---|---|---|
| 1 | A row action on a record with a list value could not open (`DataCloneError`): `ScreenActions` keeps the row in `$state`, and `changeForm` copied its initial values with `structuredClone`, which refuses a proxy | the initial values may be reactive |
| 2 | An edit form with `from` kept the version from before the edit for as long as anything was typed. After another person's change to **another** field, every save got 409 `Stream.VersionConflict` until the form was closed | the form takes the newer version when no field waits for a decision, and reads the view again after this 409: the second save works. `CommandForm` profits |
| 3 | `FormField` showed the client rule's bounds although the server had refused the value with others | the server's bounds are shown |
| 4 | An optional `select` in a `FormField` (so every optional enum of a `CommandForm`) could not go back to nothing | it has an empty first choice, which is `null` |
| 5 | The list-of-texts input of `CommandForm` dropped a new line and spaces while they were typed | the text stays as typed; the input still gets the trimmed lines |
| 6 | A record table in a `ScreenDetail` widened the page on a phone (scroll width 579 px at 390 px) | the column may shrink, the table scrolls in itself |
| 7 | A keyset list showed a row twice when its sort value changed between two pages; a table keyed by the id threw `each_key_duplicate` | `list(…, { key })` |
| 8 | A page of refused calls hid all changes of an object: `ChangeHistory` was empty, without "Load more" | "Load more" stays while there are older rows; `changesOnly` asks the server for changes |
| 9 | A column over a `list` sorted one way only | `sort.reverse` |
| 10 | tarol-codegen typed a map of any JSON as `object`, and refused `additionalProperties: {}` | `Record<string, unknown>` |

## 2. Every public API and behaviour change

### `@clorat/tarol-svelte`

* **Behaviour**, `changeForm` with `from`: the `expectedVersion` it sends follows the view (section 3, SV-62).
* **Behaviour**, `changeForm` with `from`: a submit refused with `Stream.VersionConflict` reads every query and list of this client that is
  on the page again, and is `pending` until they answered. The refusal stays in `formError`. Without `from` nothing is read again and the
  version is the one at submit, as before: the values are still the old ones, so a newer version would only make the second click overwrite
  the other person's change (section 8).
* **Behaviour**, `changeForm` with `optimistic` and `from`: the values are compared with the view once the answer is there. The patch made
  the view equal to the input, so its rollback looked like another person's change of an untouched field and took what the user typed
  away.
* **Behaviour**, `changeForm` with `from`, with `optimistic` or without: what the user types while a change is sent is no conflict with that
  change. It was one, and the next submit was refused with `Stream.VersionConflict`.
* **Behaviour**, `changeForm`: `initial` may hold `$state` proxies.
* New `ListOptions<T>` (`QueryOptions` and `key?: (row: T) => string`) as the type of `list`'s options. With `key` a row is in `items` once,
  in its first place, with its newer value. There is no default: `id` is not always the row's own (a finding carries its aggregate's id).
  Only a row of a later page replaces one of an earlier page: the same key twice inside one page is a wrong key, and the table still throws
  `each_key_duplicate` for it.
* **Behaviour**, `list`: `total` is the count of the newest page read, not of the first one.
* New option `changesOnly: true` of `changeHistory` with the types `ChangesOnlyOptions` and `ChangesQuery`, as an overload of its own;
  `ChangeHistoryOptions` is as before, also as the type of a variable. The history then sends
  `kind=Created&kind=Changed&kind=Removed`. It is not the default, and compiles only when the generated `TarolAuditQuery.kind` is an array: a
  server that knows one kind takes the last of a repeated key, and the history would miss changes without a word (BC-36).

### `@clorat/tarol-components`

* New `Column.sort.reverse?: string`: the `sort` member of the other direction. A second click on the header turns the sort around, and
  `aria-sort` follows. Without it a second click changes nothing, as before.
* **Behaviour**, `FormField`: the detail of a server error comes before the bounds of the rule, also a one-sided one (`10..`, `..500`).
* **Behaviour**, `FormField type="select"` without `required`: an empty first choice (`placeholder` is its text) that gives `null`. A required
  one is unchanged.
* **Behaviour**, `CommandForm`: a list of texts keeps what is typed; the values sent are the same.
* **Behaviour**, `ScreenDetail`: the value column has a minimum of 0, the label column of 8rem.
* **Behaviour**, `ScreenList` passes the row's `id` as the list's `key`.
* **Behaviour**, `ChangeHistory`: "Load more" is shown while `hasMore`, also when no change is; the empty text waits until there are no
  older rows.

### `@clorat/tarol-codegen`

* An object schema without members in a member, a parameter or an array is `Record<string, unknown>` (was `object`), also with
  `additionalProperties: {}` or `true`. A named schema without members (an empty command body) stays `object`. `JsonNode` changes with it:
  regenerate the client.
* **What `Record<string, unknown>` refuses that `object` accepted**, in a value the app sends (checked with `tsc --strict`): a value whose
  type is an `interface` or a class, a `Date` too (`Index signature for type 'string' is missing`: declare it with `type`, or spread it,
  `{ ...value }`), and, where a map is expected, an array. In `JsonNode` an array of texts still fits, but not one with `null` in it
  (`(string | null)[]`), a `readonly` one (copy it, `[...values]`) or one of `interface` values. `object` took all of them, because it is
  every value that is no primitive.

## 3. The change to SV-26

SV-26 said: "the submit sends the version the edit started from". The owner changed that on 2026-12-29 (SV-62 in
[decisions.md](decisions.md)): the version follows the view while no field is in conflict; a field changed on both sides keeps the old one, so its submit is a 409 until the
user decides.

Why: kept from before the edit, the version makes every save after another person's change to **another** field a 409 for good, although the
form already shows that change; nothing is overwritten unseen, because an untouched field takes the other person's value and a field both
changed is a conflict.

## 4. Tests **[verified]**

Each was seen failing without its fix, except the two marked *.

| Test | Where |
|---|---|
| a form starts from reactive values with a list | `tarol-svelte/test/edit.svelte.test.ts`, `tarol-components/test/records.test.ts` |
| the newer version while typing; the second save after a conflict, on another field and on the same one, with `optimistic` too | `edit.svelte.test.ts`, `records.test.ts` |
| the server's bounds, one-sided too; an optional select back to nothing; a new line in a list of texts | `components.test.ts`, `records.test.ts` |
| a detail with a record table at 390 px does not scroll sideways | `records.test.ts` |
| a moved row once, with the newer value, and an honest total | `query.svelte.test.ts`, `records.test.ts` |
| `changesOnly` sends the three kinds; without it no `kind` is sent * | `history.svelte.test.ts` |
| `changesOnly` compiles with a repeatable `kind` and not with a single one | `tarol-codegen/test/generate.test.ts` |
| "Load more" over a page without changes | `tarol-components/test/history.test.ts` |
| a second click turns the sort around; a column without `reverse` keeps its direction * | `components.test.ts` |
| `Record<string, unknown>` | `generate.test.ts` |
| without `from`: a second submit after a conflict is refused again and the page is not read for it; a row action too, until it is opened on the newer row | `edit.svelte.test.ts`, `records.test.ts` |
| unchanged without `from` (seen failing on a form that remembers a version): the version is read at submit, `reset(values)` for another record sends that record's, a form without `expectedVersion` never sends one, an effect that saves on every change of the values ends | `edit.svelte.test.ts` |
| what is typed while a change is sent is no conflict with it, with `optimistic` and without | `edit.svelte.test.ts` |
| the same key twice inside one page stays, and the table refuses it | `query.svelte.test.ts`, `records.test.ts` |
| `changeHistory` takes a variable of type `ChangeHistoryOptions` | `generate.test.ts` |
| nothing is no choice in a required select; the server's newer entries in a list of texts; a closed page's queries are not read after a conflict | `components.test.ts`, `records.test.ts`, `edit.svelte.test.ts` |

`changesOnly` ran against a client double, not against a Tarol-Net that takes several kinds. **[unverified]**

## 5. Sizes

gzip / brotli **[verified]**, no budget raised:

| Bundle | Before | After | Limit |
|---|---|---|---|
| tarol-svelte bindings | 5.15 / 4.61 kB | 5.25 / 4.71 kB | 5.25 kB |
| `changeHistory` | 2.85 / 2.54 kB | 2.88 / 2.58 kB | 3.25 kB |
| `ListScreen` | 9.03 / 7.95 kB | 9.07 / 7.99 kB | 9.25 / 8 kB |
| `CommandForm` | 8.78 kB | 8.88 kB | 9 kB |
| `ScreenApp` | 35.78 / 29.84 kB | 35.95 / 30.00 kB | 40 / 35 kB |

The bindings have 3 bytes left and `ListScreen` (brotli) about 10: the next change there needs a decision about the budget. To fit, `form`
has one function for errors that no field shows and one that forgets the last submit, and `query` reads the `live` option in one line; none
of them changes behaviour.

## 6. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-svelte | "Two people edit one asset; the second save must work" | `changeForm(…, { from, expectedVersion })` and nothing else | copying the view into `initial`, submitting again in a loop |
| tarol-svelte | "The table throws `each_key_duplicate` after Load more" | `list(…, { key: (r) => r.id })` | filtering duplicates in the page, the index as `rowKey` |
| tarol-components | "Sort this list both ways from the header" | `sort: { value, direction, reverse }` | an own click handler, `sortBy` on a `list` table |
| tarol-change-history | "The history is empty although the asset was changed" | `changesOnly: true` with a client generated from a server that takes several kinds | raising `limit`, a cast around the generated query |

## 7. Left, and why

These belong to one larger design (tables over fields that no build knows), not to a fix:

* `FilterPanel` as a public component, filters for ranges, dates and "is empty", a column chooser;
* row actions whose form starts with values of the app's.

Seen on the way, unchanged:

* The text of `Stream.VersionConflict` says "Reload and try again". In a dialog that means: close it and open it again.
* The "changed meanwhile" notice is `FormField`'s. In a `CommandForm` a conflict on a reference, a record, a list, a choice of several or a
  photo is not shown, so such a form is refused until it is opened again (since [step 46](meridian-requests-3.md) each of them shows it; a view carries no photo).
* `ReferenceField`, `ScanField` and `PhotoField` still show the client rule's bounds for a server error.
* `all()` and `readAll` have no `key`: a row that moves between two of their pages may be there twice.
* `ScreenList` cannot use `sort.reverse`: the document does not say which member sorts the other way (BC-31).

## 8. Open: a version for a form without `from`

A question for the owner. The hazard is older than this step. New is one more way to it: another form's version conflict reads the page
again, as its save already did. **[verified]**

A form with `expectedVersion: () => view.version` and without `from` sends the version the view has at the submit, but its values stay as
they were. When the view reads again meanwhile (a `live` topic, the focus, the rollback of a
patch, another form's save or version conflict on the same page), old values go with the newer version, and another person's change is overwritten without a word. A generated row action is such a form: its
values are those of the row at the click. For a form whose values are not the record's (a bid) the same behaviour is right.

The form cannot keep the first version by itself, because it does not know which version its values are of: after a save, and after
`reset(values)` for another record, it would have to guess, and a wrong guess is an overwrite or a 409 that never ends.

Proposed: the app says it, and nothing changes for a form that does not. `expectedVersion` also takes a number, the version `initial` is
of, which is sent as it is; `reset(values, version)` brings the next pair; after a save the app passes the version of its result.
`ScreenActions` then notes the view's version when a row's command is opened and passes it, so the command is refused until it is opened
on the newer row. The bindings have 3 bytes left (section 5), so it needs a decision about the budget too. **[unverified]**

**May `changeForm` get this, and may the generated row actions use it?** Until then the skill says: an edit form over a view passes `from`.

Step 45 closed it for the generated row actions without a new API: `ScreenActions` notes the version when it opens the form and passes a
function that returns it ([meridian-requests-2.md](meridian-requests-2.md)). The question about `changeForm` itself is still open.
