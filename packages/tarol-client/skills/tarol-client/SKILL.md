---
name: tarol-client
description: >-
  Use when calling a Tarol backend from TypeScript without Svelte: changes (POST/PUT/PATCH/DELETE), views and keyset
  lists, field errors, version conflicts, idempotent retries, the UI push hub /tarol/messages, or offline capture and
  reads. Covers createClient, change, read, readAll, Result/Violation, Id, Page, TokenProvider, connectPush, createOutbox,
  offlineReads and idbStore from @clorat/tarol-client. Do not hand-write fetch calls, parse problem JSON yourself, build
  your own IndexedDB queue, or install @microsoft/signalr.
---

# Tarol client (`@clorat/tarol-client`)

## Rules

1. Create one client per app: `createClient({ baseUrl, tokens })`. `tokens` is a `TokenProvider`
   (`token()`, `tenant()`, optional `refresh()`); the tenant is part of every cache key.
2. Every call returns `Result<T>`: check `r.ok`. Business failures are values: `r.violation.kind === 'invalid'`
   (`errors` maps backend field paths such as `lines[1].quantity` to codes such as `Range`) or `'error'` (`code` such as
   `Auction.NotSeller`, `Stream.VersionConflict`, `Idempotency.KeyReused`, `Auth.Required`, `Network`). A refusal's
   `reasons` (codes, Tarol-Net TN-36) are message ids: translate each. A warning to confirm (TN-37) has
   `confirm: { code, args }`: show `t(code, args)`, then send the same request with `headers: { 'tarol-confirm': code }`
   A change that needs a fresh sign-in or a second factor (codes `Auth.SignInAgain`, `Auth.SecondFactor`) has `signIn`: offer a
   button that calls `client.signInAgain?.(violation.signIn)`, then the person sends it again. In the outbox it is `failed`.
   (several comma-separated) and the same `key`. `details` has the
   same paths with each rule's `detail` (`{ reserve: [{ code: 'Range', detail: '1..1000000' }] }`). Only an aborted
   request throws. An attempt over `timeout` (30 s; `fileTimeout` 5 min with files; `{ timeout }` per call)
   is a network failure. Show `r.requestId` (the backend's `Tarol-Request-Id`) with an error so users can quote it.
3. Changes get an idempotency key automatically. To retry **the same user intent**, pass the same `key`; a replay
   answers `ok` with `replayed: true`. Never reuse a key for a different body (422 `Idempotency.KeyReused`).
4. Optimistic concurrency: pass `expectedVersion` (sends `If-Match`); the new version is `r.version`. A stale version is
   409 `Stream.VersionConflict`: reload, then let the user decide.
5. Lists are keyset-paged: pass `next` from the previous `Page` as `after`. There is no offset paging in this client.
   Every row (an export, a join): `readAll<Row>(tarol, path, { query, max })` follows `next` for you, at most `max` rows
   (default 5000); `value.complete` is `false` when the list was cut there. Never use `items` as the whole list unchecked.
   To count, ask the backend: `count: true` answers `total`; `facets: ['state']` answers `page.facets.state` (each
   `{ value, count }` over every row of the filters, most frequent first; `facetsCapped` names facets cut at 500). Never
   page through a list to count it.
   A set filter takes an array: `query: { tags: ['a', 'b'] }` sends `?tags=a&tags=b` (one key per element, in order;
   `[]` sends nothing). Never join values yourself (`'a,b'` is one value) and never pass objects.
6. Reads revalidate by ETag automatically (`notModified: true` on a 304). A view's `version` comes from its tag; pass it as
   `expectedVersion`, never read the `ETag` yourself (a proxy may add to it). After your own change the next read sends
   `Tarol-Read-After`; do not sleep or poll to see your write.
7. Push: `connectPush({ url, tokens })` from `@clorat/tarol-client/push`. Subscriptions survive reconnects. The hub has no
   replay, so refetch in `onReconnect`. Topics are `<system>.<name>`. A refused `Subscribe` or `publish` gives a
   `HubRefusal` `{ code, detail, message }` with `Hub.Forbidden`, `Hub.Topic`, `Hub.Key`, `Auth.Tenant`, `Hub.Disconnected` or
   `Hub.Error`; translate the `code`, never show or parse `message`. A forwarded message carries `revision` (the stream
   version after the event, a view's version) and `position` (its `Tarol-Position`); pass that as
   `read(path, { readAfter: m.position })` to read a list after the event, not before it (a projection lags the push).
   A **keyed** topic (an application event of Tarol-Net `AddUiEvents`, e.g. one edit session) is subscribed per key:
   `push.subscribe('atlas.session-changed', sessionId, (m) => …)`; only messages with that `key` arrive, the key is
   replayed after a reconnect, the unsubscribe leaves the other keys. Without a key the hub refuses it with `Hub.Key`.
   A presence topic (Tarol-Net `Presence`) is keyed: right after `subscribe` the hub sends the users subscribed to the key
   (`data.users`), then the whole list again on each join or leave. Watching it does not list you.

8. Offline (a PWA): `createOutbox({ client, store: idbStore('app'), scope: () => `${tenant}/${subject}` })` from
   `@clorat/tarol-client/outbox` (`idbStore` from `@clorat/tarol-client/idb`). `await outbox.submit(request, { label })`
   stores first, then sends; `state` is `sent` (with `result`), `queued` (offline, 5xx, 429: sent later with the **same**
   key) or `failed` (a refusal; `outbox.failed[i].violation` keeps `code`, `detail`, `reasons` and `confirm` until
   `retry(key)`, `confirm(key)` (a warning: resends with `Tarol-Confirm`) or `discard(key)`). A 401 sets `needsSignIn`: `flush()` after the sign-in. `subscribe(listener)` for a UI.
   `scope` must change together with the token (take both from the same session): an entry is sent only while `scope()` is
   the one it was submitted with. Entries of someone else stay stored, are not in `entries`, and wait for their person.
   Submits may overlap: a running send takes what is stored meanwhile, in capture order; no `flush()` after `submit`.
   Offline reads: `const reads = offlineReads({ store, scope, keep: (path) => path.startsWith('/children/') })`,
   `createClient({ fetch: reads.fetch })`; show `reads.savedAt(path)` ("as of …").
   Sign-out: the stores are unencrypted, so `await outbox.clear(); await reads.clear(); await oidc.logout();` in this order
   (`logout()` leaves the page). A sign-out the server forces (a refused refresh) runs only `onSignOut`: name the person
   there, `onSignOut: (ended) => { if (ended) void reads.clear(scopeOf(ended)); }` with the same `<tenant>/<person>` as
   `scope`. Never `clear()` without an argument there. `outbox.clear(…)` there loses unsent changes; without it they wait
   for their person. With `device` set the outbox sends `Tarol-Device` and `Tarol-Captured-At` (Tarol-Net 0.1.0-preview.6, TN-60); `captureHeaders: false` turns them off for an older backend.
9. Files (photos): a change's `files: { photo: blob }` sends it as `multipart/form-data`; `fileLink(client, path)` asks a
   file view for a signed link (`{ url, expiresAt }`) for `<img src>`. See the `tarol-photos` skill.
10. Operations (an AI call, a PDF): `run(request)`. No key, a POST is never repeated, no revalidation. With `file: true` the
   value is a `FileAnswer` (`{ blob, name? }`): `saveFile(r.value)` downloads it.

## Example

```ts
import { createClient, type Created, type Page } from '@clorat/tarol-client';

const tarol = createClient({ baseUrl: '/api', tokens });

const r = await tarol.change<Created>({ method: 'POST', path: '/auctions', body: { reserve: 100 } });
if (r.ok) {
  const bid = await tarol.change(
    { method: 'POST', path: `/auctions/${r.value.id}/bids`, body: { amount: 150 } },
    { expectedVersion: r.value.version },
  );
  if (!bid.ok && bid.violation.kind === 'error' && bid.violation.code === 'Stream.VersionConflict') {
    // reload the auction and show the new state
  }
} else if (r.violation.kind === 'invalid') {
  showFieldErrors(r.violation.errors); // { reserve: ['Range'] }
}

const first = await tarol.read<Page<AuctionRow>>('/auctions', { query: { sort: 'HighestBid', limit: 20 } });
if (first.ok && first.value.next) await tarol.read<Page<AuctionRow>>('/auctions', { query: { sort: 'HighestBid', limit: 20, after: first.value.next } });
```

## Common mistakes

| Mistake | What happens |
|---|---|
| `try { … } catch` around a change to catch a 400/409 | nothing is thrown; the failure is in `r.violation` |
| a new `key` per retry of the same submit | the backend may apply the intent twice |
| `query: { offset: 40 }` | works on the backend, but breaks keyset paging and is capped at 1000; use `after` |
| `limit: 500` | `{ kind: 'invalid', errors: { limit: ['Range'] } }` (1–200) |
| a typo in a list key (`{ selller: 'x' }`) | 400 `{ kind: 'invalid', errors: { selller: ['Unknown'] } }`, not an unfiltered page |
| `onRefused: (topic, reason) => reason.startsWith('Forbidden')` | the hub's text is wrapped by SignalR and the code is `Hub.Forbidden`: compare `refusal.code` |
| a topic without a dot (`bids`) | `TypeError: not a topic` before anything is sent |
| `{@html}` of server text | never do it; render text |
| `outbox.submit` without a signed-in scope | throws `outbox.submit needs a scope`; nothing is stored for nobody |
| `clear()` without a scope in `onSignOut` | `scope()` can already be the person who signed in in another tab (`lastSession`): **their** data is removed, the old person's stays |
| `clear()` when no scope is known | rejects with `outbox.clear needs a scope`; nothing was removed: `clear('<tenant>/<person>')` |
| `scope` from one place, `tokens` from another | an entry can be held back, or sent with a token that is not its person's: derive both from one session |
| `device` set against a backend before TN-60 (without `captureHeaders: false`) | a cross-origin preflight refuses the headers: every attempt is `Network` |

## Notes

* No dependencies; ESM only; nothing runs at import, so it is safe outside a browser.
* Ids are `Id<'Auction'>` (branded UUID strings): `asId<'Auction'>(s)` throws a `TypeError` for anything else.
* `Option<T>` members arrive as `T | null`.
