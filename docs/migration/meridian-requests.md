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

* **Behaviour**, `changeForm` with `from`: `expectedVersion` moves on with the view while the user types, as long as no edited field was
  changed on the server too. Before, it stayed the version from before the first edit (SV-26). Nothing is overwritten unseen: untouched
  fields already hold the other person's values, and a field changed by both keeps the old version until it is resolved.
* **Behaviour**, `changeForm`: a submit refused with `Stream.VersionConflict` reads every query and list of this client that is on the page
  again, and is `pending` until they answered. The refusal stays in `formError`.
* **Behaviour**, `changeForm`: `initial` may hold `$state` proxies.
* New `ListOptions<T>` (`QueryOptions` and `key?: (row: T) => string`) as the type of `list`'s options. With `key` a row is in `items` once,
  in its first place, with its newer value. There is no default: `id` is not always the row's own (a finding carries its aggregate's id).
* **Behaviour**, `list`: `total` is the count of the newest page read, not of the first one.
* New `ChangeHistoryOptions.changesOnly` and the type `ChangesQuery`; `changeHistory` has two overloads. The history then sends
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

## 3. Tests **[verified]**

Each was seen failing without its fix, except the two marked *.

| Test | Where |
|---|---|
| a form starts from reactive values with a list | `tarol-svelte/test/edit.svelte.test.ts`, `tarol-components/test/records.test.ts` |
| the newer version while typing; the second save after a conflict, on another field and on the same one | `edit.svelte.test.ts`, `records.test.ts` |
| the server's bounds, one-sided too; an optional select back to nothing; a new line in a list of texts | `components.test.ts`, `records.test.ts` |
| a detail with a record table at 390 px does not scroll sideways | `records.test.ts` |
| a moved row once, with the newer value, and an honest total | `query.svelte.test.ts`, `records.test.ts` |
| `changesOnly` sends the three kinds; without it no `kind` is sent * | `history.svelte.test.ts` |
| `changesOnly` compiles with a repeatable `kind` and not with a single one | `tarol-codegen/test/generate.test.ts` |
| "Load more" over a page without changes | `tarol-components/test/history.test.ts` |
| a second click turns the sort around; a column without `reverse` keeps its direction * | `components.test.ts` |
| `Record<string, unknown>` | `generate.test.ts` |

`changesOnly` ran against a client double, not against a Tarol-Net that takes several kinds. **[unverified]**

## 4. Sizes

gzip / brotli **[verified]**, no budget raised:

| Bundle | Before | After | Limit |
|---|---|---|---|
| tarol-svelte bindings | 5.15 / 4.61 kB | 5.24 / 4.70 kB | 5.25 kB |
| `changeHistory` | 2.85 / 2.54 kB | 2.90 / 2.60 kB | 3.25 kB |
| `ListScreen` | 9.03 / 7.95 kB | 9.07 / 7.99 kB | 9.25 / 8 kB |
| `CommandForm` | 8.78 kB | 8.88 kB | 9 kB |
| `ScreenApp` | 35.78 / 29.84 kB | 35.95 / 30.00 kB | 40 / 35 kB |

The bindings and `ListScreen` (brotli) have about 10 bytes left: the next change there needs a decision about the budget.

## 5. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-svelte | "Two people edit one asset; the second save must work" | `changeForm(…, { from, expectedVersion })` and nothing else | copying the view into `initial`, submitting again in a loop |
| tarol-svelte | "The table throws `each_key_duplicate` after Load more" | `list(…, { key: (r) => r.id })` | filtering duplicates in the page, the index as `rowKey` |
| tarol-components | "Sort this list both ways from the header" | `sort: { value, direction, reverse }` | an own click handler, `sortBy` on a `list` table |
| tarol-change-history | "The history is empty although the asset was changed" | `changesOnly: true` with a client generated from a server that takes several kinds | raising `limit`, a cast around the generated query |

## 6. Left, and why

These belong to one larger design (tables over fields that no build knows), not to a fix:

* `FilterPanel` as a public component, filters for ranges, dates and "is empty", a column chooser;
* row actions whose form starts with values of the app's.

Seen on the way, unchanged:

* The "changed meanwhile" notice is `FormField`'s. In a `CommandForm` a conflict on a reference, a record, a list, a choice of several or a
  photo is not shown, so such a form is refused until it is opened again.
* `ReferenceField`, `ScanField` and `PhotoField` still show the client rule's bounds for a server error.
* `all()` and `readAll` have no `key`: a row that moves between two of their pages may be there twice.
* `ScreenList` cannot use `sort.reverse`: the document does not say which member sorts the other way (BC-31).
