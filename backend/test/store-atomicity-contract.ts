/* Each check that guards a write runs inside the store method that writes, so it holds when the
   store is asynchronous (a networked database). Every test holds the writing store call at its
   start, lets a competing request finish meanwhile, then releases it: had the use case checked
   before calling the store, with an await in between, the competing change would go unseen. The
   last group starts competing writes at once, which only a networked store really interleaves.
   Runs against SQLite (store-atomicity.test.ts) and PostgreSQL (postgres-integration.test.ts). */
import Fastify from 'fastify';
import { checkReviewFile } from '@beetle-design/contracts';
import { fsBlobStore } from '../src/adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { sessions } from '../src/adapters/http/session/index.js';
import { pushTokenRoutes } from '../src/adapters/http/push-token-routes.js';
import { memoryState } from '../src/adapters/transient/memory-state.js';
import { createUpload } from '../src/application/create-upload.js';
import type { UploadDeps } from '../src/application/deps.js';
import { removeProject } from '../src/application/remove-project.js';
import { writeReview } from '../src/application/review.js';
import { removeUpload } from '../src/application/upload-activity.js';
import type { DataStores } from '../src/bootstrap/stores.js';
import { etagOf, reviewer } from '../src/domain/review.js';
import type { ReviewFile } from '../src/domain/review.js';
import type { Runtime } from '../src/ports/runtime.js';
import { sampleBundle, sha256 } from './fixture.js';
import { seedStatements, type SeedOptions } from './installation.js';
import { networkHost, networkOrigin, oidc, ownerClaims } from './network.js';

/** A migrated, empty store in a task-owned data folder. */
export interface StoreHarness {
  dir: string;
  stores: DataStores;
  /** Runs one statement written with `?` parameters. */
  exec(sql: string, values?: unknown[]): Promise<void>;
  /** The `n` column of a `SELECT count(*) AS n` statement. */
  count(sql: string): Promise<number>;
}

const now = '2026-12-17T09:00:00.000Z';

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

const listing = (project?: string) => ({
  ...(project === undefined ? {} : { project }),
  files: sampleBundle().files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) })),
});

const reviewFile = (caseId: string): ReviewFile => {
  const file = checkReviewFile({
    version: 2,
    product: 'Sample app',
    cases: { [caseId]: { decision: 'approved', comments: [] } },
  });
  if (!file.ok) throw new Error(file.errors.join('; '));
  return file.value;
};

