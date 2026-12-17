/* A network installation with a fake OpenID Connect provider, for tests: sign in as any claims
   and get the headers a signed-in browser sends. */
import type { DatabaseSync } from 'node:sqlite';
import type { Identity } from '../src/adapters/http/session/oidc-client.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Runtime } from '../src/ports/runtime.js';
import type { TransientState } from '../src/ports/transient-state.js';

export const networkHost = 'design.example.test';
export const networkOrigin = `https://${networkHost}`;
export const oidc = {
  issuer: new URL('https://issuer.example.test/realm'),
  clientId: 'design',
  clientSecret: 'fixture-secret',
  ownerEmail: 'owner@example.test',
};
export const ownerClaims: Identity = {
  iss: oidc.issuer.href,
  sub: 'owner-sub',
  email: oidc.ownerEmail,
  email_verified: true,
  name: 'Ada Owner',
};

export interface Network {
  app: ReturnType<typeof wire>;
  /** Sign in as these claims (the owner's by default); the headers of the signed-in browser. */
  signIn(claims?: Identity, userAgent?: string): Promise<Record<string, string>>;
  /** Where a sign-in as these claims sends the browser, and the cookies it sets. */
  attempt(claims: Identity): Promise<{ location: string; cookies: string[] }>;
}

/** `transient` is where pending sign-ins and rate limits live; process memory by default. */
export function network(db: DatabaseSync, dataDir: string, runtime: Runtime, transient?: TransientState): Network {
  let claims = ownerClaims;
  const app = wire({
    ...(transient && { transient }),
    db,
    dataDir,
    version: '0.1.0',
    allowedHosts: [networkHost],
    origin: new URL(networkOrigin),
    access: 'network',
    runtime,
    oidc,
    loginClient: {
      authorize: async (_callback, checks) => new URL(`https://issuer.example.test/auth?state=${checks.state}`),
      identify: async () => claims,
    },
  });
  const base = { host: networkHost, origin: networkOrigin, 'sec-fetch-site': 'same-origin' };
  async function callback(as: Identity, agent: Record<string, string>) {
    claims = as;
    const start = await app.inject({ url: '/api/v1/auth/oidc/start', headers: { ...base, ...agent } });
    const login = String(start.headers['set-cookie']).split(';')[0] ?? '';
    const state = new URL(String(start.headers.location)).searchParams.get('state') ?? '';
    const done = await app.inject({
      url: `/api/v1/auth/oidc/callback?code=fixture&state=${state}`,
      headers: { ...base, ...agent, cookie: login, 'x-real-ip': '10.0.4.17' },
    });
    const set = done.headers['set-cookie'];
    return { done, cookies: Array.isArray(set) ? set : set ? [set] : [] };
  }
  async function attempt(as: Identity) {
    const { done, cookies } = await callback(as, {});
    return { location: String(done.headers.location), cookies };
  }
  async function signIn(as: Identity = ownerClaims, userAgent?: string) {
    const agent = userAgent ? { 'user-agent': userAgent } : {};
    const { done, cookies } = await callback(as, agent);
    const cookie = cookies.find((value) => value.startsWith('bd_session='))?.split(';')[0];
    if (!cookie) throw new Error(`sign-in answered ${done.statusCode} ${String(done.headers.location)}`);
    const session = await app.inject({ url: '/api/v1/session', headers: { ...base, cookie } });
    const { csrf } = session.json() as { csrf: string };
    return { ...base, cookie, 'x-csrf-token': csrf };
  }
  return { app, signIn, attempt };
}
