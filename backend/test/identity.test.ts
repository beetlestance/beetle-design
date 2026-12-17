/* Identities (decision 022): who each credential writes as, the people directory review answers
   carry, the owner's profile from the provider, and the migration to schema 8. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkReviewFile, checkSessionResponse } from '@beetle-design/contracts';
import { migrations } from '../src/adapters/sqlite/migrations.js';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import { accountActor } from '../src/adapters/sqlite/oidc-owner.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { sqliteReviewStore } from '../src/adapters/sqlite/review-store.js';
import { digest } from '../src/adapters/http/session/secrets.js';
import { wire } from '../src/bootstrap/wiring.js';
import { cleanEmail, cleanName, displayName, peopleOf } from '../src/domain/people.js';
import type { Runtime } from '../src/ports/runtime.js';
import { browserHeaders, seedRevision } from './installation.js';
import { network, networkHost, oidc, ownerClaims } from './network.js';

const host = '127.0.0.1:4570';
const sha = 'a'.repeat(64);
const shot = 'light:home-desktop';
const reviewUrl = '/api/v1/projects/sample-app/revisions/latest/review.json';
const ownerActor = accountActor(oidc.issuer.href, 'owner-sub');
let dir: string;
let db: DatabaseSync;
let clock: number;
let ids: number;
let rev: string;
const runtime: Runtime = { now: () => new Date(clock), newId: () => `s${++ids}`, report: () => undefined };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-identity-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  clock = Date.parse('2026-12-16T09:12:00Z');
  ids = 0;
  rev = seedRevision(db, '1.0.0', { dataDir: dir, shots: [{ id: shot, case: 'home', sha256: sha }] });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

type App = { inject: ReturnType<typeof wire>['inject'] };
const comment = (id: string) => ({ id, revision: rev, shot, sha256: sha, text: 'Too tight.', status: 'open' });
async function readReview(app: App, headers: Record<string, string>) {
  const res = await app.inject({ url: reviewUrl, headers });
  const body = checkReviewFile(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return { etag: String(res.headers.etag), file: body.value };
}
async function addComment(app: App, headers: Record<string, string>, id: string) {
  const { etag, file } = await readReview(app, headers);
  const home = file.cases.home ?? { comments: [] };
  const cases = { ...file.cases, home: { ...home, decision: 'changes', comments: [...home.comments, comment(id)] } };
  const res = await app.inject({
    method: 'PUT',
    url: reviewUrl,
    headers: { ...headers, 'if-match': etag },
    payload: { ...file, cases },
  });
  expect(res.statusCode).toBe(200);
  return checkReviewFile(res.json());
}

describe('actors', () => {
  it('writes as user:<id> from a network session, the same id each sign-in, and names the owner', async () => {
    const { app, signIn } = network(db, dir, runtime);
    expect(ownerActor).toMatch(/^user:[0-9a-f]{16}$/);
    const saved = await addComment(app, await signIn(), 'c-1');
    expect(saved.ok && saved.value.cases.home).toMatchObject({ decidedBy: ownerActor, comments: [{ by: ownerActor }] });
    await addComment(app, await signIn(), 'c-2');
    const { file } = await readReview(app, await signIn());
    expect(file.cases.home?.comments.map((c) => c.by)).toEqual([ownerActor, ownerActor]);
    expect(file.people).toEqual({ [ownerActor]: { name: 'Ada Owner', kind: 'owner' } });
    expect(JSON.stringify(file)).not.toContain('owner@example.test');
  });

  it('writes as local from a local session, and the push token as token:push', async () => {
    const app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
    const saved = await addComment(app, await browserHeaders(app, host), 'c-1');
    expect(saved.ok && saved.value.cases.home?.comments[0]?.by).toBe('local');
    expect(saved.ok && saved.value.people).toEqual({ local: { name: 'Owner', kind: 'local' } });
    const token = sqlitePushTokens(db).replace('2026-12-16T09:00:00.000Z');
    const agent = { host, authorization: `Bearer ${token}` };
    const { etag, file } = await readReview(app, agent);
    const fixed = structuredClone(file);
    const first = fixed.cases.home?.comments[0];
    if (first) Object.assign(first, { status: 'fixed', resolution: { revision: rev, note: 'Wider.' } });
    const res = await app.inject({
      method: 'PUT',
      url: reviewUrl,
      headers: { ...agent, 'if-match': etag },
      payload: fixed,
    });
    expect(res.json()).toMatchObject({
      cases: { home: { comments: [{ resolution: { by: 'token:push' } }] } },
      people: { 'token:push': { name: 'Agent (push token)', kind: 'agent' } },
    });
  });

  it('reads stored admin as the owner, and an account that is not the owner as Former account', async () => {
    const review = {
      version: 2,
      product: 'Sample app',
      cases: {
        home: {
          decision: 'approved',
          decidedAt: '2026-12-13T10:00:00.000Z',
          decidedBy: 'admin',
          comments: [{ ...comment('c-1'), at: '2026-12-13T10:00:00.000Z', by: 'user:00000000deadbeef' }],
        },
      },
    };
    expect(await sqliteReviewStore(db).write('sample-app', 0, review as never, '2026-12-13T10:00:00.000Z')).toBe(true);
    const { app, signIn } = network(db, dir, runtime);
    const { file } = await readReview(app, await signIn());
    expect(file.people).toEqual({
      admin: { name: 'Ada Owner', kind: 'owner' },
      'user:00000000deadbeef': { name: 'Former account', kind: 'former' },
    });
    const local = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
    // A local installation whose owner once signed in on the network still names them.
    expect((await readReview(local, await browserHeaders(local, host))).file.people?.admin?.name).toBe('Ada Owner');
  });

  it('never puts more than a name and a kind in the directory', () => {
    const people = peopleOf(['admin', 'local', 'token:push', 'token:ci', 'user:0000000000000000'], {
      actor: 'user:0000000000000001',
      name: null,
    });
    expect(people).toEqual({
      admin: { name: 'Owner', kind: 'owner' },
      local: { name: 'Owner', kind: 'local' },
      'token:ci': { name: 'Agent', kind: 'agent' },
      'token:push': { name: 'Agent (push token)', kind: 'agent' },
      'user:0000000000000000': { name: 'Former account', kind: 'former' },
    });
  });
});

describe('owner profile', () => {
  it('reads the name from name, given and family name, preferred_username, then the email', () => {
    expect(displayName({ name: '  Ada\u0000 Owner\n ' })).toBe('Ada Owner');
    expect(displayName({ name: ' ', given_name: 'Ada', family_name: 'Owner' })).toBe('Ada Owner');
    expect(displayName({ family_name: 'Owner' })).toBe('Owner');
    expect(displayName({ preferred_username: 'ada', email: 'x@example.com' })).toBe('ada');
    expect(displayName({ email: 'ada.owner@example.com' })).toBe('ada.owner');
    expect(displayName({ name: 42 })).toBeUndefined();
    expect(cleanName('é'.repeat(130))).toHaveLength(120);
    expect(cleanName('\u202eAda\u0007')).toBe('Ada');
    expect(cleanName('\u2066 \u0007')).toBeUndefined();
    expect(cleanEmail('ada@example.com')).toBe('ada@example.com');
    expect(cleanEmail('ada @example.com')).toBeUndefined();
    expect(cleanEmail(`${'a'.repeat(250)}@example.com`)).toBeUndefined();
  });

  it('keeps the name and email as the provider says them at each owner sign-in, and no one else’s', async () => {
    const { app, signIn } = network(db, dir, runtime);
    const profile = () => db.prepare('SELECT name, email FROM oidc_owner').get();
    await signIn({ ...ownerClaims, name: undefined, given_name: 'Ada', family_name: 'Lovelace' });
    expect(profile()).toEqual({ name: 'Ada Lovelace', email: 'owner@example.test' });
    await signIn({ ...ownerClaims, name: 'Ada L.', email: 'new@example.test' });
    expect(profile()).toEqual({ name: 'Ada L.', email: 'new@example.test' });
    await signIn({ ...ownerClaims, name: undefined, email: undefined });
    expect(profile()).toEqual({ name: 'Ada L.', email: 'new@example.test' });
    await expect(signIn({ ...ownerClaims, sub: 'someone-else', name: 'Mallory' })).rejects.toThrow(/303/);
    expect(profile()).toEqual({ name: 'Ada L.', email: 'new@example.test' });
    const session = await app.inject({ url: '/api/v1/session', headers: await signIn() });
    expect(checkSessionResponse(session.json()).ok).toBe(true);
    expect(session.json().account).toEqual({
      kind: 'owner',
      name: 'Ada Owner',
      email: 'owner@example.test',
      provider: 'issuer.example.test',
    });
  });
});

describe('schema 8', () => {
  it('migrates from schema 7 keeping sessions and the owner; old sessions are the owner’s', async () => {
    const old = openDatabase(join(dir, 'old.sqlite'));
    for (const [step, sql] of migrations.slice(0, 7).entries()) old.exec(`${sql}; PRAGMA user_version = ${step + 1};`);
    old.prepare("INSERT INTO oidc_owner VALUES (1, ?, 'owner-sub')").run(oidc.issuer.href);
    const token = `bds_${'A'.repeat(43)}`;
    const key = JSON.stringify([oidc.issuer.href, oidc.clientId]);
    old
      .prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)')
      .run('old', digest(JSON.stringify([key, token])), '2026-12-16T08:00:00.000Z', '2026-12-16T16:00:00.000Z');
    expect(migrate(old)).toEqual({ from: 7, to: migrations.length });
    expect(old.prepare('SELECT id, account, role, browser, address FROM sessions').all()).toEqual([
      { id: 'old', account: null, role: 'owner', browser: null, address: null },
    ]);
    expect(old.prepare('SELECT name, email FROM oidc_owner').get()).toEqual({ name: null, email: null });
    db = old;
    rev = seedRevision(db, '1.0.0', { dataDir: dir, shots: [{ id: shot, case: 'home', sha256: sha }] });
    const { app } = network(db, dir, runtime);
    const base = { host: networkHost, origin: 'https://design.example.test', 'sec-fetch-site': 'same-origin' };
    const cookie = `bd_session=${token}`;
    const csrf = (await app.inject({ url: '/api/v1/session', headers: { ...base, cookie } })).json().csrf as string;
    const saved = await addComment(app, { ...base, cookie, 'x-csrf-token': csrf }, 'c-1');
    expect(saved.ok && saved.value.cases.home?.comments[0]?.by).toBe(ownerActor);
    expect(saved.ok && saved.value.people).toEqual({ [ownerActor]: { name: 'Owner', kind: 'owner' } });
  });
});
