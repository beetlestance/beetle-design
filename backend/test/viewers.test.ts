/* Viewers (decision 022, stage 2): the owner's allow-list, signing in as a Viewer, what a Viewer
   sees of themselves and of others, and removal ending the sessions an entry no longer admits. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  checkErrorResponse,
  checkSessionResponse,
  checkViewerEntry,
  checkViewerRemovalResponse,
  checkViewersResponse,
} from '@beetle-design/contracts';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import { accountActor } from '../src/adapters/sqlite/oidc-owner.js';
import type { Identity } from '../src/adapters/http/session/oidc-client.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders } from './installation.js';
import { network, networkOrigin, oidc } from './network.js';

let dir: string;
let db: DatabaseSync;
let clock: number;
let ids: number;
const runtime: Runtime = { now: () => new Date(clock), newId: () => `v${++ids}`, report: () => undefined };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-viewers-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  clock = Date.parse('2026-12-17T09:12:00Z');
  ids = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const person = (sub: string, email: string, more: Partial<Identity> = {}): Identity => ({
  iss: oidc.issuer.href,
  sub,
  email,
  email_verified: true,
  name: `Person ${sub}`,
  ...more,
});
const lena = person('lena-sub', 'lena@example.org', { name: 'Lena K.' });
const maria = person('maria-sub', 'Maria@Example.COM', { name: 'Maria K.' });

type Net = ReturnType<typeof network>;
type Headers = Record<string, string>;

async function setUp() {
  const net = network(db, dir, runtime);
  const owner = await net.signIn();
  return { net, owner };
}
const add = (net: Net, headers: Headers, entry: unknown) =>
  net.app.inject({ method: 'POST', url: '/api/v1/viewers', headers, payload: { entry } });
const list = async (net: Net, headers: Headers) => {
  const body = checkViewersResponse((await net.app.inject({ url: '/api/v1/viewers', headers })).json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return body.value;
};
const remove = (net: Net, headers: Headers, id: string) =>
  net.app.inject({ method: 'DELETE', url: `/api/v1/viewers/${id}`, headers });
const session = (net: Net, headers: Headers) => net.app.inject({ url: '/api/v1/session', headers });
const refusal = (location: string) => Object.fromEntries(new URL(location).searchParams);

describe('the allow-list', () => {
  it('adds, lists and removes entries, normalised, for the owner only', async () => {
    const { net, owner } = await setUp();
    const added = await add(net, owner, '  Lena@Example.ORG ');
    expect(added.statusCode).toBe(201);
    expect(checkViewerEntry(added.json()).ok).toBe(true);
    expect(added.json()).toMatchObject({ kind: 'email', value: 'lena@example.org', people: [], sessions: 0 });
    expect((await add(net, owner, '@Example.com')).json()).toMatchObject({ kind: 'domain', value: 'example.com' });
    const all = await list(net, owner);
    expect(all.access).toBe('network');
    expect(all.entries.map((e) => [e.kind, e.value])).toEqual([
      ['email', 'lena@example.org'],
      ['domain', 'example.com'],
    ]);
    const stored = db.prepare('SELECT created_by AS by FROM viewer_entries').all();
    expect(stored).toEqual([
      { by: accountActor(oidc.issuer.href, 'owner-sub') },
      { by: accountActor(oidc.issuer.href, 'owner-sub') },
    ]);
    const removed = await remove(net, owner, all.entries[0]?.id ?? '');
    expect(checkViewerRemovalResponse(removed.json()).ok).toBe(true);
    expect(removed.json()).toEqual({ sessionsEnded: 0 });
    expect((await remove(net, owner, all.entries[0]?.id ?? '')).json()).toMatchObject({
      error: 'viewer_entry_not_found',
    });
    expect((await remove(net, owner, 'bad id')).statusCode).toBe(400);
  });

  it('refuses wildcards, non-entries, the owner, duplicates and writes without CSRF', async () => {
    const { net, owner } = await setUp();
    const refused = async (entry: unknown) => {
      const res = await add(net, owner, entry);
      expect(res.statusCode).toBe(400);
      expect(checkErrorResponse(res.json()).ok).toBe(true);
      return res.json() as { error: string; reason?: string };
    };
    expect(await refused('@*.example.com')).toMatchObject({ error: 'invalid_viewer_entry', reason: 'wildcard' });
    expect(await refused('example.com')).toMatchObject({ error: 'invalid_viewer_entry', reason: 'format' });
    expect(await refused('OWNER@example.test')).toMatchObject({ error: 'invalid_viewer_entry', reason: 'owner' });
    expect(await refused(42)).toMatchObject({ error: 'invalid_request' });
    expect(await refused('x'.repeat(301))).toMatchObject({ error: 'invalid_request' });
    // A domain entry may include the owner's domain; the owner stays the owner.
    expect((await add(net, owner, '@example.test')).statusCode).toBe(201);
    await add(net, owner, 'lena@example.org');
    expect((await add(net, owner, 'LENA@example.org')).json()).toMatchObject({ error: 'viewer_entry_exists' });
    const noCsrf = { ...owner };
    delete noCsrf['x-csrf-token'];
    expect((await add(net, noCsrf, 'tom@example.org')).json()).toMatchObject({ error: 'csrf_invalid' });
    expect((await list(net, owner)).entries).toHaveLength(2);
  });

  it('keeps at most 1,000 entries', async () => {
    const { net, owner } = await setUp();
    const insert = db.prepare("INSERT INTO viewer_entries VALUES (?, 'email', ?, '2026-12-17T09:00:00Z', 'x')");
    for (let i = 0; i < 1000; i++) insert.run(`e${i}`, `p${i}@example.org`);
    expect((await add(net, owner, 'one-more@example.org')).json()).toMatchObject({ error: 'viewer_entries_full' });
  });

  it('is network only: a local installation lists nobody and refuses entries', async () => {
    const host = '127.0.0.1:4570';
    const app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
    const headers = await browserHeaders(app, host);
    expect((await app.inject({ url: '/api/v1/viewers', headers })).json()).toEqual({
      access: 'local',
      limit: 1000,
      entries: [],
    });
    const res = await app.inject({ method: 'POST', url: '/api/v1/viewers', headers, payload: { entry: '@x.org' } });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'viewers_need_network' });
  });
});

describe('signing in as a Viewer', () => {
  it('admits verified emails an entry matches, as Viewers with their own name and email', async () => {
    const { net, owner } = await setUp();
    await add(net, owner, 'lena@example.org');
    await add(net, owner, '@example.com');
    const asLena = await net.signIn(lena);
    const read = checkSessionResponse((await session(net, asLena)).json());
    expect(read.ok && read.value).toMatchObject({
      role: 'viewer',
      account: { kind: 'viewer', name: 'Lena K.', email: 'lena@example.org', provider: 'issuer.example.test' },
    });
    const asMaria = await net.signIn(maria);
    expect((await session(net, asMaria)).json()).toMatchObject({ role: 'viewer', account: { name: 'Maria K.' } });
    expect((await session(net, owner)).json()).toMatchObject({ role: 'owner', account: { kind: 'owner' } });
    const entries = (await list(net, owner)).entries;
    expect(entries[1]?.people).toEqual([
      { name: 'Maria K.', email: 'Maria@Example.COM', signedInAt: '2026-12-17T09:12:00.000Z', sessions: 1 },
    ]);
    expect(entries.map((e) => [e.sessions, e.sessionsEnding])).toEqual([
      [1, 1],
      [1, 1],
    ]);
  });

  it('refuses subdomains, look-alikes, unverified and unknown accounts, and stores nothing for them', async () => {
    const { net, owner } = await setUp();
    await add(net, owner, '@example.com');
    const before = db.prepare('SELECT count(*) AS n FROM sessions').get();
    const tries: [Identity, string][] = [
      [person('a', 'a@eu.example.com'), 'not_allowed'],
      [person('b', 'b@example.community'), 'not_allowed'],
      [person('c', 'c@example.org'), 'not_allowed'],
      [person('d', 'd@example.com', { email_verified: false }), 'email_unverified'],
      [person('e', 'e@example.com', { email_verified: undefined }), 'email_unverified'],
      [person('f', 'f@example.com', { email_verified: 'true' }), 'email_unverified'],
    ];
    for (const [claims, reason] of tries) {
      const { location, cookies } = await net.attempt(claims);
      expect(refusal(location), String(claims.email)).toEqual({ sign_in: reason });
      expect(location).not.toContain('example.com');
      expect(cookies.some((c) => c.startsWith('bd_session='))).toBe(false);
    }
    expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual(before);
    expect(db.prepare('SELECT count(*) AS n FROM identities').get()).toEqual({ n: 0 });
  });

  it('lets only the owner in before there is an owner', async () => {
    const net = network(db, dir, runtime);
    db.prepare("INSERT INTO viewer_entries VALUES ('e1', 'domain', 'example.com', '2026-12-17T09:00:00Z', 'x')").run();
    expect(refusal((await net.attempt(maria)).location)).toEqual({ sign_in: 'not_allowed' });
    const unverified = { ...person('o', oidc.ownerEmail), email_verified: false };
    expect(refusal((await net.attempt(unverified)).location)).toEqual({ sign_in: 'email_unverified' });
    await net.signIn();
    expect((await net.attempt(maria)).location).toBe(`${networkOrigin}/`);
  });

  it('keeps the owner the owner when a domain entry also matches the owner’s email', async () => {
    const { net, owner } = await setUp();
    await add(net, owner, '@example.test');
    const again = await net.signIn();
    expect((await session(net, again)).json()).toMatchObject({ role: 'owner' });
    expect((await net.app.inject({ url: '/api/v1/installation', headers: again })).statusCode).toBe(200);
  });
});

describe('privacy', () => {
  it('never shows a Viewer anyone else’s email', async () => {
    const { net, owner } = await setUp();
    await add(net, owner, '@example.com');
    await add(net, owner, 'lena@example.org');
    await net.signIn(maria);
    const asLena = await net.signIn(lena);
    const urls = ['/api/v1/session', '/api/v1/viewers', '/api/v1/installation', '/api/v1/sessions', '/api/v1/projects'];
    for (const url of urls) {
      const body = (await net.app.inject({ url, headers: asLena })).body;
      expect(body, url).not.toMatch(/maria|owner@example\.test|example\.com/i);
    }
  });
});

describe('removing an entry', () => {
  it('ends, in the same request, the Viewer sessions no other entry admits', async () => {
    const { net, owner } = await setUp();
    await add(net, owner, '@example.com');
    await add(net, owner, 'tom@example.com');
    const asMaria = await net.signIn(maria);
    const asMariaAgain = await net.signIn(maria);
    const asTom = await net.signIn(person('tom-sub', 'tom@example.com'));
    const domain = (await list(net, owner)).entries[0];
    expect(domain).toMatchObject({ value: 'example.com', sessions: 3, sessionsEnding: 2 });
    const removed = await remove(net, owner, domain?.id ?? '');
    expect(removed.json()).toEqual({ sessionsEnded: 2 });
    for (const headers of [asMaria, asMariaAgain]) {
      const res = await session(net, headers);
      expect(res.statusCode).toBe(401);
      expect(res.json()).toMatchObject({ error: 'session_ended' });
    }
    expect((await session(net, asTom)).json()).toMatchObject({ role: 'viewer' });
    expect((await session(net, owner)).json()).toMatchObject({ role: 'owner' });
    expect(refusal((await net.attempt(maria)).location)).toEqual({ sign_in: 'not_allowed' });
  });

  it('checks a changed email again at the next sign-in', async () => {
    const { net, owner } = await setUp();
    await add(net, owner, 'lena@example.org');
    await net.signIn(lena);
    const moved = { ...lena, email: 'lena@elsewhere.example' };
    expect(refusal((await net.attempt(moved)).location)).toEqual({ sign_in: 'not_allowed' });
    const stored = db.prepare('SELECT email FROM identities').all();
    expect(stored).toEqual([{ email: 'lena@example.org' }]);
  });
});
