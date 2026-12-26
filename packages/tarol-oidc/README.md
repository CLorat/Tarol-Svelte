# @clorat/tarol-oidc

Login for single-page apps on [Tarol](https://github.com/CLorat/Tarol-Net) backends: OpenID Connect authorization code
with PKCE on [`oauth4webapi`](https://github.com/panva/oauth4webapi), tokens **in memory only**, refresh ahead of expiry
and after a 401, logout through the end-session endpoint. It implements the `TokenProvider` port of
`@clorat/tarol-client`. The `/zitadel` preset matches `Tarol.Security.Zitadel`, the `/entra-id` preset
`Tarol.Security.EntraId`: scopes, roles and the tenant id.

```ts
import { createClient } from '@clorat/tarol-client';
import { createOidc } from '@clorat/tarol-oidc';
import { zitadel } from '@clorat/tarol-oidc/zitadel';

const oidc = createOidc(
  zitadel({
    issuer: 'https://auth.example.com',
    clientId: '…', // a Zitadel user-agent app (PKCE, no secret)
    projectId: '…', // the backend's audience
    redirectUri: `${location.origin}/callback`,
    postLogoutRedirectUri: `${location.origin}/`,
    onSignOut: () => tarol.invalidate(),
  }),
);
const tarol = createClient({ baseUrl: '/api', tokens: oidc.provider });

// at start-up, once
const result = await oidc.handleRedirect();
if (result.kind === 'none' && !oidc.session()) await oidc.restore(); // after a reload: prompt=none
// result.kind === 'signed-out' → show the login button: oidc.login()
```

| What | Behaviour |
|---|---|
| Login | `login(returnTo?)`: a top-level redirect with `code_challenge` (S256), `state` and `nonce`. They wait in `sessionStorage` until the callback, which removes them before anything else (single use). |
| Sign in again | `provider.signInAgain(challenge)`: what `client.signInAgain` calls for a change with Tarol-Net's `FreshSignIn`. It redirects with `prompt=login` (and the challenge's `acr_values`) and comes back to the same page; the person sends the change again. |
| Callback | `handleRedirect()` → `{ kind: 'none' }` (not a callback), `'signed-in'` or `'signed-out'` with the OAuth error (`login_required`, `access_denied`, `invalid_grant`, `state_mismatch`, `invalid_response`). It replaces the URL with `returnTo`. |
| Tokens | in memory; a reload forgets them. `restore()` asks the server with `prompt=none`; its session cookie answers without user interaction, or the result is `login_required`, never a loop. |
| Refresh | with `offline_access`: at 80 % of the access token's lifetime, on a 401 (`provider.refresh()`, used by the client) and when an expired token is asked for. Concurrent refreshes share one request; a refused refresh ends the session. A refresh that fails for the network does not: `provider.token()` and `provider.refresh()` reject, and the client answers `Network` for that call. |
| Logout | `logout()`: the memory is cleared, `onSignOut` runs, then the end-session endpoint with `id_token_hint` and `post_logout_redirect_uri`. |
| `onSignOut(ended)` | runs after `logout()`, `revoke()` and a refused refresh, with the session that ended, or `null` when nobody was signed in. Remove offline data by that person, never by `lastSession()`, which can be who signed in in another tab: `if (ended) void reads.clear(scopeOf(ended))` (the README of `@clorat/tarol-client`). |
| Session | `session()` and `subscribe(listener)`: `subject`, `tenant`, `roles`, `claims`, `expiresAt`. |

## Zitadel

`zitadel({ issuer, clientId, projectId, redirectUri })` asks for `openid`, `offline_access`,
`urn:zitadel:iam:org:projects:roles`, `urn:zitadel:iam:user:resourceowner` and
`urn:zitadel:iam:org:project:id:<projectId>:aud` (without the last one every backend call is 401). From the ID token it
reads the roles of `urn:zitadel:iam:org:project:<projectId>:roles` granted in the user's organisation, and derives the
tenant exactly as the backend does (`ZitadelTenants.Of`: SHA-256 of `"zitadel-organisation:" + org`, a version 8 Guid),
so `provider.tenant()` equals the backend's tenant. Enable *User roles inside ID Token* and *User Info inside ID Token* on
the Zitadel app for roles and organisation to be in the ID token; the backend reads the access token itself.

## Entra ID

```ts
import { entraId, organizations } from '@clorat/tarol-oidc/entra-id';

const oidc = createOidc(
  entraId({
    tenantId: '<directory id>', // or organizations, with allowedTenants: ['<directory id>', …]
    clientId: '…', // the SPA's app registration (platform "Single-page application")
    apiScope: 'api://<the API's client id>/access_as_user',
    redirectUri: `${location.origin}/callback`,
  }),
);
```

`entraId(…)` signs in at the v2.0 endpoint `https://login.microsoftonline.com/<tenant>/v2.0` (`instance` changes the host:
a national cloud, a test provider) and asks for `openid`, `profile`, `offline_access` and the API's scope (without it the access
token is for Microsoft Graph and every backend call is 401). The tenant is the ID token's `tid` in lowercase, which is
the backend's `EntraIdTenants.Of(tid)`: Entra issues no `tenant` claim. `session.subject` is the ID token's `oid`, the backend's actor
(`Actor.User(oid)`); Entra's `sub` is pairwise per app registration, and `profile` is what puts `oid` into the ID token. The roles are the ID token's `roles` (app roles,
present when they are assigned on the SPA's registration too) plus the roles of the groups in `groupRoles`, the same map
as the backend's `GroupRoles`.

With `tenantId: organizations` the discovery document names its issuer as a template (`…/{tenantid}/v2.0`), and each
ID token names its own directory's issuer. The preset sets `OidcOptions.issuers`: an ID token is accepted only when its
`iss` is the v2.0 issuer of its own `tid`, and that directory is in `allowedTenants` (the backend's `AllowedTenants`); else
the callback is `signed-out` with `invalid_response`. `common` and `consumers` throw: personal accounts have no directory.

## Security notes

* Tokens never reach `localStorage`, `sessionStorage` or cookies; only the single-use PKCE verifier, state and nonce do,
  for the length of a redirect.
* `http:` issuers are refused unless `allowHttp: true` (a local authorization server only).
* RFC 9207: when the server announces `authorization_response_iss_parameter_supported`, a callback without the right
  `iss` is refused (mix-up defence).

Runs in browsers with WebCrypto. ESM only, no side effects. Licence: AGPL-3.0-only, or the owner's commercial licence.
