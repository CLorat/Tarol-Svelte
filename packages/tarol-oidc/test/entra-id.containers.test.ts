// The Entra ID preset against a stand-in for Microsoft Entra ID in Testcontainers: navikt/mock-oauth2-server, the
// image and token shapes of Tarol-Net's EntraIdProvider (tests/Security/Tarol.Security.EntraId.IntegrationTests). Runs only
// with TAROL_CONTAINERS=1 (needs Docker). The code + PKCE flow runs for real over HTTP: the authorization endpoint answers
// with the callback at once (no login page), the token endpoint issues v2.0-shaped ID tokens, signed, with the claims below.
// No real directory is configured: the tenant ids are made up.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOidc, type Oidc, type OidcOptions, type RedirectResult } from '../src/index.js';
import { entraId, organizations } from '../src/entra-id.js';
import { memoryStorage } from './fake-server.js';

const run = process.env['TAROL_CONTAINERS'] === '1';
// from the list that Dependabot raises
const images = readFileSync(new URL('../../../eng/images/Dockerfile', import.meta.url), 'utf8');
const image = /^FROM (\S+) AS mock-oauth2-server$/m.exec(images)?.[1] ?? '';
const contoso = 'aaaaaaaa-0000-4000-8000-000000000001';
const fabrikam = 'bbbbbbbb-0000-4000-8000-000000000002';
const api = '11111111-2222-4333-8444-555555555555';
const bidders = 'c0ffee00-0000-4000-8000-0000000000b1';
const apiScope = `api://${api}/access_as_user`;
const redirectUri = 'http://localhost:5173/callback';

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (typeof address === 'object' && address !== null) resolve(address.port);
        else reject(new Error('no port'));
      });
    });
  });

