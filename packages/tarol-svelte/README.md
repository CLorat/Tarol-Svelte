# @clorat/tarol-svelte

Svelte 5 runes for [Tarol](https://github.com/CLorat/Tarol-Net) backends, on top of `@clorat/tarol-client`: reactive
views and keyset lists, forms bound to backend changes with field errors on the right field, and push topics as one rune.

```svelte
<!-- App.svelte -->
<script lang="ts">
  import { createClient } from '@clorat/tarol-client';
  import { connectPush } from '@clorat/tarol-client/push';
  import { setTarol } from '@clorat/tarol-svelte';

  const client = createClient({ baseUrl: '/api', tokens });
  setTarol(client, connectPush({ url: '/api/tarol/messages', tokens }));
</script>
```

```svelte
<!-- Auctions.svelte -->
<script lang="ts">
  import { list } from '@clorat/tarol-svelte';

  let settled = $state(false);
  const auctions = list<AuctionRow>(() => ({ path: '/auctions', query: { settled, limit: 20 } }), { live: 'artflow.bid-placed' });
</script>

{#each auctions.items as a (a.id)}<p>{a.id}: {a.highestBid}</p>{/each}
{#if auctions.hasMore}<button onclick={() => auctions.more()}>…</button>{/if}
```

```svelte
<script lang="ts">
  import { changeForm } from '@clorat/tarol-svelte';
  const form = changeForm((i: { reserve: number }) => ({ method: 'POST', path: '/auctions', body: i }), { reserve: 100 });
</script>

<input type="number" bind:value={form.values.reserve} onblur={() => form.touch('reserve')} aria-invalid={!!form.error('reserve')} />
<button disabled={form.pending} onclick={() => form.submit()}>…</button>
```

| Rune | What |
|---|---|
| `query(() => request, options)` | a view: `value`, `version`, `loading`, `violation`, `stale`, `refresh()` |
| `list(() => request, options)` | a keyset list: `items`, `total`, `hasMore`, `more()`, `refresh()`; a filter change starts at page 1, a revalidation keeps the pages loaded (at most 20); `key: (row) => row.id` shows a row once when it moved between two pages |
| `all(() => request, { max })` | a whole list, for what computes on every row (a graph, a join, a sum): the pages followed to the end, at most `max` rows (default 5000); `items`, `total`, `complete`, `truncated` (the list is longer than `max`: say so on the page), `refresh()` |
| `changeHistory(requests.tarolAudit, () => ids, options)` | the change history of any number of objects over Tarol.Audit's `MapAudit`: ids sent as arrays of at most `maxTargets`, pages merged newest first, `more()`, one change per event, with the `item` of a list it is about; asks again a few times while the change log is behind this client's own change; `Read`/`Denied` only with `access`; `changesOnly` asks a server that takes several kinds for changes only |
| `changeForm(change, initial, options)` | `values` (bindable), `errors` by backend field path, `formError`, `pending`, `touch()`, `submit()`; `optimistic: (input) => view.patch(…)` shows the result at once and rolls back on a failure (409 included) |
| `changeForm(…, { from: () => view.value })` | an edit form over a live view: untouched fields follow the server, an edited field keeps the input and reports `conflict(path)` / `resolve(path, 'mine' \| 'theirs')`; the submit sends the version those values are based on, and a 409 reads the view again (SV-26, SV-62) |
| `query(…).patch(update)`, `list(…).patch(update)` | show a value before the backend answers; return the rollback |
| `action(change, options)` | a change run from a button, without a form: `run(input, { expectedVersion })`, `pending`, `violation`, `code`, `requestId`; same key for a retry of the same input; reads the queries again after a 409 `Stream.VersionConflict` |
| `live(() => topic)` | the latest push `message` on a topic and a `count` |

Queries revalidate on window focus, after every change this client commits, and on their `live` topics (and after a push
reconnect, since the hub has no replay). Reads are cheap: the client sends `If-None-Match` and reuses 304s.

A view by id names its stream: the generated `requests.auctionView({ auction })` carries `subject: auction`, so
`query(…, { live: 'artflow.bid-placed' })` re-reads only for bids on that auction (the message's `subject`). Use
`live: { topic, subject: null }` for a topic whose messages are about another stream (e.g. a saga's). A list has no
subject and re-reads on every message. A burst of messages makes one read in flight and at most one after it.

Size: 5.47 kB gzip / 4.9 kB brotli compiled (budget 5.47 kB), without Svelte and `@clorat/tarol-client`. Plain Svelte 5 apps (SV-3); nothing touches
`window` at import time.

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
