---
name: tarol-oidc-entra-id
description: >-
  Use when a browser app on a Tarol backend secured with Tarol.Security.EntraId signs users in with Microsoft Entra ID
  (Azure AD), one company directory or several (organizations). Covers entraId, organizations, entraIdScopes,
  entraIdTenant, entraIdRoles, entraIdClaims and entraIdIssuers from @clorat/tarol-oidc/entra-id, used with createOidc.
  Do not install MSAL (@azure/msal-browser), use tenantId common or consumers, or read the tenant from a tenant claim.
---

# Entra ID login (`@clorat/tarol-oidc/entra-id`)

The preset turns Entra ID settings into the `OidcOptions` of `createOidc`; everything else (handleRedirect, restore,
refresh, logout, `oidc.provider` for `createClient`) is the `tarol-oidc` skill.

## Rules

1. Always use the preset: `createOidc(entraId({ tenantId, clientId, apiScope, redirectUri }))`. `clientId` is the SPA's
   app registration (platform *Single-page application*, the redirect URI registered there).
2. `apiScope` is the API's scope, `<App ID URI>/<scope>`, e.g. `` `api://${apiClientId}/access_as_user` ``. Without it the
   access token is for Microsoft Graph and **every backend call is 401**. A scope without `/` (`User.Read`) throws
   `RangeError`. Entra issues an access token for one resource: extra `scopes` must belong to the same API.
3. One directory: `tenantId` is its tenant id (a Guid); the issuer is `https://login.microsoftonline.com/<tid>/v2.0`.
4. Several directories: `tenantId: organizations` and `allowedTenants: [tid, …]`, the same list as the backend's
   `AllowedTenants`. An ID token is accepted only if its `iss` is the v2.0 issuer of its own `tid` and that `tid` is
   allowed; anything else is `{ kind: 'signed-out', error: 'invalid_response' }`.
5. `common` and `consumers` are refused (`RangeError`): personal Microsoft accounts have no directory, so no Tarol tenant.
   The backend refuses them too, and v1.0 tokens (`https://sts.windows.net/…`).
6. The tenant is the ID token's `tid`, lowercase: exactly the backend's `EntraIdTenants.Of(tid)`. Read it from
   `oidc.provider.tenant()` or `oidc.session().tenant`; Entra issues no `tenant` claim, so the default mapping would give `null`.
7. Roles come from the ID token's `roles` (app roles) plus `groupRoles`, the same group-to-role map as the backend's
   `GroupRoles`. The ID token carries `roles` only when the app roles are assigned on the SPA's registration too (or SPA and
   API share one registration); otherwise `roles` is empty and the UI must ask the API. The backend checks roles again.
8. `session.subject` is the ID token's `oid`, the backend's actor (`Actor.User(oid)`, `SubjectClaim = "oid"`). Never use
   `session.claims.sub`: Entra's `sub` is pairwise per app registration, so the SPA's `sub` is not the API's. The preset
   asks for `profile` because Entra puts `oid` into the ID token only with it. UI push: the backend app sets
   `UiPushOptions.SubjectClaim = "oid"`.
9. `instance` changes the login host: a national cloud (`https://login.microsoftonline.us/`) or a local test provider
   (with `allowHttp: true`). Tokens stay in memory; never put them in `localStorage`.

## Example

```ts
import { createClient } from '@clorat/tarol-client';
import { createOidc } from '@clorat/tarol-oidc';
import { entraId, organizations } from '@clorat/tarol-oidc/entra-id';

const oidc = createOidc(
  entraId({
    tenantId: organizations,
    allowedTenants: [import.meta.env.VITE_CONTOSO_TID, import.meta.env.VITE_FABRIKAM_TID],
    clientId: import.meta.env.VITE_SPA_CLIENT_ID,
    apiScope: `api://${import.meta.env.VITE_API_CLIENT_ID}/access_as_user`,
    redirectUri: `${location.origin}/callback`,
    postLogoutRedirectUri: `${location.origin}/`,
    onSignOut: () => tarol.invalidate(),
  }),
);
export const tarol = createClient({ baseUrl: '/api', tokens: oidc.provider });

export async function start(): Promise<void> {
  const result = await oidc.handleRedirect();
  if (result.kind === 'none' && !oidc.session()) await oidc.restore();
}
```

For one directory: `tenantId: '<tid>'` and no `allowedTenants`.

## Common mistakes

| Mistake | What happens |
|---|---|
| `apiScope` missing the resource (`'access_as_user'`, `'User.Read'`) | `RangeError: tarol-oidc: apiScope '…' is not '<App ID URI>/<scope>'` |
| The scope of another API, or the generic `createOidc` with only `openid` | the access token's audience is not the API: 401 on every call |
| `tenantId: 'common'`, `'consumers'` or a domain (`contoso.onmicrosoft.com`) | `RangeError: tarol-oidc: '…' is not a tenant id or 'organizations'` |
| `organizations` without `allowedTenants` | `RangeError: tarol-oidc: organizations needs allowedTenants` |
| A user of a directory not in `allowedTenants` | `signed-out` with `invalid_response`; the backend would answer 401 |
| `allowedTenants` differs from the backend's `AllowedTenants` | the UI signs someone in whose every call is 401, or refuses someone the backend accepts |
| Reading `claims.tenant` for the tenant | absent: `tenant` is `null`; use `oidc.provider.tenant()` |
| `record.seller === session.claims.sub` | never true with separate SPA and API registrations (pairwise `sub`); compare `session.subject` (`oid`) |
| Own `scopes` replacing the preset's (generic `createOidc`) without `profile` | no `oid` in the ID token: `session.subject` is `''` |
| Roles empty although assigned | the app roles are assigned on the API registration only; assign them on the SPA, or ask the API |
| `@azure/msal-browser` next to the preset | two token caches; the client's `TokenProvider` does not see MSAL's tokens |

## Notes

The `organizations` endpoint's discovery document names its issuer `…/{tenantid}/v2.0`; the preset sets
`OidcOptions.issuers` so that each ID token is checked against its own directory's issuer. Size: 8.98 KB gzip with
`createOidc` (budget 9 KB).
