import type { OidcClaimsMapping, OidcIssuers, OidcOptions } from './oidc.js';

export type { OidcClaimsMapping, OidcIssuers, OidcOptions, OidcSession, OidcStorage } from './oidc.js';

/**
 * The `tenantId` of an app registration that signs in work and school accounts of any directory; the accepted directories
 * are then listed in {@link EntraIdOptions.allowedTenants} (`EntraIdOptions.Organizations` in Tarol-Net).
 */
export const organizations = 'organizations';

/** Settings of {@link entraId}: the {@link OidcOptions} without the parts the preset fills in. */
export interface EntraIdOptions extends Omit<OidcOptions, 'issuer' | 'scopes' | 'claims' | 'issuers'> {
  /**
   * The directory (tenant) id, a Guid, for a single-tenant app registration; or {@link organizations} with
   * {@link EntraIdOptions.allowedTenants}. `common` and `consumers` are refused, as by the backend: personal Microsoft
   * accounts have no directory to map to a Tarol tenant.
   */
  readonly tenantId: string;
  /**
   * The API's scope, `<App ID URI>/<scope>`, e.g. `api://<the API's client id>/access_as_user`. Without it the access token
   * is for Microsoft Graph and every backend call is answered with 401.
   */
  readonly apiScope: string;
  /** With {@link organizations}: the directories (tenant ids) whose users may sign in (`AllowedTenants` in Tarol-Net). */
  readonly allowedTenants?: readonly string[] | undefined;
  /** Security groups (object ids) that grant a role, the same map as the backend's `GroupRoles`; app roles are better. */
  readonly groupRoles?: Readonly<Record<string, string>> | undefined;
  /** The login host, default `https://login.microsoftonline.com/`; a national cloud's, or a test provider's. */
  readonly instance?: string | undefined;
  /** Extra scopes beyond the preset's (of the same resource: Entra issues an access token for one resource). */
  readonly scopes?: readonly string[] | undefined;
}

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `instance` with one trailing slash (a loop, not a regular expression: linear for any input). */
const hostOf = (instance = 'https://login.microsoftonline.com/'): string => {
  let end = instance.length;
  while (instance[end - 1] === '/') end--; // instance[-1] is undefined: stops at 0
  return instance.slice(0, end) + '/';
};

/**
 * The scopes Tarol's Entra ID backend needs: the API's scope (its access token, not Microsoft Graph's), `profile` (Entra puts
 * `oid` into the ID token only with it) and a refresh token.
 */
export function entraIdScopes(apiScope: string): readonly string[] {
  if (!apiScope.includes('/')) throw new RangeError(`tarol-oidc: apiScope '${apiScope}' is not '<App ID URI>/<scope>'`);
  return ['openid', 'profile', 'offline_access', apiScope];
}

/**
 * The tenant of a directory exactly as the backend derives it (`EntraIdTenants.Of` in `Tarol.Security.EntraId`): the
 * directory (tenant) id itself, a Guid in the lowercase `8-4-4-4-12` form; `null` when `tid` is not one.
 */
export function entraIdTenant(tid: unknown): string | null {
  return typeof tid === 'string' && guid.test(tid) ? tid.toLowerCase() : null;
}

/**
 * The roles as the backend reads them (`EntraIdClaimsTransformation`): the app roles (`roles`), then the roles of the
 * security groups (`groups`) listed in `groupRoles`, each role once.
 */
export function entraIdRoles(
  claims: Readonly<Record<string, unknown>>,
  groupRoles: Readonly<Record<string, string>> = {},
): readonly string[] {
  const strings = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s !== '') : [];
  const groups = new Map(Object.entries(groupRoles).map(([group, role]) => [group.toLowerCase(), role]));
  const fromGroups = strings(claims['groups']).flatMap((g) => {
    const role = groups.get(g.toLowerCase());
    return role ? [role] : [];
  });
  return [...new Set([...strings(claims['roles']), ...fromGroups])];
}

/**
 * Maps the claims of an Entra ID token as the backend reads them: the subject is `oid` (the backend's actor is
 * `Actor.User(oid)`; `sub` is pairwise per app registration), the tenant comes from `tid`, plus the roles.
 */
export function entraIdClaims(
  claims: Readonly<Record<string, unknown>>,
  groupRoles?: Readonly<Record<string, string>>,
): OidcClaimsMapping {
  const oid = claims['oid'];
  return {
    subject: typeof oid === 'string' ? oid : '',
    tenant: entraIdTenant(claims['tid']),
    roles: entraIdRoles(claims, groupRoles),
  };
}

/**
 * The issuers of the {@link organizations} endpoint: its discovery document names `<instance>{tenantid}/v2.0`, and an ID
 * token must name the v2.0 issuer of its own directory (`tid`), one of `allowedTenants`; the backend checks the same
 * (`EntraIdTenants.Issuers`).
 */
export function entraIdIssuers(allowedTenants: readonly string[], instance?: string): OidcIssuers {
  const host = hostOf(instance);
  if (allowedTenants.length === 0) throw new RangeError('tarol-oidc: organizations needs allowedTenants');
  for (const t of allowedTenants) if (!guid.test(t)) throw new RangeError(`tarol-oidc: '${t}' is not a tenant id`);
  const allowed = new Set(allowedTenants.map((t) => t.toLowerCase()));
  return {
    metadata: `${host}{tenantid}/v2.0`,
    token: (claims) => {
      const tid = claims['tid'];
      return typeof tid === 'string' && guid.test(tid) && allowed.has(tid.toLowerCase()) ? `${host}${tid}/v2.0` : null;
    },
  };
}

/**
 * The settings of `createOidc` for a Tarol backend secured by `Tarol.Security.EntraId` (Microsoft Entra ID, v2.0 endpoint).
 *
 * @example
 * ```ts
 * const oidc = createOidc(entraId({ tenantId, clientId, apiScope: `api://${apiClientId}/access_as_user`, redirectUri }));
 * ```
 */
export function entraId(options: EntraIdOptions): OidcOptions {
  const { tenantId, apiScope, allowedTenants, groupRoles, instance, scopes, ...rest } = options;
  const host = hostOf(instance);
  const multi = tenantId.toLowerCase() === organizations;
  if (!multi && !guid.test(tenantId))
    throw new RangeError(`tarol-oidc: '${tenantId}' is not a tenant id or 'organizations'`);
  return {
    ...rest,
    issuer: `${host}${multi ? organizations : tenantId.toLowerCase()}/v2.0`,
    scopes: [...entraIdScopes(apiScope), ...(scopes ?? [])],
    claims: (claims) => entraIdClaims(claims, groupRoles),
    ...(multi ? { issuers: entraIdIssuers(allowedTenants ?? [], instance) } : {}),
  };
}
