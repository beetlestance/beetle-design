/* Sign-in through the HTTP routes with transient state in Redis (a double here, a real server in
   redis-integration.test.ts), and what browsers get while that Redis is not answering. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { redisState } from '../src/adapters/transient/redis-state.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Runtime } from '../src/ports/runtime.js';
import { network, networkHost, networkOrigin } from './network.js';
import { redisDouble, type RedisDouble } from './redis-double.js';

let dir: string;
let db: DatabaseSync;
let redis: RedisDouble;
let ids = 0;
const runtime: Runtime = { now: () => new Date(), newId: () => `id${++ids}`, report: () => undefined };
const settings = { url: new URL('redis://127.0.0.1:6379'), prefix: 'bd-http' };
const transient = () => redisState({ connection: redis, settings, now: Date.now });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-transient-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  redis = redisDouble();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const base = { host: networkHost, origin: networkOrigin, 'sec-fetch-site': 'same-origin' };

const unavailable = (answer: { statusCode: number; headers: Record<string, unknown>; json(): unknown }) => {
  expect(answer.statusCode).toBe(503);
  expect(answer.headers['retry-after']).toBe('30');
  expect(answer.json()).toEqual({
    error: 'state_unavailable',
    message: 'Sign-in is unavailable because the installation’s Redis is not answering. Try again in a minute.',
  });
};

describe('sign-in with transient state in Redis', () => {
  it('signs in, keeps no login once used, and counts starts per address', async () => {
    const { app, signIn } = network(db, dir, runtime, transient());
    const headers = await signIn();
    expect((await app.inject({ url: '/api/v1/projects', headers })).statusCode).toBe(200);
    expect(redis.keys().filter((key) => key.startsWith('bd-http:login:'))).toEqual([]);
    expect(redis.keys()).toContain('bd-http:rate:session-start:127.0.0.1');
  });

  it('answers 503 for sign-in while Redis is down, keeps signed-in browsers working, and recovers', async () => {
    const { app, signIn } = network(db, dir, runtime, transient());
    const signedIn = await signIn();
    const started = await app.inject({ url: '/api/v1/auth/oidc/start', headers: base });
    const login = String(started.headers['set-cookie']).split(';')[0] ?? '';
    const state = new URL(String(started.headers.location)).searchParams.get('state') ?? '';
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    redis.down = true;
    unavailable(await app.inject({ url: '/api/v1/auth/oidc/start', headers: base }));
    const callback = `/api/v1/auth/oidc/callback?code=fixture&state=${state}`;
    unavailable(await app.inject({ url: callback, headers: { ...base, cookie: login } }));
    expect((await app.inject({ url: '/api/v1/projects', headers: signedIn })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/v1/session', headers: signedIn })).statusCode).toBe(200);
    expect(errors.mock.calls.flat().join('\n')).toMatch(/Redis is not answering \(ClientOfflineError\)/);
    errors.mockRestore();
    redis.down = false;
    const finished = await app.inject({ url: callback, headers: { ...base, cookie: login } });
    expect(finished.statusCode).toBe(302);
    expect(String(finished.headers['set-cookie'])).toMatch(/bd_session=bds_/);
  });

  it('answers 503 for a local session exchange while Redis is down', async () => {
    const host = '127.0.0.1:4570';
    const app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime, transient: transient() });
    const exchange = {
      host,
      origin: `http://${host}`,
      'sec-fetch-site': 'same-origin',
      'x-beetle-design': 'session',
    };
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    redis.down = true;
    unavailable(await app.inject({ method: 'POST', url: '/api/v1/session', headers: exchange, payload: {} }));
    errors.mockRestore();
    redis.down = false;
    expect(
      (await app.inject({ method: 'POST', url: '/api/v1/session', headers: exchange, payload: {} })).statusCode,
    ).toBe(201);
  });
});
