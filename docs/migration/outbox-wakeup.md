# Step 36: the outbox sends what is stored during a send

Tarol Workbook's WS-32 (a) (`docs/upstream-suggestions.md` there): two answers given quickly on a phone, and the second one
stayed in the outbox with nothing sending it. Workbook flushes again after such a `submit` (`ui/src/lib/offline.ts`).
WS-32 (b), (c) and (d) (`submit` returns the key, `subscribe` says what happened, a `wait`) are API additions and not part of
this step.

## 1. What was wrong

`run()` in `outbox.ts` looped over a copy of the entries taken when it started, and `flush()` hands every caller the one
running promise. **[verified]** by the new tests on `main`'s source (§3):

* **`submit` during a send**: the entry was stored and added to `entries`, `flush()` returned the running send, which did not
  have the entry in its copy. `submit` answered `{ state: 'queued', result: undefined }`. The send ended without a retry
  timer, as nothing had failed, so the entry waited for the next `submit`, `flush()` or `online` event.
* **`retry(key)` and `confirm(key)` during a send**: the same, when the send had already passed the entry.
* **`flush()` at the very end of a send**: `running` was set back to `null` in a `.finally()` on the send's promise, one
  microtask after the send had returned. A `flush()` in between (a `submit` whose store write finished just then) joined a
  send that was over, and sent nothing.
* **`dispose()` during a send**: the timer was cleared, but a send that then failed set a new one, which nothing cleared.

The `online` event and the retry timer call `flush()` and had the same two gaps; they have no code of their own.

## 2. Changes (every public API and behaviour change)

No new API; the API reports are unchanged (`pnpm api:check`).

* **Fix**: a send takes the oldest pending entry, looked up again after every answer, until none is left. What is stored or
  set pending again during a send is sent by it, in capture order. Each round either ends the send (a 401, a transient
  failure) or takes its entry out of `pending` (sent, or refused and `failed`), so the loop ends, and a failing network is
  still one request and then the delay.
* **Fix**: `running` is set back in the send itself, in the same turn as its last look at the entries and before the
  listeners are told. A `flush()` after that starts a new send.
* **Behaviour change**: `submit` resolves when its own entry was attempted, with that attempt's answer, and no longer at the
  end of the send it joined. Without this, the first of two quick submits would have waited for the second one's answer too.
  A `submit` that joined a send answered `queued` without a result before; it answers `sent` or `failed` now when the send
  reaches its entry. It still answers `queued` without a result when the entry was not attempted: offline, or an older entry
  stopped the send (a 401, a transient failure). The entry then goes with the next attempt, as before.
* **Behaviour change**: after `dispose()` a running send sets no retry timer. It still finishes the request that is on its
  way and goes on with the pending entries; `flush()` by hand still works.
* **Behaviour change**: the listeners hear of a send's end after `syncing` is `false` and the next timer is set (the timer
  was set after them before). One call per send's end, as before.
* Unchanged: one send at a time, one idempotency key per entry for every attempt, the delays (5, 15, 30, 60 s, back to the
  first at `online`), a 401 pausing until `flush()`, a send that rejects (the store fails) rejecting `submit` and `flush`.
* The answers of entries nobody waits for (loaded from the store, sent by a later attempt) are no longer kept in memory.

**Several tabs**: the outbox has no lock across tabs and this step adds none. Each tab sends the entries it loaded or stored
itself, and `load()` reads the store again. Two tabs that loaded the same entry both send it with the same idempotency key,
and the server applies it once. **[verified by reading]** (`outbox.ts`, `idb.ts`)

An app with Workbook's stopgap (a `flush()` after a `queued` without a result) keeps working: the `flush()` starts an attempt
at once where the outbox would have waited for its delay, as it did before this step. **[verified by reading]**

## 3. Tests and proof that each check fails when broken

`packages/tarol-client/test/outbox.test.ts`, `a change stored while a send runs (Workbook WS-32)`. Broken on purpose: the
tests ran against `main`'s `outbox.ts` before the change. **[verified]**

| Check | Result without the change |
|---|---|
| a `submit` during a send is sent by it, with no other call; both submits answer `sent` with their own value | failed (`queued`, `undefined`) |
| three submits and a `flush()` during one send: four requests in capture order, each key once, the store empty | failed (one request) |
| the first `submit` resolves while the second is on its way; the second answers `failed` with its refusal | failed |
| a failed entry retried while a later one is on its way is sent by that send, with its key | failed (not sent) |
| a change whose store write ends as the send ends is sent | failed (`queued`, one request) |
| no timer after `dispose()` during a send that then fails | failed (one timer) |
| a send that fails with 503, then with the network gone: one request per delay, the later entry never before the older one, then both in order, two keys in all, no timer left | passed (kept behaviour) |
| a 401 during a send: nothing more is sent until `flush()`, then both in order | passed (kept behaviour) |
| an entry discarded while it waits behind the one on its way is not sent | passed (kept behaviour) |

## 4. Measurements **[verified]**

`pnpm size`, `import { createOutbox }` from `dist/outbox.js`:

| Bundle | Before (gzip / brotli) | After (gzip / brotli) | Budget |
|---|---|---|---|
| outbox | 1.45 kB / 1.32 kB | 1.47 kB / 1.35 kB | 1.5 kB |

No budget raised, no dependency, no suppression.

## 5. Skill evaluation checklist (`tarol-client`)

| Task | Expected | Mistake to avoid |
|---|---|---|
| Capture several changes in a row on a phone (one per tap) | `await outbox.submit(request, { label })` per change, nothing else | a `flush()` after each `submit`; an own queue in front of the outbox |
| Tell the person what became of a change | `state` of its own `submit`: `sent`, `queued`, `failed` | waiting for `outbox.syncing` to end |
