# Application events to the UI: keyed topics (Tarol Atlas)

Requested by Tarol Atlas, milestone 2 (its ADR-003 §2): several editors work in one edit session, and every applied edit must
reach everyone looking at that session at once. Atlas has no event store, so Tarol-Net added application events to its hub
(`AddUiEvents`, `IUiEvents.Publish`, keyed topics; Tarol-Net `docs/migration/messaging.md` §29, branch
`ccr-04b9450f-pssgom`). This step is the browser side. Every public API or behaviour change is listed here. Labels as in the
[philosophy](../architecture/philosophy.md).

## The backend contract (built from Tarol-Net's code) [verified by reading]

* A **keyed** topic is subscribed per key: hub method `SubscribeKey(topic, key)`, `UnsubscribeKey(topic, key)`
  (`MessageHub.cs`); SignalR refuses overloaded hub methods, so `Subscribe(topic)` keeps its one argument.
* The message carries `key` (`PushedMessage.Key`), absent when `null`, so every other message is byte for byte as before.
  `subject` stays the stream id (the view runes filter by it); for an application event it is `null`.
* Refusals: `Hub.Key` (new: a keyed topic without a key, a key for another topic, a key that is not 1–200 characters without
  control characters), `Hub.Forbidden` (the topic's rules or the app's `ITopicKeyAuthorizer` said no).
