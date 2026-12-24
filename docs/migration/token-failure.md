# Step 33: a token provider that throws

Review finding SVC-1: `send()` awaited `tokens.token()` and `tokens.refresh()` outside its `try`. `@clorat/tarol-oidc`'s
`token()` refreshes an expired access token itself, and its `refresh()` rethrows what is not the server's refusal, e.g. the
`TypeError` of a failed `fetch`. So in a tab that stayed open past the token's lifetime without a way to the identity provider,
`client.read`, `change` and `run` rejected instead of answering `Network`, against the rule in `result.ts` (only programming
errors and aborted requests throw). **[verified]** by the new tests on `main`'s source. What followed:

* a kept offline read never reached `offlineReads`' `fetch`, so the saved answer was not shown;
* with `navigator.onLine` true (captive Wi-Fi, the identity provider down), the outbox's run rejected: `submit` rejected
  although the entry was stored, no next attempt was scheduled, and the timer's `void flush()` was an unhandled rejection
  (with the browser reporting offline the outbox does not call the client at all);
* a query's `track.run` rethrew, so it showed neither a violation nor data. **[verified by reading]** (`track` in `query.svelte.ts`)

A reloaded page has no tokens in memory: `token()` answers `null` there and nothing threw.

## 1. Changes (every public API and behaviour change)

### `@clorat/tarol-client`

No new API. `TokenProvider.token` and `refresh` may throw or reject, and that is now a defined outcome (their doc comments
say so; the API reports are unchanged, `pnpm api:check` passes).

* **Behaviour change**: when `token()` throws or rejects, the request is **not sent**: neither a command an endpoint also
  accepts anonymously nor a read an endpoint also answers a signed-out caller may go out as nobody. The attempt counts as a
  network failure: `token()` is asked again after the usual wait (`retries`; a POST operation is not repeated), then
  `{ ok: false, status: 0, violation: { kind: 'error', code: 'Network' } }`. `refresh()` is not asked.
* For a **GET** (`read`, a GET operation), `ClientOptions.fetch` is still called, with a `signal` that is already aborted
  (its `reason` is the string `Tarol.NoToken`) and without `Authorization`. `fetch` rejects such a request without sending
  it, so the outcome is the one above; a wrapper can answer instead. `offlineReads` does (below). A custom `fetch` that
  ignores its `signal` would send the read without a token; it would also ignore the timeout of step 32.
* For anything else (a change, a POST operation), `fetch` is not called at all.
* **Behaviour change**: when `refresh()` throws or rejects after a 401, the call answers `Network` (it threw before). The
  401 is not the answer, because the outbox and apps read a 401 as "sign in again". `refresh()` answering `false` still
  gives the 401.
* The exception itself is dropped; it is the provider's to report. A provider with a bug that throws is `Network` too.
* An aborted call still throws, also while the provider throws, and so does a body that fails for another reason than the
  timeout (unchanged).

### `@clorat/tarol-client/outbox`

* **Behaviour change** (`offlineReads`): a kept path whose request the client could not get a token for is answered from
  the store, like when the network fails, and the store keeps its answer. A request aborted by the caller or by the timeout
  still throws (unchanged).

The first version of this step sent a GET without a token. The review of the PR replaced that: with only the identity
provider down, an endpoint that answers a signed-out caller with 200 (a public list) would have had its answer cached under
the signed-in tenant and written over the kept read. **[verified]** by `answers a kept read from the store while the backend
can be reached, and does not replace it`, which failed on that version.

The outbox (`createOutbox`) has no code change: `client.change` now answers `Network`, which it already counts as transient
(the entry stays pending with one more attempt, `needsSignIn` stays false, the next attempt is scheduled).
`@clorat/tarol-oidc` has no code change; its README names the outcome. The push client already asked for the token inside its
restart loop's `try`. **[verified by reading]** (`push.ts`)

## 2. Tests and proof that each check fails when broken

`packages/tarol-client/test/client.test.ts` and `outbox.test.ts` (`a token provider that throws (SVC-1)`). Broken on purpose:
the tests ran against `main`'s `client.ts` before the change. **[verified]**

| Check | Result without the change |
|---|---|
| a read is not sent (also to an endpoint that would answer 200 without a token); `token()` is asked `retries + 1` times, `refresh()` is not, then `Network` | failed (rejected with the provider's error) |
| `fetch` gets the read with an aborted signal (`Tarol.NoToken`) and no `Authorization`; a wrapper's answer is the result | failed |
| an aborted read or change still throws `AbortError` while the provider throws; nothing is sent | failed (threw the provider's error) |
| a change and a POST operation are not sent; `token()` is asked `retries + 1` times (once for the operation), then `Network` | failed |
| a change is sent with the token and its idempotency key once the provider answers again | failed |
| `refresh()` throwing after a 401 is `Network` | failed |
| `refresh()` answering `false` is still the 401; a rejected async `token()` is `Network` | failed (the second half) |
| outbox: `submit` resolves `queued` with `Network`, the entry stays pending, `needsSignIn` false, the scheduled attempt sends it | failed (`submit` rejected) |
| a kept read is answered from the store with `savedAt`; a path that is not kept is `Network` | failed |
| with the backend reachable, the kept read is answered from the store, not sent and not replaced | failed |
| an aborted kept read still throws (the store does not answer it) | passed: it guards `offlineReads`' changed condition; with the condition removed it fails |

The provider is a double that throws a `TypeError`; no identity provider was taken offline, and `@clorat/tarol-oidc`'s own
`token()` was not run in these tests. **[unverified]** against a browser with an expired session.

`pnpm test` of the first version: 43 files, 570 tests passed, 23 skipped (the Docker ones) **[verified]**; the component tests
ran with Chromium at `/opt/pw-browsers/chromium_headless_shell` through a local, uncommitted `launchOptions` (as in step 32).
After the review's change the `tarol-client` project ran: 94 passed, 8 skipped (the Docker ones) **[verified]**; the whole
suite is CI's. The other parts of `pnpm verify` (format, build, lint, typecheck, size, package checks, API reports, eng
tests) passed. **[verified]**

## 3. Bundle sizes

`pnpm size` in `packages/tarol-client`, gzip / brotli **[verified]**: core 2.91 / 2.66 kB → **2.98 / 2.71 kB** (limit 3 kB);
offline reads **666 / 592 B** (limit 1 kB). No budget changes; the core has about 20 bytes left.

## 4. Skill evaluation checklist (`tarol-client`)

The skill's text is unchanged: its rule "only an aborted request throws" is now true for this case too, and the file is at
its size limit. The README's table has the row.

* Task: "after an hour offline the emergency card shows an error instead of the saved one" → the agent relies on the client
  (kept reads are answered when the token can't be fetched); it does not wrap `tokens.token` in its own `try`/`catch` that
  returns `null` (that reports signed out) and does not catch around `client.read`.
* Mistake to avoid: treating `Network` as "sign in again". Only a 401 (`Auth.Required`) is.

## 5. Not in this step

* A way for a provider to say why it has no token (a typed reason instead of throwing).
* `@clorat/tarol-oidc`: an expired access token offline still ends in `Network` for everything that is not a kept read; that
  is what offline means for the rest.
