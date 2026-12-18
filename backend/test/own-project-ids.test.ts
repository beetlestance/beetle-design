/* The installation's own project ids (the sample's `_sample`): read, review, compare, export and
   removal routes accept a leading `_`; pushes and imports keep the pushed-id pattern and refuse it. */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { startBundle } from '../src/application/install-bundle.js';
import { runSample } from '../src/bootstrap/sample.js';
import { projectIdFrom } from '../src/domain/bundle.js';
import { isOwnProjectId } from '../src/domain/project.js';
import { sampleBundle, sha256 } from './fixture.js';
import { browserHeaders, testInstallation } from './installation.js';

const host = '127.0.0.1:4570';
const shipped = join(import.meta.dirname, '..', 'sample');
let dir: string;
let installation: ReturnType<typeof testInstallation>;
let db: DatabaseSync;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-own-ids-'));
  for (const folder of ['backend', 'blobs', 'staging']) mkdirSync(join(dir, folder));
  installation = testInstallation(dir, [host]);
  db = installation.db;
  expect(await runSample({ db, dataDir: dir, sampleDir: shipped })).toMatchObject({ kind: 'installed' });
}, 30_000);
afterEach(async () => {
  await installation.app.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const listing = sampleBundle().files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));

describe('the installation’s own project ids', () => {
  it('read, review, compare, export and removal routes accept _sample', async () => {
    const { app } = installation;
    const browser = await browserHeaders(app, host);
    const get = (url: string) => app.inject({ url, headers: browser });
    const opened = await get('/api/v1/projects/_sample/revisions/latest');
    expect(opened.statusCode).toBe(200);
    const id = (opened.json() as { revision: { id: string } }).revision.id;
    for (const url of [
      '/api/v1/projects/_sample/revisions/latest/review.json',
      '/api/v1/projects/_sample/revisions?limit=5',
      `/api/v1/projects/_sample/compare?before=${id}&after=${id}`,
    ])
      expect([url, (await get(url)).statusCode]).toEqual([url, 200]);
    const agent = { host, authorization: `Bearer ${installation.token}` };
    const asAgent = await app.inject({ url: '/api/v1/projects/_sample/revisions/latest/review.json', headers: agent });
    expect(asAgent.statusCode).toBe(200);
    const removed = await app.inject({ method: 'DELETE', url: '/api/v1/projects/_sample', headers: browser });
    expect(removed.statusCode).toBe(204);
  }, 30_000);

  it('a route refuses an id that is not one: two underscores, or only one', async () => {
    const browser = await browserHeaders(installation.app, host);
    for (const project of ['__sample', '_', '_-x']) {
      const res = await installation.app.inject({
        url: `/api/v1/projects/${project}/revisions/latest`,
        headers: browser,
      });
      expect([project, res.statusCode]).toEqual([project, 400]);
    }
  });

  it('a push to _sample is refused as an invalid project id, and nothing changes', async () => {
    const res = await installation.app.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      headers: { host, authorization: `Bearer ${installation.token}` },
      payload: { project: '_sample', files: listing },
    });
    expect([res.statusCode, res.json().error]).toEqual([400, 'invalid_request']);
    expect(db.prepare("SELECT COUNT(*) AS n FROM revisions WHERE project_id = '_sample'").get()).toEqual({ n: 1 });
  });

  it('an import to _sample is refused', async () => {
    const res = await installation.app.inject({
      method: 'POST',
      url: '/api/v1/imports/bundle?project=_sample',
      headers: { host, authorization: `Bearer ${installation.token}`, 'content-type': 'application/zip' },
      payload: Buffer.from('PK'),
    });
    expect([res.statusCode, res.json().error]).toEqual([400, 'invalid_request']);
    expect(res.json().message).toContain('project must be');
  });

  it('the bundle installer takes an id of the installation’s own only as one, never as a pushed id', async () => {
    const deps = {
      uploads: { create: () => Promise.reject(new Error('not reached')) },
    } as unknown as Parameters<typeof startBundle>[0];
    const files = sampleBundle().files.map((f) => ({
      path: f.path,
      size: f.bytes.length,
      sha256: sha256(f.bytes),
      read: async () => f.bytes,
    }));
    expect((await startBundle(deps, files, '_sample')).outcome).toMatchObject({
      ok: false,
      failure: { error: 'bundle_refused', message: expect.stringContaining('invalid') },
    });
    expect((await startBundle(deps, files, { own: 'sample' })).outcome).toMatchObject({
      ok: false,
      failure: { message: 'sample is not an installation id.' },
    });
  });

  it('a product name never yields an id with a leading underscore', () => {
    for (const name of ['_sample', '__x__', 'Sample: Mossy', '_', '  _Lead', 'é_é'])
      expect([name, projectIdFrom(name).startsWith('_')]).toEqual([name, false]);
    expect(isOwnProjectId('_sample')).toBe(true);
    for (const id of ['sample', '__sample', '_', '_-x']) expect([id, isOwnProjectId(id)]).toEqual([id, false]);
  });
});
