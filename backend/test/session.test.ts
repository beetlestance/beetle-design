import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkSessionResponse, checkSignInResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { digest } from '../src/adapters/http/session/secrets.js';
import { readConfig } from '../src/bootstrap/config.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders, seedRevision } from './installation.js';

const host = '127.0.0.1:4570';
const origin = `http://${host}`;
let dir: string;
let db: DatabaseSync;
let clock: number;
let ids: number;
const runtime: Runtime = {
  now: () => new Date(clock),
  newId: () => `id${++ids}`,
  report: () => undefined,
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-session-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  clock = Date.parse('2026-12-14T00:00:00Z');
  ids = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const local = () => wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
const exchangeHeaders = { host, origin, 'sec-fetch-site': 'same-origin', 'x-beetle-design': 'session' };
const start = (app: ReturnType<typeof local>, headers: Record<string, string> = exchangeHeaders, payload = {}) =>
  app.inject({ method: 'POST', url: '/api/v1/session', headers, payload });
const projects = (app: ReturnType<typeof local>, headers: Record<string, string>) =>
  app.inject({ url: '/api/v1/projects', headers });

describe('browser sessions, local access', () => {
  it('mints one session per exchange with a strict cookie, and stores only its hash', async () => {
    const app = local();
    const res = await start(app);
    expect(res.statusCode).toBe(201);
    expect(checkSessionResponse(res.json()).ok).toBe(true);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(
      /^bd_session=bds_[A-Za-z0-9_-]{43}; Max-Age=28800; Path=\/api\/; HttpOnly; SameSite=Strict$/,
    );
    const token = cookie.split(';')[0]?.split('=')[1] as string;
    const rows = db.prepare('SELECT token_hash AS hash FROM sessions').all() as { hash: string }[];
    expect(rows).toEqual([{ hash: digest(JSON.stringify(['local', token])) }]);
    await start(app);
    expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 2 });
  });

  it('refuses an exchange without the custom header, from another origin or another site', async () => {
    const app = local();
    const noHeader: Record<string, string> = { ...exchangeHeaders };
    delete noHeader['x-beetle-design'];
    expect((await start(app, noHeader)).json()).toMatchObject({ error: 'exchange_refused' });
    expect((await start(app, { ...exchangeHeaders, origin: 'http://evil.test' })).statusCode).toBe(403);
    expect((await start(app, { ...exchangeHeaders, 'sec-fetch-site': 'cross-site' })).statusCode).toBe(403);
    expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 0 });
  });

  it('never mints a credential on GET, and gives the CSRF token back for a live session', async () => {
    const app = local();
    const none = await app.inject({ url: '/api/v1/session', headers: { host } });
    expect([none.statusCode, none.json().error]).toEqual([401, 'session_required']);
    expect(none.headers['set-cookie']).toBeUndefined();
    const headers = await browserHeaders(app, host);
    const again = await app.inject({ url: '/api/v1/session', headers: { host, cookie: headers.cookie as string } });
    expect(again.json()).toMatchObject({ csrf: headers['x-csrf-token'], access: 'local' });
  });

  it('requires a session for browser routes, and expires it after 8 hours', async () => {
    const app = local();
    expect((await projects(app, { host })).json()).toMatchObject({ error: 'session_required' });
    const headers = await browserHeaders(app, host);
    expect((await projects(app, headers)).statusCode).toBe(200);
    expect((await projects(app, { ...headers, 'sec-fetch-site': 'cross-site' })).statusCode).toBe(403);
    clock += 8 * 3_600_000;
    expect((await projects(app, headers)).statusCode).toBe(401);
  });

  it('signs out one client only, and needs the CSRF token and exact Origin to do it', async () => {
    const app = local();
    const one = await browserHeaders(app, host);
    const two = await browserHeaders(app, host);
    const signOut = (headers: Record<string, string>) =>
      app.inject({ method: 'DELETE', url: '/api/v1/session', headers });
    expect((await signOut({ ...one, 'x-csrf-token': 'x'.repeat(43) })).json()).toMatchObject({ error: 'csrf_invalid' });
    expect((await signOut({ ...one, origin: 'http://evil.test' })).statusCode).toBe(403);
    const out = await signOut(one);
    expect(out.statusCode).toBe(204);
    expect(String(out.headers['set-cookie'])).toMatch(/^bd_session=; Max-Age=0;/);
    expect((await projects(app, one)).statusCode).toBe(401);
    expect((await projects(app, two)).statusCode).toBe(200);
  });

  it('refuses a cookie sent twice', async () => {
    const app = local();
    const headers = await browserHeaders(app, host);
    const twice = `${headers.cookie}; ${headers.cookie}`;
    expect((await projects(app, { ...headers, cookie: twice })).statusCode).toBe(401);
  });

  it('limits exchanges per client address, so one client cannot lock out another', async () => {
    const app = local();
    const from = (ip: string) => start(app, { ...exchangeHeaders, 'x-real-ip': ip });
    for (let i = 0; i < 10; i++) expect((await from('10.0.0.1')).statusCode).toBe(201);
    expect((await from('10.0.0.1')).json()).toMatchObject({ error: 'too_many_attempts' });
    expect((await from('10.0.0.2')).statusCode).toBe(201);
    clock += 60_000;
    expect((await from('10.0.0.1')).statusCode).toBe(201);
  });
});

