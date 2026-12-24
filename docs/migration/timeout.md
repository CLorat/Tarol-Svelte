# Step 32: a request timeout

Review finding SVC-14: `send()` gave `fetch` only the caller's signal. A request on a connection that accepts and then stalls
(a phone on weak Wi-Fi) stayed pending until the browser gave up; meanwhile `action.pending` and `form.pending` stayed true and
the outbox's `syncing` held its queue, because repeating starts only once `fetch` rejects. The push client's negotiate had the
same gap, and its 30 s idle timer started with the first frame only.

## 1. Changes (every public API and behaviour change)

### `@clorat/tarol-client`

* **`ClientOptions.timeout?: number`** (milliseconds, default **30000**): the longest one attempt of a request may take, from
  sending it to the end of its answer's body. After that the attempt is aborted and counts as a network failure: repeated like
  one (`retries`, a change with the same idempotency key and bytes; a POST operation is not repeated), then
  `{ ok: false, status: 0, violation: { kind: 'error', code: 'Network' } }`. `0` (and a value that is not a positive number
  below 2^31) means no timeout, the behaviour before.
* **`ClientOptions.fileTimeout?: number`** (default **300000**, 5 minutes): the timeout of a change with `files` and of an
  operation with `file: true`. The time is the whole attempt's, not an idle time (`fetch` can't tell how far an upload is), so
  30 s would end a photo's upload on a slow connection again and again.
* **`timeout?: number`** on `ChangeOptions`, `ReadOptions` and `OperationOptions`: this call's timeout; it wins over both
  client settings.
* **Behaviour change**: a request that took longer than 30 s (5 minutes with files) and then answered was a result before; now
  it is repeated or `Network`. Set `timeout: 0` to get the old behaviour. For a change the repeat is safe: the same idempotency
  key, so the backend answers a replay when the first attempt did commit.
* **Behaviour change**: `fetch` always gets a `signal` (the attempt's own, which follows the caller's signal with its reason); a
  `fetch` of your own that compared `init.signal` with the caller's sees another object. An aborted call still throws, with
  the caller's reason, and is never repeated.
* **Behaviour change**: the body of a 401 is read before `refresh()` is called (it was left unread when the refresh
  succeeded), so the timeout covers it.
* Push (`connectPush`): the negotiate request gets a signal and is given up after 30 s; a socket whose handshake is not
  answered within 30 s is dropped. Both schedule the next attempt like any other failure. No new option: 30 s is the idle time
  the connection already uses.

`@clorat/tarol-svelte` and the outbox need no change: they call `client.change` / `read`, so `pending` and `syncing` end with
the attempt. **[verified by reading]** (`action.svelte.ts`, `form.svelte.ts`, `outbox.ts`)

Not used: `AbortSignal.any` and `AbortSignal.timeout`. A controller and `setTimeout` do the same in every browser the packages
support, and fake timers can test them.

## 2. Tests and proof that each check fails when broken

`packages/tarol-client/test/client.test.ts` (`request timeout (SVC-14)`) and `push.test.ts`. Broken on purpose: the two source
files put back to `main` with the new tests in place. **[verified]**

| Check | Result without the change |
|---|---|
| a stalled read ends after 30 s, is repeated, then `Network` | failed |
| a change that timed out is repeated with the same idempotency key | failed |
| the call's timeout wins (`read`, `run`); `0` waits | failed |
| requests with files wait 5 minutes, `fileTimeout` changes it | failed |
| a body that stalls after the headers is a network failure | failed |
| the caller's abort still throws with its reason, is not repeated, no timer is left | passed (it guards what must not change) |
| a body that fails for another reason than the timeout still throws, not repeated | passed; fails with the `response && !limit.signal.aborted` clause removed |
| push: a stalled negotiate is given up after 30 s and tried again | failed |
| push: an unanswered handshake drops the socket after 30 s | failed |
| push: negotiate is called with a signal | failed |

The stall itself is simulated (a `fetch` that only ends through its signal); no real stalled connection was reproduced.
**[unverified]** against a browser on a weak network.

`pnpm test`: 43 files, 561 tests passed, 23 skipped (the Docker ones) **[verified]**. The component tests ran with Chromium at
`/opt/pw-browsers/chromium_headless_shell` through a local, uncommitted `launchOptions` (the cloud container has another
Playwright browser build than the lockfile's).

## 3. Bundle sizes

`pnpm size` in `packages/tarol-client`, gzip / brotli **[verified]**: core 2.74 / 2.52 kB → **2.91 / 2.66 kB** (limit 3 kB);
push 1.74 / 1.58 kB → **1.78 / 1.62 kB** (limit 2 kB). No budget changes.

## 4. Skill evaluation checklist (`tarol-client`)

* Task: "the save button spins forever on bad Wi-Fi" → the agent relies on the client's timeout (or sets `timeout` on
  `createClient`), and shows `Network`; it does not wrap calls in `Promise.race` or its own `AbortController` timer.
* Task: "this export takes two minutes" → `{ timeout: 180_000 }` on that call (or `0`), not a larger client default.
* Mistake to avoid: `signal: AbortSignal.timeout(ms)` to limit a call (it throws like an abort instead of answering `Network`).
  The skill names the options only (it is at its size limit); the README's table has the rule.

## 5. Not in this step

* A setting for the push connection's 30 s.
* An idle (no bytes) timeout for uploads; `fetch` gives no progress for a request body.