export function storeAtomicityContract(open: () => Promise<StoreHarness>, close: (h: StoreHarness) => Promise<void>) {
  let h: StoreHarness;
  let ids = 0;
  const runtime: Runtime = { now: () => new Date(now), newId: () => `${++ids}`.padStart(32, '0'), report: () => {} };
  const uploadDeps = (uploads = h.stores.uploads): UploadDeps => ({
    uploads,
    blobs: fsBlobStore(h.dir),
    images: sharpImages(),
    runtime,
    jobs: new Map(),
  });
  const seed = async (label: string, options: SeedOptions = {}) => {
    const { id, rows } = seedStatements(label, options);
    for (const [sql, values] of rows) await h.exec(sql, values);
    return id;
  };
  const oldUpload = async (id: string) => {
    const listed = { path: 'manifest.json', size: 2, sha256: 'b'.repeat(64) };
    await h.stores.uploads.create({
      id,
      state: 'open',
      project: null,
      files: [listed],
      createdAt: '2026-12-15T00:00:00.000Z',
    });
  };

  beforeEach(async () => {
    h = await open();
    ids = 0;
  });
  afterEach(async () => close(h));

  describe('checks inside the store transaction', () => {
    it('removing a project sees an upload opened for it while the removal waited', async () => {
      await seed('r1', { project: 'sample-app' });
      const removal = hold(h.stores.removal, 'remove');
      const deps = { ...uploadDeps(), removal: removal.store };
      const removing = removeProject(deps, 'sample-app');
      await removal.reached;
      expect((await createUpload(deps, listing('sample-app'))).ok).toBe(true);
      removal.release();
      expect(await removing).toMatchObject({ ok: false, failure: { error: 'project_busy' } });
      expect(await h.stores.projects.project('sample-app')).toEqual({ id: 'sample-app', name: 'Sample app' });
    });

    it('expiry keeps an upload marked as being checked while expiry waited', async () => {
      const old = 'e'.repeat(32);
      await oldUpload(old);
      const expiring = hold(h.stores.uploads, 'expire');
      const creating = createUpload(uploadDeps(expiring.store), listing());
      await expiring.reached;
      expect(await h.stores.uploads.markChecking(old)).toBe(true);
      expiring.release();
      expect((await creating).ok).toBe(true);
      expect((await h.stores.uploads.get(old))?.state).toBe('open');
    });

    it('a check cannot start on an upload that expired first, and a cleared mark expires again', async () => {
      const [gone, kept] = ['c'.repeat(32), 'd'.repeat(32)];
      await oldUpload(gone);
      await oldUpload(kept);
      expect(await h.stores.uploads.markChecking(kept)).toBe(true);
      expect(await h.stores.uploads.expire(now)).toEqual([gone]);
      expect(await h.stores.uploads.markChecking(gone)).toBe(false);
      await h.stores.uploads.unmarkChecking(kept);
      expect(await h.stores.uploads.expire(now)).toEqual([kept]);
      expect(await h.stores.uploads.unmarkAll()).toBe(0);
    });

    it('a new upload reports a blob missing when a removal deleted it while the upload was stored', async () => {
      const uploads = h.stores.uploads;
      const gone = 'f'.repeat(32);
      const manifest = listing().files.find((f) => f.path === 'manifest.json');
      if (!manifest) throw new Error('the sample has no manifest');
      await uploads.create({ id: gone, state: 'open', project: null, files: [manifest], createdAt: now });
      await uploads.recordBlob(manifest.sha256, manifest.size, now);
      await uploads.refuse(gone, 'Refused for the test.');
      const creating = hold(uploads, 'create');
      const started = createUpload(uploadDeps(creating.store), listing());
      await creating.reached;
      expect((await removeUpload(uploadDeps(uploads), gone)).ok).toBe(true);
      creating.release();
      const created = await started;
      if (!created.ok) throw new Error(created.failure.message);
      expect(created.value.missing).toContain(manifest.sha256);
    });

    it('a review write from a version another write replaced meanwhile is refused', async () => {
      const rev = await seed('r1', { dataDir: h.dir });
      const reviews = hold(h.stores.reviews, 'write');
      const deps = {
        projects: h.stores.projects,
        reviews: reviews.store,
        blobs: fsBlobStore(h.dir),
        now: () => new Date(now),
        owner: async () => undefined,
      };
      const write = (caseId: string) => {
        const request = { projectId: 'sample-app', revisionId: rev, ifMatch: etagOf(0), file: reviewFile(caseId) };
        return writeReview(deps, { ...request, actor: reviewer('local') });
      };
      const first = write('home');
      await reviews.reached;
      expect(await write('settings')).toMatchObject({ ok: true, value: { version: 1 } });
      reviews.release();
      expect(await first).toMatchObject({ ok: false, failure: { error: 'review_changed' } });
      expect(Object.keys((await h.stores.reviews.read('sample-app'))?.file.cases ?? {})).toEqual(['settings']);
    });

    it('a push token rotation from a version another rotation replaced meanwhile is refused', async () => {
      const tokens = h.stores.tokens;
      expect(await tokens.rotate('none', now)).toBeDefined();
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
      const { viewers, owner } = h.stores;
      await owner.owns(ownerClaims.iss, ownerClaims.sub, true);
      await viewers.add({ id: 'e1', kind: 'email', value: 'lena@example.org', createdAt: now, createdBy: 'x' }, 10);
      const starting = hold(viewers, 'startSession');
      const lena = { iss: oidc.issuer.href, sub: 'lena-sub', email: 'lena@example.org', email_verified: true };
      const login = sessions({
        store: h.stores.sessions,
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
      expect(await h.count("SELECT count(*) AS n FROM sessions WHERE role = 'viewer'")).toBe(0);
      expect(await h.count('SELECT count(*) AS n FROM identities')).toBe(0);
    });
  });

  describe('competing writes started at once', () => {
    it('two review writes from one version: exactly one succeeds', async () => {
      await seed('r1');
      const writes = await Promise.all(
        ['a', 'b', 'c', 'd'].map((c) => h.stores.reviews.write('sample-app', 0, reviewFile(c), now)),
      );
      expect(writes.filter(Boolean)).toHaveLength(1);
      const again = await Promise.all(
        ['e', 'f'].map((c) => h.stores.reviews.write('sample-app', 1, reviewFile(c), now)),
      );
      expect(again.filter(Boolean)).toHaveLength(1);
      expect((await h.stores.reviews.read('sample-app'))?.version).toBe(2);
    });

    it('rotations from one version: exactly one succeeds, and one token is left', async () => {
      const rotations = await Promise.all([1, 2, 3, 4].map(() => h.stores.tokens.rotate('none', now)));
      expect(rotations.filter((r) => r !== undefined)).toHaveLength(1);
      expect(await h.count('SELECT count(*) AS n FROM push_tokens')).toBe(1);
    });

    it('first sign-ins from two accounts: one owner', async () => {
      const claims = await Promise.all(
        ['one', 'two', 'three'].map((sub) => h.stores.owner.owns(oidc.issuer.href, sub, true)),
      );
      expect(claims.filter(Boolean)).toHaveLength(1);
    });

    it('expiry and a check starting at once: the upload is either checked or expired, never both', async () => {
      const old = 'a'.repeat(32);
      await oldUpload(old);
      const [expired, marked] = await Promise.all([h.stores.uploads.expire(now), h.stores.uploads.markChecking(old)]);
      expect(expired.includes(old)).toBe(!marked);
      expect((await h.stores.uploads.get(old))?.state).toBe(marked ? 'open' : 'refused');
    });
  });
}
