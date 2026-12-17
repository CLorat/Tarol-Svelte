import { describe, expect, it } from 'vitest';
import { createOidc, type OidcOptions } from '../src/index.js';
import {
  entraId,
  entraIdClaims,
  entraIdIssuers,
  entraIdRoles,
  entraIdScopes,
  entraIdTenant,
  organizations,
} from '../src/entra-id.js';
import { fakeServer, memoryStorage } from './fake-server.js';

// the directories and the API of Tarol-Net's EntraIdProvider (tests/Security/Tarol.Security.EntraId.IntegrationTests)
const contoso = 'aaaaaaaa-0000-4000-8000-000000000001';
const fabrikam = 'bbbbbbbb-0000-4000-8000-000000000002';
const api = '11111111-2222-4333-8444-555555555555';
const bidders = 'c0ffee00-0000-4000-8000-0000000000b1';
const apiScope = `api://${api}/access_as_user`;
const base = { clientId: 'spa', redirectUri: 'https://app.example.com/callback', apiScope };

describe('entraIdScopes', () => {
  it("asks for the API's scope and a refresh token", () => {
    expect(entraIdScopes(apiScope)).toEqual(['openid', 'profile', 'offline_access', apiScope]);
  });

  it('refuses a scope without a resource (that is Microsoft Graph)', () => {
    expect(() => entraIdScopes('User.Read')).toThrow(RangeError);
    expect(() => entraIdScopes('')).toThrow(RangeError);
  });
});

describe('entraIdTenant', () => {
  it('is the directory id itself, as EntraIdTenants.Of (a Guid in lowercase "D" form)', () => {
    expect(entraIdTenant(contoso)).toBe(contoso);
    expect(entraIdTenant('AAAAAAAA-0000-4000-8000-000000000001')).toBe(contoso);
  });

  it('is null without a directory id', () => {
    expect(entraIdTenant(undefined)).toBeNull();
    expect(entraIdTenant('organizations')).toBeNull();
    expect(entraIdTenant(42)).toBeNull();
  });
});

describe('entraIdRoles', () => {
  it('reads the app roles', () => {
    expect(entraIdRoles({ roles: ['seller', 'bidder'] })).toEqual(['seller', 'bidder']);
  });

  it('adds the roles of mapped groups (object ids compared case-insensitively), each role once', () => {
    const claims = { roles: ['bidder'], groups: [bidders.toUpperCase(), 'some-other-group'] };
    expect(entraIdRoles(claims, { [bidders]: 'bidder' })).toEqual(['bidder']);
    expect(entraIdRoles({ groups: [bidders] }, { [bidders]: 'bidder' })).toEqual(['bidder']);
  });

  it('ignores unmapped groups, empty roles and claims of another shape', () => {
    expect(entraIdRoles({ groups: [bidders] })).toEqual([]);
    expect(entraIdRoles({ roles: 'seller' })).toEqual([]);
    expect(entraIdRoles({ roles: ['', 7, 'seller'] })).toEqual(['seller']);
  });
});

describe('entraIdClaims', () => {
  it('maps tid to the tenant and roles to the roles; a tenant claim does not count', () => {
    expect(entraIdClaims({ tid: contoso, tenant: 'other', roles: ['seller'] })).toEqual({
      subject: '',
      tenant: contoso,
      roles: ['seller'],
    });
  });

  it("takes the subject from oid, never from the pairwise sub (the backend's Actor.User(oid))", () => {
    expect(entraIdClaims({ sub: 'pairwise-spa', oid: 'o-alice', tid: contoso }).subject).toBe('o-alice');
    expect(entraIdClaims({ sub: 'pairwise-spa', tid: contoso }).subject).toBe('');
  });
});

describe('entraIdIssuers', () => {
  const issuers = entraIdIssuers([contoso]);

  it("expects the organizations discovery document's template issuer", () => {
    expect(issuers.metadata).toBe('https://login.microsoftonline.com/{tenantid}/v2.0');
  });

  it("expects the v2.0 issuer of the token's own directory, when that directory is allowed", () => {
    expect(issuers.token({ tid: contoso })).toBe(`https://login.microsoftonline.com/${contoso}/v2.0`);
    expect(issuers.token({ tid: fabrikam })).toBeNull();
    expect(issuers.token({})).toBeNull();
    expect(issuers.token({ tid: 'organizations' })).toBeNull();
  });

  it('trims any number of trailing slashes from the instance, quickly', () => {
    const many = entraIdIssuers([contoso], `https://login.microsoftonline.us${'/'.repeat(100_000)}`);
    expect(many.token({ tid: contoso })).toBe(`https://login.microsoftonline.us/${contoso}/v2.0`);
  });

  it('uses the instance of a national cloud or a test provider', () => {
    const us = entraIdIssuers([contoso], 'https://login.microsoftonline.us');
    expect(us.token({ tid: contoso })).toBe(`https://login.microsoftonline.us/${contoso}/v2.0`);
  });

  it('refuses no directories or one that is not a tenant id, as the backend does', () => {
    expect(() => entraIdIssuers([])).toThrow(/allowedTenants/);
    expect(() => entraIdIssuers(['contoso.onmicrosoft.com'])).toThrow(/not a tenant id/);
  });
});

