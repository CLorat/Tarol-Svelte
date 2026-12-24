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

* **Behaviour change**: when `token()` throws or rejects for a **GET** (`read`, a GET operation), the request is sent
  **without** `Authorization`. Offline, `fetch` fails: the attempt is a network failure as before (repeated, then `Network`),
  and `offlineReads` answers a kept path from the store. A **401** to such a request is answered as
  `{ ok: false, status: 0, violation: { kind: 'error', code: 'Network' } }`, not `Auth.Required`, and `refresh()` is not
  asked: the session is not over, the token could only not be fetched. Any other answer is the result. So an endpoint that
  answers a GET without a token (a public list) answers this one as it answers a signed-out caller.
* **Behaviour change**: when `token()` throws or rejects for anything else (a change, a POST operation), the request is
  **not sent**: a command an endpoint also accepts anonymously must not run as nobody. The attempt counts as a network
  failure: `token()` is asked again after the usual wait (`retries`; a POST operation is not repeated), then `Network`.
* **Behaviour change**: when `refresh()` throws or rejects after a 401, the call answers `Network` (it threw before). The
  401 is not the answer, because the outbox and apps read a 401 as "sign in again". `refresh()` answering `false` still
  gives the 401.
* The exception itself is dropped; it is the provider's to report. A provider with a bug that throws is `Network` too.
* An aborted call still throws, and so does a body that fails for another reason than the timeout (unchanged).

The outbox (`createOutbox`) has no code change: `client.change` now answers `Network`, which it already counts as transient
(the entry stays pending with one more attempt, `needsSignIn` stays false, the next attempt is scheduled).
`@clorat/tarol-oidc` has no code change; its README names the outcome. The push client already asked for the token inside its
restart loop's `try`. **[verified by reading]** (`push.ts`)

## 2. Tests and proof that each check fails when broken

`packages/tarol-client/test/client.test.ts` and `outbox.test.ts` (`a token provider that throws (SVC-1)`). Broken on purpose:
the tests ran against `main`'s `client.ts` before the change. **[verified]**

| Check | Result without the change |
|---|---|
| a read is sent without a token; a failed `fetch` is `Network` | failed (rejected with the provider's error) |
| a 401 to that read is `Network`, `refresh()` is not called | failed |
| a change and a POST operation are not sent; `token()` is asked `retries + 1` times (once for the operation), then `Network` | failed |
| a change is sent with the token and its idempotency key once the provider answers again | failed |
| `refresh()` throwing after a 401 is `Network` | failed |
| `refresh()` answering `false` is still the 401; a rejected async `token()` is `Network` | failed (the second half) |
| outbox: `submit` resolves `queued` with `Network`, the entry stays pending, `needsSignIn` false, the scheduled attempt sends it | failed (`submit` rejected) |
| a kept read is answered from the store with `savedAt` | failed |

The provider is a double that throws a `TypeError`; no identity provider was taken offline, and `@clorat/tarol-oidc`'s own
`token()` was not run in these tests. **[unverified]** against a browser with an expired session.

`pnpm test`: 43 files, 570 tests passed, 23 skipped (the Docker ones) **[verified]**. The component tests ran with Chromium at
`/opt/pw-browsers/chromium_headless_shell` through a local, uncommitted `launchOptions` (as in step 32). The other parts of
`pnpm verify` (format, build, lint, typecheck, size, package checks, API reports, eng tests) passed. **[verified]**

## 3. Bundle sizes

`pnpm size` in `packages/tarol-client`, gzip / brotli **[verified]**: core 2.91 / 2.66 kB → **2.97 / 2.70 kB** (limit 3 kB).
The other entries are unchanged. No budget changes; the core has 30 bytes left.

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
