---
name: tarol-change-history
description: >-
  Use when showing what changed on a Tarol object (a detail page's history, an audit trail of several objects) from
  Tarol.Audit's MapAudit entry. Covers changeHistory, toChanges, mergePages and chunkTargets from @clorat/tarol-svelte,
  ChangeHistory, batchLabels, changeEventId and changeFieldId from @clorat/tarol-components. Do not hand-write the audit
  request loop, chunk ids yourself, group rows by time in the page, or hard-code event and field names.
---

# tarol-change-history

## Rules

* The backend maps the audit list with `MapAudit("/history", "<policy>")` (Tarol.Audit). The generated client then has
  `requests.tarolAudit` (the name follows the entry); pass it to `changeHistory`, never build the URL yourself.
* `changeHistory(read, () => ids | null, options)` is called during component initialisation, like `query`. `targets`
  may read `$state`; `null` reads nothing. Any number of ids: they are sent as `target` arrays of at most `maxTargets`
  (default 100 = `AuditQuery.MaxTargets`) and the pages are merged newest first.
* A change appears only when no request with more pages could still hold a newer row; `more()` (the "Load more" button)
  follows every request's `next` (`after`). `limit` is 1 … 200, default 50.
* One change per event: `{ at, actor { kind, id, onBehalfOf? }, streamType, target, event, name, created, removed,
  fields: [{ field, before, after, beforeWithheld, afterWithheld }] }`. A lifecycle step has no fields.
* `Read` and `Denied` rows are left out; pass `access: true` for an access log.
* It revalidates on focus, after this client's own changes (with `Tarol-Read-After`) and on `live` topics' messages
  about one of the ids or a stream already shown.
* Labels come from the messages only: `event.<Stream>[.<Entity>].<Event>` (the stored alias in PascalCase:
  `item.marked_overdue` → `event.Item.MarkedOverdue`), `field.<Owner>.<field>` (the entity of an entity event, else the
  aggregate), `enum.<Type>.<Value>` with `enums` (`fieldEnums` of Tarol-Language's `messages.ts`). A missing message
  shows a readable name (`marked overdue`), never the raw id.
* Ids (targets, actors, ids in values) are named by `label(id)`: sync, async, or `batchLabels(load)` for one request
  per tick. Each id is asked once.

## Example

```svelte
<script lang="ts">
  import { ChangeHistory, batchLabels } from '@clorat/tarol-components';
  import { changeHistory } from '@clorat/tarol-svelte';
  import { requests, topics } from './api.js';
  import { fieldEnums } from './messages.js';

  let { id, names }: { id: string; names: (ids: readonly string[]) => Promise<Record<string, string>> } = $props();
  const history = changeHistory(requests.tarolAudit, () => [id], { live: topics.itemChanged });
  const label = batchLabels((ids) => names(ids)); // one request for the ids asked in the same tick
</script>

<ChangeHistory {history} {label} enums={fieldEnums} />
```

Several objects (a system and its components): `changeHistory(requests.tarolAudit, () => [system.id, ...componentIds])`
and `<ChangeHistory {history} {label} showTarget />` ("Webshop/shop-api: Renamed").

Snippets: `change(c, texts)` replaces one item (`texts.event`, `actor`, `time`, `target`, `field(name)`),
`value(v, { change, field, side, withheld })` one value, `empty()` the empty text. `title` names the list,
`locale` formats dates and numbers (default: the user's).

## Common mistakes

| Mistake | What happens |
|---|---|
| One request per id, or all ids in one request | 250 ids: one request is refused with 400 `target: Range`; per id, 250 requests |
| Sorting rows by their `at` text | `11:00+01:00` sorts after `10:30Z`; `mergePages` orders by the instant, then id |
| Showing a whole page of each request | rows of another request may belong between them; `changeHistory` waits for them |
| Keys like `history.renamed` | not found: the component asks `event.Item.Renamed` (`changeEventId`) |
| `label` that fetches per id | N requests; wrap the bulk read in `batchLabels` |
| A `null` before or after read as "withheld" | `null` is no value (`—`); only `withheld: ['before'\|'after']` (Tarol-Svelte BC-28) shows "withheld" |
| A history without `ready` and `violation` handling | not needed: `ChangeHistory` renders loading, empty and error (with the reference) through QueryState |

## AOT and size

No reflection, no runtime dependency. `changeHistory` adds about 2.8 kB gzip over `setTarol`; ChangeHistory is about
4.5 kB gzip (QueryState and the design's Button included).