describe.runIf(run)('entraId against an Entra-shaped provider (Testcontainers)', () => {
  let container: StartedTestContainer;
  let instance = '';
  const issuerOf = (tenant: string): string => `${instance}${tenant}/v2.0`;

  // the SPA's client id picks the person (the token request carries no scope); the ID token's aud is that client id
  const user = (clientId: string, tid: string, roles: string[], groups: string[] = []): Record<string, unknown> => ({
    iss: issuerOf(tid),
    tid,
    oid: `o-${clientId}`,
    sub: `pairwise-o-${clientId}`,
    aud: clientId,
    azp: clientId,
    ver: '2.0',
    roles,
    groups,
  });
  const mapping = (clientId: string, claims: Record<string, unknown>): unknown => ({
    requestParam: 'client_id',
    match: clientId,
    claims,
  });

  const config = (): string =>
    JSON.stringify({
      interactiveLogin: false,
      tokenCallbacks: [
        {
          issuerId: 'organizations/v2.0',
          tokenExpiry: 600,
          requestMappings: [
            mapping('alice', user('alice', contoso, ['seller'])),
            mapping('bob', user('bob', contoso, [], [bidders])),
            mapping('eve', user('eve', fabrikam, ['seller'])),
            mapping('mallory', { ...user('mallory', contoso, ['seller']), iss: issuerOf(fabrikam) }),
            mapping('v1', {
              ...user('v1', contoso, ['seller']),
              iss: `https://sts.windows.net/${contoso}/`,
              ver: '1.0',
            }),
            mapping('nobody', { ...user('nobody', contoso, ['seller']), tid: undefined }),
          ],
        },
        {
          issuerId: `${contoso}/v2.0`,
          tokenExpiry: 600,
          requestMappings: [
            mapping('alice', user('alice', contoso, ['seller'])),
            mapping('mallory', { ...user('mallory', contoso, ['seller']), iss: issuerOf(fabrikam) }),
          ],
        },
      ],
    });

  beforeAll(async () => {
    // the issuers name the host the browser reaches, so the port is chosen before the config is written (as Tarol-Net does)
    const port = await freePort();
    instance = `http://localhost:${String(port)}/`;
    container = await new GenericContainer(image)
      .withExposedPorts({ container: 8080, host: port })
      .withEnvironment({ JSON_CONFIG: config() })
      .withWaitStrategy(Wait.forHttp('/organizations/v2.0/.well-known/openid-configuration', 8080))
      .start();
  }, 120_000);

  afterAll(async () => {
    await container.stop();
  });

  // Entra's organizations document names the issuer as a template (login.microsoftonline.com/organizations/v2.0, read
  // 2026-12-17: "https://login.microsoftonline.com/{tenantid}/v2.0"); the mock names its own URL, so it is rewritten here
  const entraFetch: typeof fetch = async (input, init) => {
    const response = await fetch(input, init);
    const url = input instanceof Request ? input.url : input.toString();
    if (!url.endsWith(`/${organizations}/v2.0/.well-known/openid-configuration`)) return response;
    const metadata = (await response.json()) as Record<string, unknown>;
    return Response.json({ ...metadata, issuer: `${instance}{tenantid}/v2.0` });
  };

  const signIn = async (
    clientId: string,
    tenant: Pick<Parameters<typeof entraId>[0], 'tenantId' | 'allowedTenants'>,
  ): Promise<{ oidc: Oidc; result: RedirectResult; authorize: URL }> => {
    const navigations: string[] = [];
    const options: OidcOptions = entraId({
      ...tenant,
      instance,
      clientId,
      apiScope,
      redirectUri,
      groupRoles: { [bidders]: 'bidder' },
      allowHttp: true,
      fetch: entraFetch,
      storage: memoryStorage(),
      navigate: (u) => navigations.push(u),
      replaceUrl: () => undefined,
    });
    const oidc = createOidc(options);
    await oidc.login('/auctions');
    const authorize = new URL(navigations[0] ?? '');
    const answer = await fetch(authorize, { redirect: 'manual' });
    const callback = answer.headers.get('location') ?? '';
    expect(callback.startsWith(redirectUri)).toBe(true);
    return { oidc, result: await oidc.handleRedirect(callback), authorize };
  };

  const anyDirectory = { tenantId: organizations, allowedTenants: [contoso] };

  it('organizations: signs a user of an allowed directory in, with the tenant from tid and the app roles', async () => {
    const { oidc, result, authorize } = await signIn('alice', anyDirectory);
    expect(authorize.pathname).toBe('/organizations/v2.0/authorize');
    expect(authorize.searchParams.get('scope')).toBe(`openid profile offline_access ${apiScope}`);
    expect(result).toEqual({ kind: 'signed-in', returnTo: '/auctions' });
    // the subject is oid, the backend's actor (Actor.User(oid)), not the pairwise sub
    expect(oidc.session()).toMatchObject({ subject: 'o-alice', tenant: contoso, roles: ['seller'] });
    expect(oidc.session()?.claims['sub']).toBe('pairwise-o-alice');
    expect(oidc.provider.tenant()).toBe(contoso);
    expect(await oidc.provider.token()).toMatch(/^ey/);
    // the refreshed ID token passes the same issuer check
    expect(await oidc.provider.refresh?.()).toBe(true);
    expect(oidc.session()).toMatchObject({ tenant: contoso, roles: ['seller'] });
  });

  it('organizations: a mapped security group grants its role', async () => {
    const { oidc, result } = await signIn('bob', anyDirectory);
    expect(result.kind).toBe('signed-in');
    expect(oidc.session()?.roles).toEqual(['bidder']);
  });

  it.each([
    ['eve', 'a directory that is not allowed'],
    ['mallory', "another directory's issuer"],
    ['v1', 'a v1.0 issuer'],
    ['nobody', 'no tid'],
  ])('organizations: refuses %s (%s)', async (clientId) => {
    const { oidc, result } = await signIn(clientId, anyDirectory);
    expect(result).toMatchObject({ kind: 'signed-out', error: 'invalid_response' });
    expect(oidc.session()).toBeNull();
  });

  it('organizations: a second allowed directory signs in with its own tenant', async () => {
    const { oidc, result } = await signIn('eve', { tenantId: organizations, allowedTenants: [contoso, fabrikam] });
    expect(result.kind).toBe('signed-in');
    expect(oidc.provider.tenant()).toBe(fabrikam);
  });

  it("one directory: signs its user in, and refuses a token naming another directory's issuer", async () => {
    const alice = await signIn('alice', { tenantId: contoso });
    expect(alice.authorize.pathname).toBe(`/${contoso}/v2.0/authorize`);
    expect(alice.result.kind).toBe('signed-in');
    expect(alice.oidc.session()).toMatchObject({ tenant: contoso, roles: ['seller'] });
    const mallory = await signIn('mallory', { tenantId: contoso });
    expect(mallory.result).toMatchObject({ kind: 'signed-out', error: 'invalid_response' });
  });
});
