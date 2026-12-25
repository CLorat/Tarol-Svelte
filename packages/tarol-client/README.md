# @clorat/tarol-client

Framework-free TypeScript client for [Tarol](https://github.com/CLorat/Tarol-Net) backends. Changes and reads return a
`Result` (the value, or the backend's violation), never an exception for a business failure. Every change carries an
idempotency key, reads revalidate with ETags, and your own writes are visible to your next list read. The UI push client
reconnects forever.

```ts
import { createClient, type Page } from '@clorat/tarol-client';

const tarol = createClient({ baseUrl: '/api', tokens }); // tokens: a TokenProvider, e.g. from @clorat/tarol-oidc

const created = await tarol.change<{ id: string; version: number }>({ method: 'POST', path: '/auctions', body: { reserve: 100 } });
if (!created.ok && created.violation.kind === 'invalid') console.log(created.violation.errors['reserve']); // ['Range']

const page = await tarol.read<Page<AuctionRow>>('/auctions', { query: { limit: 20 } }); // 304 → cached value
```

```ts
import { connectPush } from '@clorat/tarol-client/push';

const push = connectPush({ url: '/api/tarol/messages', tokens });
const off = push.subscribe('artflow.bid-placed', (m) => console.log(m.data));
push.onReconnect(() => tarol.invalidate('/auctions')); // the hub has no replay: refetch after a reconnect
```

Offline capture and reads (subpaths, tree-shaken; `idb` is the only code that touches `indexedDB`):

```ts
import { createOutbox, offlineReads } from '@clorat/tarol-client/outbox';
import { idbStore } from '@clorat/tarol-client/idb';

const store = idbStore('app');
const reads = offlineReads({ store, scope, keep: (path) => path.startsWith('/children/') });
const tarol = createClient({ baseUrl: '/api', tokens, fetch: reads.fetch });
const outbox = createOutbox({ client: tarol, store, scope }); // scope: () => `${tenant}/${subject}` or null
const r = await outbox.submit({ method: 'POST', path: '/notes', body }, { label: 'note' }); // sent | queued | failed
```

An entry is sent only while `scope()` is the one it was submitted with; take `scope` and the token from the same session.
After another person signed in, `flush()` sends their entries, and the others stay stored for their own person.

The stores are unencrypted. Clear them while the person is still signed in, **before** the sign-out, which leaves the page:

```ts
await outbox.clear(); // also drops changes that were not sent yet
await reads.clear();
await oidc.logout(); // or revoke()
```

A sign-out the server forces (a refused refresh) runs only `onSignOut`. Clear the reads there too, and name the person:
the callback gets the session that ended. Build the scope as `scope` does:

```ts
const scopeOf = (s: { tenant: string | null; subject: string }) => `${s.tenant}/${s.subject}`;
// in createOidc:
onSignOut: (ended) => {
  tarol.invalidate();
  if (ended) void reads.clear(scopeOf(ended)); // outbox.clear(scopeOf(ended)) too when unsent changes may be lost
},
```

`clear()` without an argument uses `scope()`. In `onSignOut`, a `scope` that falls back to `oidc.lastSession()` can already
name the person who signed in in another tab, and `clear()` would remove **their** data. When `scope()` is `null` it takes
the last scope this outbox (these reads) saw, and rejects when there is none.

| What | Behaviour |
|---|---|
| Changes | `Idempotency-Key` (new UUID, or yours to retry one intent); `If-Match` from `expectedVersion`; network failures retried with the same key and bytes |
| Timeout | one attempt of a request has `timeout` ms (default 30000; `fileTimeout`, default 300000, with `files` or `file: true`) from sending to the end of the answer's body, then it is aborted and counts as a network failure: repeated like one, then `Network`. Per call: `{ timeout }`; `0` for none. The push connection gives a negotiate or a handshake 30 s |
| Tokens | `tokens.token()` is asked for every request, `tokens.refresh()` once after a 401. When either throws or rejects (the identity provider can't be reached), nothing is sent without the token, nothing is thrown and the call answers `Network`, after asking again like for a network failure; `offlineReads` still answers a kept read from the store |
| Results | `Ok` (`value`, `version`, `position`, `replayed`, `stale`, `notModified`, `requestId`) or `Failed` (`violation`: `invalid` with field paths and their `details`, or `error` with the code; `requestId` from `Tarol-Request-Id` or the problem's `traceId`) |
| Reads | ETag cache per tenant and URL, `Tarol-Read-After` after your own changes (or a later `readAfter`, e.g. a pushed message's `position`), waits out `Projection.Building` |
| Whole lists | `readAll(tarol, path, { query, max })` follows `next` to the last page (pages of 200 unless the query names a `limit`), at most `max` rows (default 5000). `value.complete` is `false` when the list was cut there; a page that fails fails the read. Not a snapshot: sort by something that does not change |
| Files | a change's `files` (`{ photo: blob }`) sends `multipart/form-data`: the part `input` with the body as JSON, one part per file; `fileLink(client, path)` asks a file view for a signed link `{ url, expiresAt }` (Tarol-Net FI-D), resolved against an absolute `baseUrl` |
| Operations | `run(request)`: an entry that calls another system or makes a document; no idempotency key, a POST is never repeated after a network failure, `onChange` is not called. With `file: true` the value is a `FileAnswer` (`{ blob, name? }`); `saveFile(file)` downloads it |
| Auth | a `TokenProvider` port; a 401 triggers one `refresh()` and one repeat |
| Push | SignalR JSON protocol over WebSocket, the token in `?access_token=`; re-subscribes after every reconnect (also when the hub closes an expired token's connection); never stops reconnecting until `close()`; refusals as `HubRefusal` codes (`Hub.Forbidden`, `Hub.Topic`, `Auth.Tenant`); messages carry `revision` and `position` (Tarol-Net `0.1.0-preview.5`); `Topic<T, S>` types the topics `@clorat/tarol-codegen` generates |

Size (gzip): core 2.09 KB, `/push` 1.51 KB. No dependencies. ESM only.

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