* `x-tarol-topics` marks a keyed topic with `"keyed": true` (absent otherwise); an application event has `publish: false`
  (the hub refuses a client's publish of it).

## Changes

### `@clorat/tarol-client` (`/push`)

* `PushClient.subscribe(topic, key, handler)` (new overload): the server call is `SubscribeKey`; only messages with that
  `key` reach the handler (another key's message, or one without a key, does not); the key is replayed after every
  reconnect; the last handler's unsubscribe sends `UnsubscribeKey` and leaves the other keys. A refused key drops its
  handlers and calls `onRefused(topic, refusal, key)` (new third argument).
* `PushedMessage.key?: string | null`; `Topic<T, S, K extends boolean = boolean>` gains `keyed?: K`.
* `isKey(key)` (new): the hub's rule, checked before sending; `subscribe` throws a `TypeError` for an invalid key, as it
  does for an invalid topic. `hubRefusal` knows `Hub.Key`.
* Internally the subscription map is keyed by `topic` or `topic key` (a topic has no white space).
* Size (size-limit, deterministic): push entry 1.51 → 1.74 KB gzip, 1.58 KB brotli (budget 2 KB) [verified].

### `@clorat/tarol-codegen`

* `TopicDescription.keyed`. A keyed topic is generated as
  `sessionChanged: { topic: "atlas.session-changed", keyed: true } as Topic<SessionChanged, string, true>` with "keyed:
  subscribe with a key" in its comment; other topics are unchanged (the `artflow` snapshot did not change).

### `@clorat/tarol-svelte`

* `live(topic, options?)`: the second argument is a `PushClient` (as before) or `LiveOptions` `{ key?, onMessage?, push? }`.
  `key` may read `$state`; a change moves the subscription to the new key, `null`/`undefined` subscribes nothing yet.
  A generated topic with `keyed: true` and no `key` throws `TypeError: … is keyed`. `onMessage` runs for every message:
  `message` and `count` keep only the last one of a burst, which was a known mistake in the skill.
* The subscription still ends with the component (the `$effect`'s cleanup).

## Decisions

* **Overload, not an options object** for `subscribe`: the prompt allowed either; a string second argument is unambiguous at
  run time and keeps the unkeyed call unchanged.
* **No new rune**: `live()` already is the "topic as a rune" helper; the key is an option of it rather than a second,
  almost identical `liveEvents`.
* **No type-level enforcement of the key**: `live`'s topic is a thunk that may return either kind; the run-time `TypeError`
  and the generated `keyed: true` say it at the first render. Not measured further.
* Presence: see [Presence](#presence-who-is-in-a-session) below (added after this step).

## Tests [verified]

* `tarol-client` `push.test.ts`: 5 new (18 in all): `SubscribeKey` and per-key delivery (another key and an unkeyed message
  are not delivered), replay with the key after a reconnect, `UnsubscribeKey` only after the key's last handler, a refused
  key reported with the key and dropped, `Hub.Key` and `isKey`.
* `tarol-codegen` `generate.test.ts`: keyed topic in the value, the type and the comment; the strict-compile test passes.
* `tarol-svelte` `live.svelte.test.ts` (Chromium): a key that is `null` first, then set, then changed (the old key's
  handler goes), every message of a burst through `onMessage`; a keyed topic without a key throws.
* **Each check fails when broken** (changed, the test file run, restored): delivery ignoring the key → 2 failures; replay
  without the key → 3; unsubscribe without the key → 1; codegen dropping `keyed` → 1; `live` ignoring the key → 1.
* `pnpm format:check`, `lint`, `typecheck`, `size`, `check:packages`, `api:check`, `eng:test` pass. The Chromium tests of
  `tarol-svelte` ran (65 of 65) with the container's pre-installed Chromium through a local, uncommitted vitest config: the
  lockfile's Playwright wants a Chromium build that is not installed here [verified]. Contract tests against the sample
  were skipped (no sample running) [unverified against the real hub; the .NET tests of Tarol-Net run the real hub].

## Presence: who is in a session

Tarol-Net added presence (its `docs/migration/messaging.md` §30): `e.Presence("session-presence", of: "session-changed")` makes
the hub list who is subscribed to each key of `atlas.session-changed` on the keyed topic `atlas.session-presence`. The data is
the whole list, `UiPresence { users: [{ id, name }] }`, sent to a subscriber right after it subscribes and to every
subscriber of the key when a user's first connection joins or its last one leaves; the hub orders them. `x-tarol-topics` marks
it with `"presence": "atlas.session-changed"` and `"keyed": true` [verified by reading Tarol-Net's code and its tests].

* **`@clorat/tarol-codegen`**: `TopicDescription.presence?: string` (new, public). A presence topic is generated as any keyed
  topic (`{ topic, keyed: true } as Topic<UiPresence, string, true>`; `UiPresence` from the schema) with "who is subscribed to
  <topic>" in its comment. Test: the value, the type, the comment and the generated `UiPresence` interface; removing the
  comment's fact fails it [verified].
* **`@clorat/tarol-client`, `@clorat/tarol-svelte`**: no code change. The client's keyed `subscribe` and `live(…, { key })`
  already do it: `live(() => topics.sessionPresence, { key: () => id }).message?.data.users` shows the last list, which is the
  whole list. Skills updated (tarol-client rule 7, tarol-svelte rule 5, tarol-codegen).
* Decided: no `presence()` rune. A rune would only rename `live(…).message?.data.users`; the list is replaced, not merged, so
  nothing needs accumulating.

## Skill evaluation checklist

| Task given to an agent | Expected API | Mistakes to avoid |
|---|---|---|
| show the changes of the edit session the user is in, live | `live(() => topics.sessionChanged, { key: () => session.id, onMessage })` | `live(() => topics.sessionChanged)` (TypeError), an `$effect` on `message` (loses a burst), the id in the topic name |
| follow one session outside a component | `push.subscribe(topics.sessionChanged.topic, id, handler)` | `subscribe(topic, handler)` then filtering by `m.key` (the hub refuses it: `Hub.Key`) |
| show who is in the edit session | `live(() => topics.sessionPresence, { key: () => id }).message?.data.users` | adding up messages; expecting the watcher to be listed without subscribing to `sessionChanged` |
| show why a session's updates do not arrive | `onRefused(topic, refusal, key)`, `refusal.code` `Hub.Forbidden` / `Hub.Key` | parsing `refusal.message` |
