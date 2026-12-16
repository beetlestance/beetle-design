/* Read only by role on every route (decision 022, stage 2). The table in route-access.ts is the
   only declaration: every entry must be a registered route, a registered route without one fails at
   startup, and a Viewer session is refused with 403 forbidden_role by every route that does not
   admit Viewers, whatever it sends. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import Fastify, { type HTTPMethods } from 'fastify';
import { requireDeclaredAccess, routeAccess } from '../src/adapters/http/route-access.js';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import type { Runtime } from '../src/ports/runtime.js';
import { seedRevision } from './installation.js';
import { network, oidc } from './network.js';

let dir: string;
let db: DatabaseSync;
let ids = 0;
let clock = Date.parse('2026-12-17T09:12:00Z');
const runtime: Runtime = { now: () => new Date(clock), newId: () => `r${++ids}`, report: () => undefined };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-route-access-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  seedRevision(db, '1.0.0', {
    dataDir: dir,
    shots: [{ id: 'light:home-desktop', case: 'home', sha256: 'a'.repeat(64) }],
  });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const viewer = {
  iss: oidc.issuer.href,
  sub: 'viewer-sub',
  email: 'lena@example.org',
  email_verified: true,
  name: 'Lena K.',
};

/** A concrete URL for a route pattern. */
const sample: Record<string, string> = {
  project: 'sample-app',
  revision: 'latest',
  sha256: 'a'.repeat(64),
  upload: 'b'.repeat(32),
  id: 'missing',
  format: 'beetle-lab',
};
const concrete = (pattern: string) => pattern.replace(/:(\w+)/g, (_m, name: string) => sample[name] ?? 'x');
const declared = Object.entries(routeAccess).map(([key, access]) => {
  const [method = '', url = ''] = key.split(' ');
  return { method: method as HTTPMethods, url, access };
});

async function signedIn() {
  const net = network(db, dir, runtime);
  const owner = await net.signIn();
  const added = await net.app.inject({
    method: 'POST',
    url: '/api/v1/viewers',
    headers: owner,
    payload: { entry: viewer.email },
  });
  expect(added.statusCode).toBe(201);
  return { net, owner };
}

describe('route access', () => {
  it('declares exactly the routes the server registers', async () => {
    const { net } = await signedIn();
    await net.app.ready();
    for (const { method, url } of declared) expect(net.app.hasRoute({ method, url }), `${method} ${url}`).toBe(true);
    expect(declared.length).toBeGreaterThan(30);
  });

  it('fails at startup on a route that declares no roles', async () => {
    const app = Fastify();
    requireDeclaredAccess(app);
    const register = async () => {
      app.get('/api/v1/undeclared', async () => ({}));
      await app.ready();
    };
    await expect(register()).rejects.toThrow(/GET \/api\/v1\/undeclared declares no roles/);
    await app.close();
  });

  it('refuses a Viewer every route that does not admit Viewers, and only those', async () => {
    const { net } = await signedIn();
    const refused: string[] = [];
    const admitted: string[] = [];
    for (const { method, url, access } of declared) {
      if (access === 'public') continue;
      // A fresh Viewer session each time: one of these routes signs the session out. A minute
      // apart, as sign-in starts are limited to ten a minute.
      clock += 61_000;
      const headers = await net.signIn(viewer);
      const res = await net.app.inject({
        method,
        url: concrete(url),
        headers: { ...headers, 'content-type': 'application/json', 'if-match': '"1"' },
        ...(method === 'GET' || method === 'DELETE' ? {} : { payload: '{}' }),
      });
      const forbidden = res.statusCode === 403 && (res.json() as { error: string }).error === 'forbidden_role';
      (forbidden ? refused : admitted).push(`${method} ${url}`);
      expect(forbidden, `${method} ${url} answered ${res.statusCode} ${res.body}`).toBe(!access.includes('viewer'));
    }
    expect(refused).toEqual(expect.arrayContaining(['DELETE /api/v1/projects/:project', 'POST /api/v1/viewers']));
    expect(admitted).toEqual(
      expect.arrayContaining(['GET /api/v1/projects', 'POST /api/v1/projects/:project/comment-export']),
    );
  });

  it('refuses a Viewer’s writes even without CSRF, and lets the owner through every route', async () => {
    const { net, owner } = await signedIn();
    const headers = await net.signIn(viewer);
    const plain = { ...headers };
    delete plain['x-csrf-token'];
    const write = await net.app.inject({
      method: 'PUT',
      url: '/api/v1/projects/sample-app/revisions/latest/review.json',
      headers: plain,
      payload: {},
    });
    expect(write.json()).toMatchObject({ error: 'forbidden_role' });
    for (const { method, url, access } of declared) {
      if (access === 'public' || (method === 'DELETE' && url.startsWith('/api/v1/session'))) continue;
      const res = await net.app.inject({ method, url: concrete(url), headers: owner });
      expect(res.statusCode === 403 && res.body.includes('forbidden_role'), `${method} ${url}`).toBe(false);
    }
  });
});
