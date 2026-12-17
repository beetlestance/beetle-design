/* Each check that guards a write runs inside the store method that writes, so it holds when the
   store is asynchronous (a networked database). Every test holds the writing store call at its
   start, lets a competing request finish meanwhile, then releases it: had the use case checked
   before calling the store, with an await in between, the competing change would go unseen. */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import { checkReviewFile } from '@beetle-design/contracts';
import { fsBlobStore } from '../src/adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { migrate, openDatabase } from '../src/adapters/sqlite/database.js';
import { sqliteOidcOwner } from '../src/adapters/sqlite/oidc-owner.js';
import { sqliteProjectRemoval } from '../src/adapters/sqlite/project-removal.js';
import { sqliteProjectStore } from '../src/adapters/sqlite/project-store.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { sqliteReviewStore } from '../src/adapters/sqlite/review-store.js';
import { sqliteSessionStore } from '../src/adapters/sqlite/session-store.js';
import { sqliteUploadStore } from '../src/adapters/sqlite/upload-store.js';
import { sqliteViewerStore } from '../src/adapters/sqlite/viewer-store.js';
import { sessions } from '../src/adapters/http/session/index.js';
import { pushTokenRoutes } from '../src/adapters/http/push-token-routes.js';
import { createUpload } from '../src/application/create-upload.js';
import type { UploadDeps } from '../src/application/deps.js';
import { removeProject } from '../src/application/remove-project.js';
import { writeReview } from '../src/application/review.js';
import { removeUpload } from '../src/application/upload-activity.js';
import { etagOf, reviewer } from '../src/domain/review.js';
import type { Runtime } from '../src/ports/runtime.js';
import { sampleBundle, sha256 } from './fixture.js';
import { seedRevision } from './installation.js';
import { networkHost, networkOrigin, oidc, ownerClaims } from './network.js';
import { memoryState } from '../src/adapters/transient/memory-state.js';

let dir: string;
let db: DatabaseSync;
const now = '2026-12-17T09:00:00.000Z';
let ids = 0;
const runtime: Runtime = { now: () => new Date(now), newId: () => `${++ids}`.padStart(32, '0'), report: () => {} };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-atomic-'));
  for (const folder of ['backend', 'blobs', 'staging']) mkdirSync(join(dir, folder));
  db = openDatabase(join(dir, 'backend', 'design.sqlite'));
  migrate(db);
  ids = 0;
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Holds the first call of `store[method]` until released; `reached` settles when it is made. */
function hold<T extends object, K extends keyof T>(store: T, method: K) {
  const real = store[method] as (...args: unknown[]) => Promise<unknown>;
  let reach = () => {};
  let release = () => {};
  const reached = new Promise<void>((resolve) => (reach = resolve));
  const released = new Promise<void>((resolve) => (release = resolve));
  let first = true;
  const held = async (...args: unknown[]) => {
    if (first) {
      first = false;
      reach();
      await released;
    }
    return real(...args);
  };
  return { store: { ...store, [method]: held } as T, reached, release };
}

const uploadDeps = (uploads = sqliteUploadStore(db)): UploadDeps => ({
  uploads,
  blobs: fsBlobStore(dir),
  images: sharpImages(),
  runtime,
  jobs: new Map(),
});

const listing = (project?: string) => ({
  ...(project === undefined ? {} : { project }),
  files: sampleBundle().files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) })),
});

