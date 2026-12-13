import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkSessionResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqliteSessionStore } from '../src/adapters/sqlite/session-store.js';
import { digest, newPairingCode } from '../src/adapters/http/session/secrets.js';
import { readConfig } from '../src/bootstrap/config.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders } from './installation.js';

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
    expect(rows).toEqual([{ hash: digest(token) }]);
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
  const network = () =>
    wire({
      db,
      dataDir: dir,
      version: '0.1.0',
      allowedHosts: [networkHost],
      origin: new URL(networkOrigin),
      access: 'network',
      runtime,
    });
  const headers = { ...exchangeHeaders, host: networkHost, origin: networkOrigin };
  const pair = (expiresAt: string) => {
    const code = newPairingCode();
    sqliteSessionStore(db).replacePairing(digest(code), expiresAt);
    return code;
  };

  it('needs a pairing code that works once, and marks the cookie Secure', async () => {
    const app = network();
    expect((await start(app, headers)).json()).toMatchObject({ error: 'pairing_invalid' });
    const code = pair('2026-12-14T00:10:00Z');
    const typed = code.toLowerCase().replace(/-/g, ' ');
    const res = await start(app, headers, { pairingCode: typed });
    expect(res.statusCode).toBe(201);
    expect(String(res.headers['set-cookie'])).toMatch(/; Secure$/);
    expect((await start(app, headers, { pairingCode: code })).json()).toMatchObject({ error: 'pairing_invalid' });
    const unpaired = await app.inject({ url: '/api/v1/projects', headers: { host: networkHost } });
    expect(unpaired.json()).toMatchObject({ error: 'pairing_required' });
  });

  it('refuses an expired pairing code', async () => {
    const app = network();
    const code = pair('2026-12-13T23:59:59Z');
    expect((await start(app, headers, { pairingCode: code })).json()).toMatchObject({ error: 'pairing_invalid' });
  });
});

describe('access configuration', () => {
  it('refuses a non-loopback origin or bind unless network access is chosen, and network over http', () => {
    expect(() => readConfig({ BEETLE_DESIGN_ORIGIN: 'http://192.168.1.5:4570' })).toThrow(/network_access_required/);
    expect(() => readConfig({ BEETLE_DESIGN_BIND: '0.0.0.0' })).toThrow(/network_access_required/);
    expect(() =>
      readConfig({ BEETLE_DESIGN_ACCESS: 'network', BEETLE_DESIGN_ORIGIN: 'http://design.example.test' }),
    ).toThrow(/https/);
    expect(
      readConfig({ BEETLE_DESIGN_ACCESS: 'network', BEETLE_DESIGN_ORIGIN: 'https://design.example.test' }).access,
    ).toBe('network');
    expect(readConfig({}).access).toBe('local');
  });
});
