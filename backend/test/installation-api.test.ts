/* The Installation page's API (decision 022): the installation's facts and this account's browser
   sessions, for the owner only; signing out one session or all of them needs CSRF. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkInstallationResponse, checkSessionsResponse } from '@beetle-design/contracts';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { digest } from '../src/adapters/http/session/secrets.js';
import { wire } from '../src/bootstrap/wiring.js';
import { browserSummary } from '../src/domain/browser-summary.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders } from './installation.js';
import { network, networkHost, oidc } from './network.js';

const host = '127.0.0.1:4570';
const firefox = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0';
const chrome =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
let dir: string;
let db: DatabaseSync;
let clock: number;
let ids: number;
const runtime: Runtime = { now: () => new Date(clock), newId: () => `s${++ids}`, report: () => undefined };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-installation-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  clock = Date.parse('2026-12-16T09:12:00Z');
  ids = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const local = () => wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
type App = ReturnType<typeof local>;
const get = (app: App, url: string, headers: Record<string, string>) => app.inject({ url, headers });
const del = (app: App, url: string, headers: Record<string, string>) => app.inject({ method: 'DELETE', url, headers });

async function sessionsOf(app: App, headers: Record<string, string>) {
  const res = await get(app, '/api/v1/sessions', headers);
  const body = checkSessionsResponse(res.json());
  if (!body.ok) throw new Error(`${res.statusCode} ${body.errors.join('; ')}`);
  return body.value;
}

describe('installation', () => {
  it('needs a session; on a local installation names no provider or owner', async () => {
    const app = local();
    expect((await get(app, '/api/v1/installation', { host })).json()).toMatchObject({ error: 'session_required' });
    sqlitePushTokens(db).replace('2026-12-14T16:05:00.000Z');
    const res = await get(app, '/api/v1/installation', await browserHeaders(app, host));
    expect(checkInstallationResponse(res.json()).ok).toBe(true);
    expect(res.json()).toEqual({
      access: 'local',
      origin: `http://${host}`,
      provider: null,
      owner: null,
      pushToken: { configured: true, createdAt: '2026-12-14T16:05:00.000Z' },
      sessionHours: 8,
    });
  });

  it('names the provider and the owner on a network installation, never the secret', async () => {
    const { app, signIn } = network(db, dir, runtime);
    expect((await get(app, '/api/v1/installation', { host: networkHost })).statusCode).toBe(401);
    const res = await get(app, '/api/v1/installation', await signIn());
    expect(res.json()).toEqual({
      access: 'network',
      origin: 'https://design.example.test',
      provider: { host: 'issuer.example.test', issuer: 'https://issuer.example.test/realm', clientId: 'design' },
      owner: { name: 'Ada Owner', email: 'owner@example.test' },
      pushToken: { configured: false, createdAt: null },
      sessionHours: 8,
    });
    expect(res.body).not.toContain(oidc.clientSecret);
  });

  it('refuses an owner-role session whose account is not the owner', async () => {
    const { app, signIn } = network(db, dir, runtime);
    await signIn();
    const token = `bds_${'B'.repeat(43)}`;
    const key = JSON.stringify([oidc.issuer.href, oidc.clientId]);
    db.prepare('INSERT INTO sessions (id, token_hash, created_at, expires_at, account) VALUES (?, ?, ?, ?, ?)').run(
      'other',
      digest(JSON.stringify([key, token])),
      '2026-12-16T09:00:00.000Z',
      '2026-12-16T17:00:00.000Z',
      'user:00000000deadbeef',
    );
    const headers = { host: networkHost, cookie: `bd_session=${token}` };
    for (const url of ['/api/v1/installation', '/api/v1/sessions', '/api/v1/projects'])
      expect((await get(app, url, headers)).json()).toMatchObject({ error: 'forbidden_role' });
  });
});

describe('sessions', () => {
  it('lists this account’s sessions newest first, with browser, address and no secrets', async () => {
    const { app, signIn } = network(db, dir, runtime);
    const first = await signIn(undefined, firefox);
    clock += 60_000;
    await signIn(undefined, chrome);
    const body = await sessionsOf(app, first);
    expect(body).toEqual({
      sessionHours: 8,
      total: 2,
      sessions: [
        {
          id: 's2',
          current: false,
          browser: 'Chrome on Windows',
          address: '10.0.4.17',
          createdAt: '2026-12-16T09:13:00.000Z',
          expiresAt: '2026-12-16T17:13:00.000Z',
        },
        {
          id: 's1',
          current: true,
          browser: 'Firefox on macOS',
          address: '10.0.4.17',
          createdAt: '2026-12-16T09:12:00.000Z',
          expiresAt: '2026-12-16T17:12:00.000Z',
        },
      ],
    });
    const raw = JSON.stringify(body);
    for (const row of db.prepare('SELECT token_hash AS hash FROM sessions').all() as { hash: string }[])
      expect(raw).not.toContain(row.hash);
    expect(raw).not.toContain(String(first.cookie).split('=')[1]);
  });

  it('signs out another session with CSRF and the exact Origin, and refuses an unknown one', async () => {
    const app = local();
    const one = await browserHeaders(app, host);
    const two = await browserHeaders(app, host);
    const noCsrf = { ...one, 'x-csrf-token': 'x'.repeat(43) };
    expect((await del(app, '/api/v1/sessions/s2', noCsrf)).json()).toMatchObject({ error: 'csrf_invalid' });
    expect((await del(app, '/api/v1/sessions/s2', { ...one, origin: 'http://evil.test' })).statusCode).toBe(403);
    expect((await del(app, '/api/v1/sessions/nope', one)).json()).toMatchObject({ error: 'session_not_found' });
    expect((await del(app, '/api/v1/sessions/bad%20id', one)).statusCode).toBe(400);
    const out = await del(app, '/api/v1/sessions/s2', one);
    expect(out.statusCode).toBe(204);
    expect(out.headers['set-cookie']).toBeUndefined();
    expect((await get(app, '/api/v1/projects', two)).statusCode).toBe(401);
    expect((await sessionsOf(app, one)).sessions.map((s) => s.id)).toEqual(['s1']);
    const self = await del(app, '/api/v1/sessions/s1', one);
    expect(String(self.headers['set-cookie'])).toMatch(/^bd_session=; Max-Age=0;/);
    expect((await get(app, '/api/v1/projects', one)).statusCode).toBe(401);
  });

  it('signs out everywhere, this browser too, and keeps sessions of another account', async () => {
    const app = local();
    const one = await browserHeaders(app, host);
    await browserHeaders(app, host);
    db.prepare('INSERT INTO sessions (id, token_hash, created_at, expires_at, account) VALUES (?, ?, ?, ?, ?)').run(
      'other',
      'f'.repeat(64),
      '2026-12-16T09:00:00.000Z',
      '2026-12-16T17:00:00.000Z',
      'user:00000000deadbeef',
    );
    expect((await del(app, '/api/v1/sessions', { ...one, 'x-csrf-token': 'x'.repeat(43) })).statusCode).toBe(403);
    const out = await del(app, '/api/v1/sessions', one);
    expect(out.statusCode).toBe(204);
    expect(String(out.headers['set-cookie'])).toMatch(/^bd_session=; Max-Age=0;/);
    expect((await get(app, '/api/v1/projects', one)).statusCode).toBe(401);
    expect(db.prepare('SELECT id FROM sessions').all()).toEqual([{ id: 'other' }]);
  });
});

describe('browser summary', () => {
  it('names common browsers and systems, and says A browser when it cannot tell', () => {
    expect(browserSummary(firefox)).toBe('Firefox on macOS');
    expect(browserSummary(chrome)).toBe('Chrome on Windows');
    const edge = `${chrome} Edg/131.0.0.0`;
    expect(browserSummary(edge)).toBe('Edge on Windows');
    const safari =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    expect(browserSummary(safari)).toBe('Safari on iOS');
    expect(browserSummary('Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/131.0 Mobile Safari/537.36')).toBe(
      'Chrome on Android',
    );
    expect(browserSummary('Mozilla/5.0 (X11; Linux x86_64)')).toBe('A browser on Linux');
    expect(browserSummary('curl/8.7.1')).toBe('curl');
    expect(browserSummary(undefined)).toBe('A browser');
    expect(browserSummary('x'.repeat(100_000))).toBe('A browser');
    // Only the first 512 characters are read.
    expect(browserSummary(`${' '.repeat(512)}Firefox/133.0`)).toBe('A browser');
  });

  it('stores the summary of the session’s browser, never the header', async () => {
    const app = local();
    await app.inject({
      method: 'POST',
      url: '/api/v1/session',
      headers: {
        host,
        origin: `http://${host}`,
        'sec-fetch-site': 'same-origin',
        'x-beetle-design': 'session',
        'user-agent': firefox,
        'x-real-ip': '127.0.0.1',
      },
      payload: {},
    });
    expect(db.prepare('SELECT account, browser, address FROM sessions').get()).toEqual({
      account: 'local',
      browser: 'Firefox on macOS',
      address: '127.0.0.1',
    });
  });
});
