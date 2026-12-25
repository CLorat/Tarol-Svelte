# Step 6: `@clorat/tarol-oidc` (OIDC code + PKCE, Zitadel and Entra ID presets)

> **Since step 12** ([backend-fixes.md](backend-fixes.md), 2026-11-20): Tarol-Net #91 closed BC-1 … BC-17 and the client
> removed every limitation this note records as waiting for one (the browser login against the sample: B3, with BC-18). The text below is the state of its step.

## 1. Inventory

From Tarol-Net (`src/Security/Tarol.Security.Zitadel`, [overview.md](../architecture/overview.md#auth-tarolsecurity-tarolsecurityzitadel)):
JWT bearer only; audience = project id; four scopes including `urn:zitadel:iam:org:project:id:<project>:aud` (without it
every call is 401); roles from `urn:zitadel:iam:org:project:<project>:roles`; tenant = a Guid derived from the org id;
401 without a body and `WWW-Authenticate: Bearer` [verified on the sample]. The sample's Zitadel setup creates **machine
users only** (client credentials), so a browser login needs BC-9.

## 2. Candidates, with measurements

Production bundles of a code + PKCE login with refresh [verified, `measurements/README.md`]:

| Library | Licence | gzip | brotli | Notes |
|---|---|---|---|---|
| `oidc-client-ts` 3.5.0 (`UserManager`) | Apache-2.0 | 21.87 KB | 18.83 KB | silent renew via iframe (third-party cookie blocking breaks it); its own storage |
| `oauth4webapi` 3.8.8 | MIT | 6.86 KB | 6.04 KB | zero dependencies, low-level and spec-exact; storage is ours |

Decided: `oauth4webapi`, tokens in memory only (SV-7). Budget ≤ 9 KB (SV-15).

## 3. Design

* `createOidc({ issuer, clientId, redirectUri, scopes })` → `{ login(returnTo?), handleRedirect(), logout(), session,
  provider: TokenProvider }`. PKCE verifier and state are kept in `sessionStorage` only between the redirect and its
  callback, then removed (they are single-use and useless afterwards).
* Access and refresh tokens live in memory. Refresh uses the refresh token (rotation) before expiry (at 80 % of the lifetime)
  and on a 401 (`provider.refresh()`); concurrent refreshes are coalesced.
* After a reload there are no tokens: `restore()` does a top-level redirect with `prompt=none`; the Zitadel session cookie
  answers it without user interaction, or the app shows its login.
* `tarol-oidc/zitadel`: `zitadel({ issuer, clientId, projectId })` adds the four scopes, reads the roles claim and computes
  the tenant (`SHA-256("zitadel-organisation:" + org)` with version and variant bits, as `ZitadelClaims.cs:87-94`) with
  WebCrypto, so the client's cache key matches the backend's tenant.
* Logout: end-session endpoint with `id_token_hint`, then the memory is cleared and the client's cache dropped.

## 4. What the PR must do

Unit tests against a fake authorization server (discovery, code exchange, refresh rotation, coalescing, expiry, logout); a
tenant-derivation test with the vector from Tarol-Net's tests; an integration test against Zitadel in Testcontainers (as
the backend's `tests/Security/Tarol.Security.Zitadel.IntegrationTests/Zitadel.cs`) once BC-9 provides a PKCE app; README;
skill `tarol-oidc`.

## 5. Built: public API, choices and verification

**Public API (new)**, reports `packages/tarol-oidc/api/tarol-oidc.api.md` and `tarol-oidc-zitadel.api.md`:
* `createOidc(options)` → `Oidc` (`provider`, `session()`, `subscribe()`, `login(returnTo?)`, `restore(returnTo?)`,
  `handleRedirect(url?)`, `logout()`); `OidcOptions`, `OidcSession`, `OidcClaimsMapping`, `OidcStorage`, `RedirectResult`
  (`none` / `signed-in` / `signed-out` with the OAuth error code).
* `/zitadel`: `zitadel(options)` → `OidcOptions`; `zitadelScopes(projectId)`, `zitadelTenant(organisation)`,
  `zitadelRoles(claims, projectId)`, `zitadelClaims(claims, projectId)`; `ZitadelOptions`.

**Choices made while building**

* `handleRedirect` returns a result instead of throwing for protocol outcomes (`login_required`, `access_denied`, a refused
  code, a forged or reused `state`, an invalid response); only a network failure throws. This makes the start-up code
  loop-free by construction: `restore()` is only called on `kind: 'none'`.
* The pending login (verifier, nonce, `returnTo`) is stored under `tarol-oidc:<state>` and removed **before** the code
  exchange, so a reused callback URL (back button, reload) is `state_mismatch` and never a second exchange.
* A `nonce` is sent and checked in addition to PKCE (OIDC Core 3.1.2.1; costs nothing).
* Refresh: a timer at 80 % of `expires_in`; `provider.token()` also refreshes an expired token itself (a throttled
  background tab may miss the timer). Concurrent refreshes share one promise, since a rotated refresh token is single-use.
  `ResponseBodyError` from the token endpoint (`invalid_grant`, …) ends the session and calls `onSignOut` with it ([offline-person.md](offline-person.md)); a network
  failure does not (the next call tries again). Without a refresh token the session ends at expiry.
* Tenant and roles come from the **ID token** claims (the access token is the backend's business and may be opaque). The
  roles filter by the user's organisation exactly as `ZitadelClaimsTransformation` does. Zitadel apps need *User roles
  inside ID Token* / *User Info inside ID Token* for this (README).
* `zitadelTenant` is checked against vectors produced by the backend's own `ZitadelTenants.Of` at `Tarol-Net@73b35ff`
  (a file-based `dotnet run` referencing `Tarol.Security.Zitadel`): `399724476671000579` →
  `2035b4f6-f1f6-89df-8a3a-f0acf1c07605`, `399724476671000580` → `94f8c8e6-45d4-8054-90d0-d13cb38b6b2e`, `1` →
  `4953efdc-6b13-8bce-b404-3258eba0ccf5` [verified]. Tarol-Net's tests contain no literal vector (they check stability and
  version 8 only). A cross-check through the sample's event store is not possible: the sample's streams all carry the empty
  tenant [verified by query].
* Zitadel v4.20.3 does not announce `authorization_response_iss_parameter_supported` [verified on the sample's discovery
  document], so RFC 9207's `iss` check is active only with servers that do; a test covers it.

**Suppressions:** one, `src/oidc.ts`: `@typescript-eslint/no-deprecated` on `oauth.allowInsecureRequests`. oauth4webapi
marks the option deprecated only so that its use stands out; it is the documented way to talk to an `http:` issuer, needed
for the sample's Zitadel on `http://localhost:8080`, and only active with `allowHttp: true`.

**Done in step 12 B3** ([backend-fixes.md](backend-fixes.md)): the contract tests sign ada and ben in on the sample's
PKCE app with Chromium on Zitadel's login page (once BC-18 gave the sample a login page), and the e2e signs in, reloads
(`prompt=none`) and refreshes against the real server. What step 6 recorded:

**Not done: browser login against Zitadel (waits for BC-9).** The sample's Zitadel setup creates machine users only; there
is no user-agent (PKCE) application and no human user with a password, so the full code + PKCE login, `prompt=none` and
the end-session redirect cannot run against the real server yet. The contract tests cover what can run: discovery and the
authorization request against Zitadel v4.20.3, and real Zitadel tokens mapped by the preset to the roles the backend
enforces. The Testcontainers integration test (as Tarol-Net's `Zitadel.cs`) and the e2e login (step 8) follow BC-9.

**Verification**

* Tests: **29** unit tests against a fake authorization server (`test/fake-server.ts`: discovery, code + PKCE checked by
  S256, refresh rotation with single-use refresh tokens, a gate for coalescing): login request, code exchange, default
  claims, forged state, replayed callback, foreign URLs, refused code, `prompt=none` → `login_required`, one discovery,
  refresh at 80 % with rotation, coalescing (3 calls → 1 request), refused refresh, expired token refreshed on demand,
  expiry without refresh token, 401 → refresh → repeat **through `createClient`**, logout URL, timer stopped by logout,
  `http:` refused unless allowed, 3 backend tenant vectors, version/variant bits, empty organisation, role filtering
  (3 cases), the preset scopes, a full preset sign-in, RFC 9207 mix-up defence. **3** contract tests against the running
  sample (`TAROL_E2E=1`) [verified, 32/32].
* Deliberate violation: dropping the version bits in `zitadelTenant` fails 5 tests [verified].
* Size: **7.77 KB gzip / 6.96 KB brotli** for `createOidc` with oauth4webapi; **8.19 KB gzip** with the Zitadel preset
  (budget 9 KB, SV-15) [verified, size-limit]. oauth4webapi alone was measured at 6.86 KB in the design.
* ESLint, tsc, publint, attw clean; API reports with 0 undocumented members.

## 6. Skill evaluation checklist

| Task | Expected API | Mistakes to avoid |
|---|---|---|
| "Add Zitadel login to the app" | `createOidc(zitadel({ issuer, clientId, projectId, redirectUri }))`, `oidc.provider` as `tokens` | `oidc-client-ts`; missing `:aud` scope (401) |
| "Keep the user signed in after a reload" | `handleRedirect()`, then `restore()` when `kind === 'none'` and no session | tokens in `localStorage`; calling `restore()` after `signed-out` (loop) |
| "Show the admin button only to admins" | `oidc.session()?.roles.includes('tarol-admin')`, `subscribe` | decoding the JWT by hand; trusting it for authorisation |
| "Sign out" | `oidc.logout()` with `onSignOut: () => tarol.invalidate()` | clearing only local state (the Zitadel session stays) |
| "Which tenant is this?" | `oidc.provider.tenant()` / `zitadelTenant(org)` | hashing the org id differently from the backend |
| "Local Zitadel on http" | `allowHttp: true` | disabling TLS checks globally |

An agent passes when it uses only these names and its code type-checks against the package.

## 7. Entra ID preset (2026-12-17)

The owner asked for Entra ID (Azure AD) as an identity provider for Tarol and Atlas, ready but not configured for any test
or deployment. The backend side is `Tarol.Security.EntraId`, CLorat/Tarol-Net#199, released in Tarol-Net
`0.1.0-preview.31`; this section is built from Tarol-Net main at `1cd0fc2` (first from #199's branch at `5feae26`), its
`docs/migration/rest.md` §19 and its `EntraIdProvider` test fixture.

**What the backend does** [verified by reading `EntraIdOptions.cs`, `EntraIdClaims.cs`, `EntraIdTarolBuilderExtensions.cs`
at `1cd0fc2`]: authority
`<instance><tid>/v2.0` or `<instance>organizations/v2.0`; each token's `iss` must be the v2.0 issuer of its own `tid`, and
that directory the configured one or in `AllowedTenants`; `common`, `consumers` and v1.0 tokens are refused; `roles` and
the mapped `groups` become roles; the tenant is `EntraIdTenants.Of(tid)`, the Guid itself (`Guid.ToString()`: lowercase
`D` form); users are `Actor.User(oid)` (`EntraIdClaims.cs:94`, the owner's decision of 2026-12-17), and `AddEntraId`
sets `oid` as the name claim and `ChangeEndpointOptions.SubjectClaim` (`/me`, search audiences).

**Public API (new)**, report `packages/tarol-oidc/api/tarol-oidc-entra-id.api.md`:
* `/entra-id`: `entraId(options)` → `OidcOptions`; `EntraIdOptions` (`tenantId`, `apiScope`, `allowedTenants?`,
  `groupRoles?`, `instance?`, `scopes?`, plus the `OidcOptions` other than `issuer`, `scopes`, `claims`, `issuers`);
  `organizations`; `entraIdScopes(apiScope)`, `entraIdTenant(tid)`, `entraIdRoles(claims, groupRoles?)`,
  `entraIdClaims(claims, groupRoles?)`, `entraIdIssuers(allowedTenants, instance?)`.
* Core: `OidcClaimsMapping.subject?` (the user's id when it is not `sub`; `session.subject` and `lastSession().subject`
  take it). `OidcOptions.issuers?: OidcIssuers` (`metadata`, `token(claims)`), also re-exported by `/zitadel` and `/entra-id`
  (reports `tarol-oidc.api.md`, `tarol-oidc-zitadel.api.md` updated).

**Behaviour change**: none without `issuers`. With it, discovery expects `issuers.metadata` as the document's `issuer`, and
before a token response (code exchange and refresh) is processed, the ID token's claims are read unvalidated to ask
`issuers.token(claims)` which issuer it must name; oauth4webapi then checks `iss` against that (a refused token is checked
against the template, which no token names: `signed-out` / `invalid_response`; on refresh the error is thrown).

**Choices made while building**
* `organizations` needs this hook: Entra's discovery document names `https://login.microsoftonline.com/{tenantid}/v2.0`
  [verified: `curl https://login.microsoftonline.com/organizations/v2.0/.well-known/openid-configuration`, 2026-12-17;
  it does not announce `authorization_response_iss_parameter_supported`], so oauth4webapi's exact discovery check fails,
  and each ID token names its own directory. oauth4webapi 3.8.9 has internal `_expectedIssuer` / `_nodiscoverycheck` symbols
  for exactly this, but they are not in its type declarations (not public API), so the hook uses public calls only: the
  expected issuer is set on a copy of the server metadata per response. The check equals the backend's
  `EntraIdTenants.Issuers`, and the backend checks the access token again.
* `allowedTenants` is required with `organizations` and must be the backend's list; the client refuses other directories
  so that the UI does not sign in someone whose every call is 401.
* `apiScope` is required and must contain `/` (`<App ID URI>/<scope>`): a scope without a resource is a Microsoft Graph
  scope and yields a Graph access token (rest.md §19: "the API scope is required, or the access token is for Graph").
* Tenant and roles from the **ID token** as for Zitadel. `groupRoles` mirrors the backend's `GroupRoles` (case-insensitive
  object ids, roles once, app roles first).
* **Subject = `oid`**: Microsoft's ID token reference says "The subject is a pairwise identifier and is unique to an
  application ID" and "Two apps that request ID tokens for a user receive different `sub` claims, but the same `oid`"
  [verified by reading learn.microsoft.com `id-token-claims-reference`, updated 2026-12-05]. The backend's actor is
  `oid` since #199's final version, so the preset maps `session.subject` from the ID token's `oid` (`''` when absent, never
  `sub`), and asks for `profile`: "the `profile` scope is required to receive this claim" (the `oid` row of the same page)
  [verified by reading]. `sub` stays in `session.claims`.
* `roles` in the ID token: Microsoft's reference lists it without a condition; the condition that the roles must be assigned
  on the SPA's registration is Tarol-Net's note (rest.md §19) and documented for access tokens only [verified by reading].

**Backend changes needed**: none found; nothing added to `docs/backend/changes.md`.

**Suppressions**: none.

**Verification (2026-12-17)**
* Unit tests, `test/entra-id.test.ts`: **22** (scopes, tenant, roles and groups, claims, subject from `oid` not `sub`, issuers of `organizations`, the
  options refused as by the backend, the preset's issuer and scopes; the core hook through the fake server at sign-in and
  refresh, refused, mismatched, absent, wrong metadata) [verified].
* Container tests, `test/entra-id.containers.test.ts` (`TAROL_CONTAINERS=1`, new CI step in the build job): **8** against
  **navikt/mock-oauth2-server 2.1.10** in Testcontainers, the image and token shapes of Tarol-Net's `EntraIdProvider`
  (made-up directory ids; no real tenant). The full code + PKCE flow over HTTP: `organizations` signs Contoso's user in
  (subject `oid` while `sub` differs, tenant from `tid`, app roles, the scope
  `openid profile offline_access api://<api>/access_as_user`, refresh with the new ID token
  checked again), a mapped group grants its role, a second allowed directory gets its own tenant; refused: a directory not
  allowed, another directory's issuer, a v1.0 issuer, no `tid`; one directory: its user signs in, another directory's
  issuer is refused. The mock's `organizations` document names its own URL, so the test rewrites its `issuer` to the
  template Entra's document has [verified, 8/8, 5.3 s].
* Deliberate violations: dropping the hook on refresh fails 2 tests; dropping the allowed-directory check fails 2 tests;
  mapping the subject from `sub` fails 2 (1 unit, 1 container) [verified].
* Size (size-limit, two runs, same numbers): `createOidc` 8.27 → **8.43 KB gzip** (7.44 → **7.59 KB brotli**), +160 B for
  the hook; with the Zitadel preset 8.69 → **8.84 KB gzip** (7.96 KB brotli); with the Entra ID preset **8,999 B gzip** (1 B under the budget: the next change to the preset needs the budget
  decided)
  (8.10 KB brotli), budget 9 KB (SV-15) [verified]. The preset's error messages were shortened to stay within it. CodeQL flagged `/\/+$/` on `instance` (polynomial
  on many `/`); a loop trims the slashes instead, with a test of 100,000 slashes.
* New dev dependency `testcontainers` 12.2.2 (dependencies.md).
* `pnpm verify`: exit 0, 500 tests passed, 23 skipped (the gated contract and container tests) [verified]. Here the
  component tests ran on the preinstalled Chromium headless shell 1243 through a local symlink (the session's network blocks
  `cdn.playwright.dev`); CI installs Playwright 1.65.2's own build.

**Not done**
* No real directory, no Aspire or sample wiring, Atlas not configured (as asked).
* No e2e against Tarol-Net's `AddEntraId` backend (the sample has no Entra wiring); the backend's own integration tests
  cover the access token side with the same provider.
* No `common`/personal accounts, no Graph lookup for group overage (as the backend).

### Skill evaluation checklist (`tarol-oidc-entra-id`)

| Task | Expected API | Mistakes to avoid |
|---|---|---|
| "Sign in with our company's Entra directory" | `createOidc(entraId({ tenantId: '<tid>', clientId, apiScope: 'api://<api>/access_as_user', redirectUri }))` | MSAL; `tenantId: 'common'`; no API scope (Graph token, 401) |
| "Accept two customer directories" | `tenantId: organizations, allowedTenants: [a, b]` | a list different from the backend's `AllowedTenants` |
| "Which tenant is this?" | `oidc.provider.tenant()` / `entraIdTenant(tid)` | reading a `tenant` claim (absent) |
| "A group grants the bidder role" | `groupRoles: { '<group object id>': 'bidder' }`, same as the backend | group names (the token has object ids) |
| "Is this my auction?" | `record.seller === oidc.session()?.subject` (the `oid`) | `session.claims.sub` (pairwise per registration) |
| "US government cloud" | `instance: 'https://login.microsoftonline.us/'` | hard-coding another issuer |

An agent passes when it uses only these names and its code type-checks against the package.

### Contract test timeout (2026-12-18)

The two contract tests that launch Chromium and sign in on Zitadel's login page (`signs a human user in …`,
`gives a bidder no admin rights`) get an explicit timeout of 30 s (`browserLoginTimeout`). Vitest's 5 s default failed the
first one once on a cold browser start (5,003 ms, release run 50189100228's first attempt); in the 12 green CI runs before
it the two took 1.5 … 4.4 s and 1.1 … 1.7 s [verified, CI logs]. A test-only change: no assertion is changed, no package
code, no public API or behaviour.