describe('checks inside the store transaction', () => {
  it('removing a project sees an upload opened for it while the removal waited', async () => {
    seedRevision(db, 'r1', { project: 'sample-app' });
    const removal = hold(sqliteProjectRemoval(db), 'remove');
    const deps = { ...uploadDeps(), removal: removal.store };
    const removing = removeProject(deps, 'sample-app');
    await removal.reached;
    expect((await createUpload(deps, listing('sample-app'))).ok).toBe(true);
    removal.release();
    expect(await removing).toMatchObject({ ok: false, failure: { error: 'project_busy' } });
    expect(await sqliteProjectStore(db).project('sample-app')).toEqual({ id: 'sample-app', name: 'Sample app' });
  });

  it('expiry keeps an upload whose check started while expiry waited', async () => {
    const uploads = sqliteUploadStore(db);
    const old = 'e'.repeat(32);
    const listed = { path: 'manifest.json', size: 2, sha256: 'b'.repeat(64) };
    await uploads.create({
      id: old,
      state: 'open',
      project: null,
      files: [listed],
      createdAt: '2026-12-15T00:00:00.000Z',
    });
    const expiring = hold(uploads, 'expire');
    const deps = uploadDeps(expiring.store);
    const creating = createUpload(deps, listing());
    await expiring.reached;
    deps.jobs.set(old, { checked: 0, total: 1 });
    expiring.release();
    expect((await creating).ok).toBe(true);
    expect((await uploads.get(old))?.state).toBe('open');
  });

  it('a new upload reports a blob missing when a removal deleted it while the upload was stored', async () => {
    const uploads = sqliteUploadStore(db);
    const gone = 'f'.repeat(32);
    const manifest = listing().files.find((f) => f.path === 'manifest.json');
    if (!manifest) throw new Error('the sample has no manifest');
    await uploads.create({ id: gone, state: 'open', project: null, files: [manifest], createdAt: now });
    await uploads.recordBlob(manifest.sha256, manifest.size, now);
    await uploads.refuse(gone, 'Refused for the test.');
    const creating = hold(uploads, 'create');
    const deps = uploadDeps(creating.store);
    const started = createUpload(deps, listing());
    await creating.reached;
    expect((await removeUpload(uploadDeps(uploads), gone)).ok).toBe(true);
    creating.release();
    const created = await started;
    if (!created.ok) throw new Error(created.failure.message);
    expect(created.value.missing).toContain(manifest.sha256);
  });

  it('a review write from a version another write replaced meanwhile is refused', async () => {
    const rev = seedRevision(db, 'r1', { dataDir: dir });
    const reviews = hold(sqliteReviewStore(db), 'write');
    const deps = {
      projects: sqliteProjectStore(db),
      reviews: reviews.store,
      blobs: fsBlobStore(dir),
      now: () => new Date(now),
      owner: async () => undefined,
    };
    const write = (caseId: string) => {
      const cases = { [caseId]: { decision: 'approved', comments: [] } };
      const file = checkReviewFile({ version: 2, product: 'Sample app', cases });
      if (!file.ok) throw new Error(file.errors.join('; '));
      const request = { projectId: 'sample-app', revisionId: rev, ifMatch: etagOf(0), file: file.value };
      return writeReview(deps, { ...request, actor: reviewer('local') });
    };
    const first = write('home');
    await reviews.reached;
    expect(await write('settings')).toMatchObject({ ok: true, value: { version: 1 } });
    reviews.release();
    expect(await first).toMatchObject({ ok: false, failure: { error: 'review_changed' } });
    expect(Object.keys((await sqliteReviewStore(db).read('sample-app'))?.file.cases ?? {})).toEqual(['settings']);
  });

  it('a push token rotation from a version another rotation replaced meanwhile is refused', async () => {
    const tokens = sqlitePushTokens(db);
    tokens.replace(now);
    const etag = `"${await tokens.version()}"`;
    const rotating = hold(tokens, 'rotate');
    const app = Fastify();
    pushTokenRoutes(app, rotating.store, () => new Date(now));
    const put = () => app.inject({ method: 'PUT', url: '/api/v1/push-token', headers: { 'if-match': etag } });
    const first = put();
    await rotating.reached;
    expect((await put()).statusCode).toBe(200);
    rotating.release();
    expect((await first).statusCode).toBe(412);
  });
});

describe('a Viewer signing in while their entry is removed', () => {
  it('gets no session', async () => {
    const viewers = sqliteViewerStore(db);
    const owner = sqliteOidcOwner(db);
    await owner.owns(ownerClaims.iss, ownerClaims.sub, true);
    await viewers.add({ id: 'e1', kind: 'email', value: 'lena@example.org', createdAt: now, createdBy: 'x' }, 10);
    const starting = hold(viewers, 'startSession');
    const lena = { iss: oidc.issuer.href, sub: 'lena-sub', email: 'lena@example.org', email_verified: true };
    const login = sessions({
      store: sqliteSessionStore(db),
      origin: new URL(networkOrigin),
      access: 'network',
      now: () => new Date(now),
      newId: runtime.newId,
      owner: owner.owner,
      viewers: starting.store,
      transient: memoryState(() => Date.parse(now)),
      oidc: {
        client: {
          authorize: async (_c, checks) => new URL(`https://issuer.test/?state=${checks.state}`),
          identify: async () => lena,
        },
        ownerEmail: oidc.ownerEmail,
        provider: oidc.issuer.host,
        sessionKey: 'test',
        owns: owner.owns,
        owned: owner.owned,
        rememberOwner: owner.remember,
      },
    });
    const app = Fastify();
    app.register(async (scope) => login.routes(scope));
    const base = { host: networkHost };
    const start = await app.inject({ url: '/api/v1/auth/oidc/start', headers: base });
    const cookie = String(start.headers['set-cookie']).split(';')[0] ?? '';
    const state = new URL(String(start.headers.location)).searchParams.get('state') ?? '';
    const signingIn = app.inject({
      url: `/api/v1/auth/oidc/callback?code=x&state=${state}`,
      headers: { ...base, cookie },
    });
    await starting.reached;
    expect(await viewers.remove('e1', now)).toEqual({ sessionsEnded: 0 });
    starting.release();
    const done = await signingIn;
    expect(new URL(String(done.headers.location)).searchParams.get('sign_in')).toBe('not_allowed');
    expect(db.prepare("SELECT count(*) AS n FROM sessions WHERE role = 'viewer'").get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT count(*) AS n FROM identities').get()).toEqual({ n: 0 });
  });
});