describe('browser sessions, network access', () => {
  const networkHost = 'design.example.test';
  const networkOrigin = `https://${networkHost}`;
  const oidc = {
    issuer: new URL('https://issuer.example.test/realm'),
    clientId: 'design',
    clientSecret: 'fixture',
    ownerEmail: 'owner@example.test',
  };
  const owner = { iss: oidc.issuer.href, sub: 'owner-sub', email: oidc.ownerEmail, email_verified: true };
  const network = (claims = owner) =>
    wire({
      db,
      dataDir: dir,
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
  const headers = { ...exchangeHeaders, host: networkHost, origin: networkOrigin };

  async function login(app: ReturnType<typeof network>, target = '/sample?revision=1') {
    const start = await app.inject({
      url: `/api/v1/auth/oidc/start?${new URLSearchParams({ return_to: target })}`,
      headers,
    });
    expect(start.statusCode).toBe(302);
    const cookie = String(start.headers['set-cookie']);
    expect(cookie).toMatch(/^__Host-bd_oidc=.+; Max-Age=300; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
    const state = new URL(String(start.headers.location)).searchParams.get('state');
    const callback = `/api/v1/auth/oidc/callback?code=fixture&state=${state}`;
    const complete = (browserCookie = cookie.split(';')[0] as string, url = callback) =>
      app.inject({ url, headers: { ...headers, cookie: browserCookie } });
    return { complete, callback };
  }

  it('preserves existing projects and reviews, and issues a secure session only after sign-in', async () => {
    const old = await browserHeaders(local(), host);
    seedRevision(db, 'initial');
    db.prepare("INSERT INTO reviews VALUES ('sample-app', 1, '{}', ?)").run(new Date(clock).toISOString());
    const app = network();
    expect((await projects(app, { ...headers, cookie: old.cookie as string })).statusCode).toBe(401);
    expect((await start(app, headers, { pairingCode: 'old-code' })).json()).toMatchObject({ error: 'oidc_required' });
    const { complete } = await login(app);
    const signedIn = await complete();
    expect(signedIn.statusCode).toBe(302);
    expect(signedIn.headers.location).toBe(`${networkOrigin}/sample?revision=1`);
    const cookies = signedIn.headers['set-cookie'] as string[];
    const session = cookies.find((value) => value.startsWith('bd_session='));
    expect(session).toMatch(/SameSite=Strict; Secure$/);
    const result = await projects(app, { ...headers, cookie: session?.split(';')[0] ?? '' });
    expect(result.json()).toMatchObject({ projects: [{ id: 'sample-app' }] });
    expect(db.prepare('SELECT version FROM reviews WHERE project_id = ?').get('sample-app')).toEqual({ version: 1 });
  });

  it('names the provider host and session length to anyone, and nothing of the client', async () => {
    const answer = await network().inject({ url: '/api/v1/auth/oidc', headers: { host: networkHost } });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['cache-control']).toBe('no-store');
    expect(checkSignInResponse(answer.json()).ok).toBe(true);
    expect(answer.json()).toEqual({ provider: 'issuer.example.test', sessionHours: 8, owned: false });
    expect(answer.body).not.toMatch(/design"|fixture|owner@/);
    const plain = await local().inject({ url: '/api/v1/auth/oidc', headers: { host } });
    expect(plain.statusCode).toBe(404);
  });

  /** Where a refused sign-in sends the browser: the sign-in page, with the reason and the way back. */
  const refusedTo = (answer: { statusCode: number; headers: Record<string, unknown> }) => {
    expect(answer.statusCode).toBe(303);
    const page = new URL(String(answer.headers.location));
    expect(page.origin + page.pathname).toBe(networkOrigin + '/');
    return Object.fromEntries(page.searchParams);
  };

  it('claims the verified owner once, continues to use its stable subject and says why it refuses', async () => {
    const unverified = await login(network({ ...owner, email_verified: false }));
    const answer = await unverified.complete();
    expect(refusedTo(answer)).toEqual({ sign_in: 'email_unverified', return_to: '/sample?revision=1' });
    expect(String(answer.headers.location)).not.toMatch(/owner@|example\.test\/realm/);
    const wrongEmail = await login(network({ ...owner, email: 'other@example.test' }));
    expect(refusedTo(await wrongEmail.complete()).sign_in).toBe('not_allowed');
    expect((await (await login(network())).complete()).statusCode).toBe(302);
    const owned = await network().inject({ url: '/api/v1/auth/oidc', headers: { host: networkHost } });
    expect(owned.json()).toMatchObject({ owned: true });
    const otherSubject = await login(network({ ...owner, sub: 'other-sub' }));
    expect(refusedTo(await otherSubject.complete()).sign_in).toBe('not_allowed');
    const unverifiedLater = await login(network({ ...owner, sub: 'other-sub', email_verified: false }));
    // Once there is an owner, an unverified email is refused as such before the allow-list is read.
    expect(refusedTo(await unverifiedLater.complete()).sign_in).toBe('email_unverified');
    const sameSubject = await login(network({ ...owner, email: 'new@example.test' }));
    expect((await sameSubject.complete()).statusCode).toBe(302);
  });

  it('rejects cross-browser callbacks, incorrect state, replay, expiration and external return URLs', async () => {
    const app = network();
    const attempt = await login(app, '//external.example.test/');
    expect(refusedTo(await attempt.complete(''))).toEqual({ sign_in: 'expired' });
    expect(refusedTo(await attempt.complete(undefined, attempt.callback + '&state=wrong')).sign_in).toBe('expired');
    const signedIn = await attempt.complete();
    expect(signedIn.headers.location).toBe(networkOrigin + '/');
    expect(refusedTo(await attempt.complete()).sign_in).toBe('expired');
    const expired = await login(app);
    clock += 5 * 60_000;
    expect(refusedTo(await expired.complete()).sign_in).toBe('expired');
  });

  it('sends a failed or unreachable provider back to the sign-in page, and asks again for another account', async () => {
    const prompts: boolean[] = [];
    const app = (identify: () => Promise<never>, authorize?: () => Promise<never>) =>
      wire({
        db,
        dataDir: dir,
        version: '0.1.0',
        allowedHosts: [networkHost],
        origin: new URL(networkOrigin),
        access: 'network',
        runtime,
        oidc,
        loginClient: {
          authorize:
            authorize ??
            (async (_callback, checks, again) => {
              prompts.push(again === true);
              return new URL(`https://issuer.example.test/auth?state=${checks.state}`);
            }),
          identify,
        },
      });
    const failing = app(() => Promise.reject(new Error('token endpoint')));
    expect(refusedTo(await (await login(failing)).complete())).toEqual({
      sign_in: 'failed',
      return_to: '/sample?revision=1',
    });
    const again = await failing.inject({ url: '/api/v1/auth/oidc/start?prompt=login', headers });
    expect(again.statusCode).toBe(302);
    expect(prompts).toEqual([false, true]);
    const down = app(
      () => Promise.reject(new Error('unused')),
      () => Promise.reject(new Error('discovery')),
    );
    const start = await down.inject({ url: '/api/v1/auth/oidc/start?return_to=%2Fsample', headers });
    expect(refusedTo(start)).toEqual({ sign_in: 'unavailable', return_to: '/sample' });
  });
});

describe('access configuration', () => {
  it('refuses a non-loopback origin or bind unless network access is chosen, and network over http', () => {
    expect(() => readConfig({ BEETLE_DESIGN_ORIGIN: 'http://192.168.1.5:4570' })).toThrow(/network_access_required/);
    expect(() => readConfig({ BEETLE_DESIGN_BIND: '0.0.0.0' })).toThrow(/network_access_required/);
    expect(() =>
      readConfig({ BEETLE_DESIGN_ACCESS: 'network', BEETLE_DESIGN_ORIGIN: 'http://design.example.test' }),
    ).toThrow(/https/);
    expect(() =>
      readConfig({ BEETLE_DESIGN_ACCESS: 'network', BEETLE_DESIGN_ORIGIN: 'https://design.example.test' }),
    ).toThrow(/BEETLE_DESIGN_OIDC_ISSUER/);
    expect(
      readConfig({
        BEETLE_DESIGN_ACCESS: 'network',
        BEETLE_DESIGN_ORIGIN: 'https://design.example.test',
        BEETLE_DESIGN_OIDC_ISSUER: 'https://issuer.example.test',
        BEETLE_DESIGN_OIDC_CLIENT_ID: 'design',
        BEETLE_DESIGN_OIDC_CLIENT_SECRET: 'fixture',
        BEETLE_DESIGN_OIDC_OWNER_EMAIL: 'owner@example.test',
      }).access,
    ).toBe('network');
    expect(readConfig({}).access).toBe('local');
  });
});