describe('entraId preset', () => {
  it('signs in at one directory: its v2.0 issuer, no issuer override', () => {
    const options = entraId({ ...base, tenantId: contoso.toUpperCase() });
    expect(options.issuer).toBe(`https://login.microsoftonline.com/${contoso}/v2.0`);
    expect(options.issuers).toBeUndefined();
    expect(options.scopes).toEqual(['openid', 'profile', 'offline_access', apiScope]);
    expect(options.clientId).toBe('spa');
  });

  it('signs in at organizations with the allowed directories', () => {
    const options = entraId({ ...base, tenantId: organizations, allowedTenants: [contoso, fabrikam] });
    expect(options.issuer).toBe('https://login.microsoftonline.com/organizations/v2.0');
    expect(options.issuers?.token({ tid: fabrikam })).toBe(`https://login.microsoftonline.com/${fabrikam}/v2.0`);
  });

  it('refuses common, consumers, a domain name and organizations without directories', () => {
    for (const tenantId of ['common', 'consumers', 'contoso.onmicrosoft.com', ''])
      expect(() => entraId({ ...base, tenantId })).toThrow(RangeError);
    expect(() => entraId({ ...base, tenantId: organizations })).toThrow(/allowedTenants/);
  });

  it('adds extra scopes and maps the claims with the group roles', async () => {
    const options = entraId({
      ...base,
      tenantId: contoso,
      instance: 'http://localhost:8080/',
      scopes: [`api://${api}/admin`],
      groupRoles: { [bidders]: 'bidder' },
    });
    expect(options.issuer).toBe(`http://localhost:8080/${contoso}/v2.0`);
    expect(options.scopes).toContain(`api://${api}/admin`);
    expect(await options.claims?.({ tid: contoso, groups: [bidders] })).toEqual({
      subject: '',
      tenant: contoso,
      roles: ['bidder'],
    });
  });
});

describe('createOidc with issuers', () => {
  // the fake server's ID tokens name another issuer than its discovery document, as Entra's organizations endpoint does
  const signIn = async (issuers: OidcOptions['issuers'], iss: string): Promise<unknown> => {
    const server = fakeServer();
    server.claims = { iss, tid: contoso };
    const navigations: string[] = [];
    const oidc = createOidc({
      issuer: server.issuer,
      clientId: 'spa',
      redirectUri: 'https://app.example.com/callback',
      issuers,
      fetch: server.fetch,
      storage: memoryStorage(),
      navigate: (u) => navigations.push(u),
      replaceUrl: () => undefined,
    });
    await oidc.login('/');
    const result = await oidc.handleRedirect(server.authorize(navigations[0] ?? ''));
    if (result.kind === 'signed-in') expect(await oidc.provider.refresh?.()).toBe(true); // the refreshed ID token too
    return result;
  };
  const directory = `https://auth.example.com/${contoso}`;

  it('accepts an ID token that names the issuer the hook expects, at sign-in and refresh', async () => {
    const issuers = { metadata: 'https://auth.example.com', token: () => directory };
    expect(await signIn(issuers, directory)).toMatchObject({ kind: 'signed-in' });
  });

  it('refuses one the hook refuses, or one naming another issuer than expected', async () => {
    const refuse = { metadata: 'https://auth.example.com', token: () => null };
    expect(await signIn(refuse, directory)).toMatchObject({ kind: 'signed-out', error: 'invalid_response' });
    const other = { metadata: 'https://auth.example.com', token: () => `https://auth.example.com/${fabrikam}` };
    expect(await signIn(other, directory)).toMatchObject({ kind: 'signed-out', error: 'invalid_response' });
  });

  it('without the hook refuses an ID token naming another issuer than the discovery document', async () => {
    expect(await signIn(undefined, directory)).toMatchObject({ kind: 'signed-out', error: 'invalid_response' });
  });

  it('refuses a discovery document naming another issuer than metadata', async () => {
    const issuers = { metadata: 'https://auth.example.com/{tenantid}', token: () => directory };
    await expect(signIn(issuers, directory)).rejects.toThrow(/issuer/);
  });
});
