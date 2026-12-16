import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { randomPKCECodeVerifier } from 'openid-client';
import { oidcClient } from '../src/adapters/http/session/oidc-client.js';
import { readConfig } from '../src/bootstrap/config.js';

const issuer = new URL('https://identity.example.test/realms/demo');
const callback = new URL('https://design.example.test/api/v1/auth/oidc/callback');
const checks = { state: 'synthetic-state', nonce: 'synthetic-nonce', verifier: randomPKCECodeVerifier() };
const clientId = 'design';
const kid = 'synthetic-key';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const discoveryPath = '/realms/demo/.well-known/openid-configuration';
const tokenPath = '/realms/demo/token';
const keysPath = '/realms/demo/jwks';
const otherKeys = 'https://keys.example.test/jwks';
const jwks = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256' }] };

function idToken() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: issuer.href, sub: 'owner', aud: clientId, nonce: checks.nonce, iat: now, exp: now + 60 };
  const payload = [encode({ alg: 'RS256', kid }), encode(claims)].join('.');
  return [payload, sign('RSA-SHA256', Buffer.from(payload), privateKey).toString('base64url')].join('.');
}

async function startProvider(mode: 'normal' | 'wrong-issuer' | 'redirect' | 'external-keys') {
  const paths: string[] = [];
  const hosts: string[] = [];
  const server = createServer((request, response) => {
    const path = request.url ?? '';
    paths.push(path);
    hosts.push(request.headers.host ?? '');
    request.resume();
    response.setHeader('Content-Type', 'application/json');
    if (path === discoveryPath) {
      if (mode === 'redirect') {
        response.writeHead(302, { Location: '/redirect-target' }).end();
        return;
      }
      response.end(
        JSON.stringify({
          issuer: mode === 'wrong-issuer' ? 'https://wrong.example.test' : issuer.href,
          authorization_endpoint: issuer.href + '/authorize',
          token_endpoint: issuer.origin + tokenPath,
          jwks_uri: mode === 'external-keys' ? otherKeys : issuer.origin + keysPath,
          id_token_signing_alg_values_supported: ['RS256'],
          token_endpoint_auth_methods_supported: ['client_secret_post'],
        }),
      );
    } else if (path === tokenPath) {
      response.end(JSON.stringify({ access_token: 'synthetic-token', token_type: 'Bearer', id_token: idToken() }));
    } else if (path === keysPath) {
      response.end(JSON.stringify(jwks));
    } else {
      response.writeHead(404).end('{}');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('expected a TCP provider');
  const origin = new URL('http://127.0.0.1:' + address.port);
  const client = oidcClient({
    issuer,
    backchannelOrigin: origin,
    clientId,
    clientSecret: 'synthetic-secret',
    ownerEmail: 'owner@example.test',
  });
  return { client, origin, paths, hosts, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

const returned = new URL(callback);
returned.searchParams.set('code', 'synthetic-code');
returned.searchParams.set('state', checks.state);

describe('OIDC backchannel', () => {
  it('keeps browser sign-in on the HTTPS issuer and completes token verification over HTTP', async () => {
    const provider = await startProvider('normal');
    try {
      const browser = await provider.client.authorize(callback, checks);
      expect(browser.origin).toBe(issuer.origin);
      expect(browser.searchParams.get('redirect_uri')).toBe(callback.href);
      await expect(provider.client.identify(returned, checks)).resolves.toMatchObject({
        iss: issuer.href,
        sub: 'owner',
      });
      expect(provider.paths).toEqual([discoveryPath, tokenPath, keysPath]);
      expect(provider.hosts).toEqual(Array(3).fill(provider.origin.host));
    } finally {
      await provider.close();
    }
  });

  it('keeps a signing-key URL on a different origin unchanged', async () => {
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input, options) =>
        input === otherKeys ? Promise.resolve(Response.json(jwks)) : originalFetch(input, options),
      );
    const provider = await startProvider('external-keys');
    try {
      await expect(provider.client.identify(returned, checks)).resolves.toMatchObject({
        iss: issuer.href,
        sub: 'owner',
      });
      expect(fetchSpy).toHaveBeenCalledWith(otherKeys, expect.anything());
      expect(provider.paths).toEqual([discoveryPath, tokenPath]);
    } finally {
      fetchSpy.mockRestore();
      await provider.close();
    }
  });

  it.each(['wrong-issuer', 'redirect'] as const)(
    'rejects %s discovery without following another path',
    async (mode) => {
      const provider = await startProvider(mode);
      try {
        await expect(provider.client.authorize(callback, checks)).rejects.toThrow();
        expect(provider.paths).toEqual([discoveryPath]);
      } finally {
        await provider.close();
      }
    },
  );
});

describe('OIDC backchannel configuration', () => {
  const env = {
    BEETLE_DESIGN_ACCESS: 'network',
    BEETLE_DESIGN_ORIGIN: callback.origin,
    BEETLE_DESIGN_OIDC_ISSUER: issuer.href,
    BEETLE_DESIGN_OIDC_CLIENT_ID: clientId,
    BEETLE_DESIGN_OIDC_CLIENT_SECRET: 'synthetic-secret',
    BEETLE_DESIGN_OIDC_OWNER_EMAIL: 'owner@example.test',
  };

  it.each(['http://identity:8080', 'https://identity.example.test:8443/', 'http://[::1]:8080'])(
    'accepts the origin %s',
    (value) =>
      expect(readConfig({ ...env, BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN: value }).oidc?.backchannelOrigin?.origin).toBe(
        new URL(value).origin,
      ),
  );

  it.each(['http://identity/path', 'https://identity?', 'https://identity#', 'http://user@identity', 'ftp://identity'])(
    'rejects invalid origin %s',
    (value) =>
      expect(() => readConfig({ ...env, BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN: value })).toThrow(
        /BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN/,
      ),
  );

  it('keeps the backchannel unset by default', () => {
    expect(readConfig(env).oidc?.backchannelOrigin).toBeUndefined();
    expect(readConfig({ ...env, BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN: '' }).oidc?.backchannelOrigin).toBeUndefined();
  });
});
