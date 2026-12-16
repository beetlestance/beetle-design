import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  checkChangedRegionsResponse,
  checkComparisonResponse,
  checkErrorResponse,
  checkRevisionListResponse,
  checkUploadResponse,
} from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import { systemRuntime } from '../src/bootstrap/runtime.js';
import type { Runtime } from '../src/ports/runtime.js';
import { png, sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, untilSettled } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let db: DatabaseSync;
let token: string;
let app: ReturnType<typeof wire>;
let clock: number;
const runtime: Runtime = { ...systemRuntime, now: () => new Date(clock), report: () => undefined };

beforeEach(() => {
  clock = Date.parse('2026-12-16T10:00:00Z');
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-compare-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], runtime });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A bundle for `product`; `shade` changes its images. Returns the published revision id. */
async function publish(product: string, revision: string, shade = 0, edit?: (m: Record<string, unknown>) => void) {
  const { manifest, files } = sampleBundle(revision, shade);
  (manifest.product as { name: string }).name = product;
  edit?.(manifest);
  const all = [{ path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest)) }, ...files.slice(1)];
  return push(all);
}

async function push(files: FixtureFile[]): Promise<string> {
  clock += 60_000;
  const headers = { host, authorization: `Bearer ${token}` };
  const listing = files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));
  const res = await app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: { files: listing } });
  const started = checkUploadResponse(res.json());
  if (!started.ok) throw new Error(started.errors.join());
  for (const sha of started.value.missing) {
    const file = files.find((f) => sha256(f.bytes) === sha) as FixtureFile;
    await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${started.value.id}/blobs/${sha}?offset=0`,
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      payload: file.bytes,
    });
  }
  await app.inject({ method: 'POST', url: `/api/v1/uploads/${started.value.id}/seal`, headers });
  const sealed = await untilSettled(app, started.value.id, headers);
  if (!sealed.revision) throw new Error(`not published: ${JSON.stringify(sealed)}`);
  return sealed.revision.id;
}

async function get(url: string, headers: Record<string, string>) {
  const res = await app.inject({ url, headers });
  return { status: res.statusCode, body: res.json() as Record<string, unknown>, headers: res.headers };
}

function expectError(res: { status: number; body: unknown }, status: number, code: string) {
  expect(checkErrorResponse(res.body).ok).toBe(true);
  expect([res.status, (res.body as { error: string }).error]).toEqual([status, code]);
}

describe('revision list', () => {
  it('pages a project’s revisions newest first, and only that project’s', async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(await publish('Sample App', `r${i}`, i * 3));
    await publish('Other App', 'r0');
    const headers = await browserHeaders(app, host);
    const first = await get('/api/v1/projects/sample-app/revisions?limit=2', headers);
    const page = checkRevisionListResponse(first.body);
    if (!page.ok) throw new Error(page.errors.join());
    expect(page.value.revisions.map((r) => r.id)).toEqual([ids[4], ids[3]]);
    expect(page.value).toMatchObject({ project: { id: 'sample-app' }, total: 5, next: ids[3] });
    expect(page.value.revisions[0]).toMatchObject({ label: 'r4', summary: { cases: 2, shots: 3 } });
    const second = await get(`/api/v1/projects/sample-app/revisions?limit=2&cursor=${ids[3]}`, headers);
    expect((second.body.revisions as { id: string }[]).map((r) => r.id)).toEqual([ids[2], ids[1]]);
    const last = await get(`/api/v1/projects/sample-app/revisions?limit=2&cursor=${ids[1]}`, headers);
    expect(last.body).toMatchObject({ revisions: [{ id: ids[0] }], next: null });
    const all = await get('/api/v1/projects/sample-app/revisions', headers);
    expect((all.body.revisions as unknown[]).length).toBe(5);
    const other = await get('/api/v1/projects/other-app/revisions', headers);
    expect(other.body).toMatchObject({ total: 1, next: null });
  });

  it('refuses an unknown project, a bad limit or cursor, and no session', async () => {
    const id = await publish('Sample App', 'r1');
    const otherId = await publish('Other App', 'r1');
    const headers = await browserHeaders(app, host);
    expectError(await get('/api/v1/projects/nope/revisions', headers), 404, 'project_not_found');
    for (const limit of ['0', '201', 'x', '1.5', '-1'])
      expectError(await get(`/api/v1/projects/sample-app/revisions?limit=${limit}`, headers), 400, 'invalid_request');
    expectError(await get('/api/v1/projects/sample-app/revisions?limit=1&limit=2', headers), 400, 'invalid_request');
    expectError(await get('/api/v1/projects/sample-app/revisions?cursor=abc', headers), 400, 'invalid_request');
    const foreign = await get(`/api/v1/projects/sample-app/revisions?cursor=${otherId}`, headers);
    expectError(foreign, 400, 'invalid_cursor');
    expect((await get(`/api/v1/projects/sample-app/revisions?cursor=${id}`, headers)).body).toMatchObject({
      revisions: [],
      next: null,
    });
    expect((await get('/api/v1/projects/sample-app/revisions', { host })).status).toBe(401);
  });
});

describe('comparison', () => {
  it('compares two revisions by id or latest, and swapping reverses added and removed', async () => {
    const r1 = await publish('Sample App', 'r1');
    // r2: the same images, but the settings capture moves from desktop to phone.
    const r2 = await publish('Sample App', 'r2', 0, (m) => {
      ((m.shots as unknown[])[2] as { viewport: string }).viewport = 'phone';
    });
    const headers = await browserHeaders(app, host);
    const res = await get(`/api/v1/projects/sample-app/compare?before=${r1}&after=latest&unchanged=1`, headers);
    const body = checkComparisonResponse(res.body);
    if (!body.ok) throw new Error(body.errors.join());
    expect(body.value.before).toMatchObject({ id: r1, label: 'r1' });
    expect(body.value.after).toMatchObject({ id: r2, label: 'r2' });
    expect(body.value.counts).toEqual({ changed: 0, added: 1, removed: 1, ambiguous: 0, unchanged: 2 });
    expect(body.value.entries.map((e) => [e.kind, e.case, e.viewport])).toEqual([
      ['unchanged', 'home', 'desktop'],
      ['unchanged', 'home', 'phone'],
      ['added', 'settings', 'phone'],
      ['removed', 'settings', 'desktop'],
    ]);
    // By default unchanged entries are left out, and only counted.
    const lean = await get(`/api/v1/projects/sample-app/compare?before=${r1}&after=${r2}`, headers);
    expect(checkComparisonResponse(lean.body).ok).toBe(true);
    expect(lean.body.counts).toEqual(body.value.counts);
    expect((lean.body.entries as { kind: string }[]).map((e) => e.kind)).toEqual(['added', 'removed']);
    const swapped = await get(`/api/v1/projects/sample-app/compare?before=${r2}&after=${r1}&unchanged=1`, headers);
    expect(swapped.body.counts).toEqual({ changed: 0, added: 1, removed: 1, ambiguous: 0, unchanged: 2 });
    expect((swapped.body.entries as { kind: string; viewport: string }[]).map((e) => [e.kind, e.viewport])).toEqual([
      ['unchanged', 'desktop'],
      ['unchanged', 'phone'],
      ['added', 'desktop'],
      ['removed', 'phone'],
    ]);
  });

  it('counts changed bytes', async () => {
    const r1 = await publish('Sample App', 'r1');
    await publish('Sample App', 'r2', 5);
    const headers = await browserHeaders(app, host);
    const res = await get(`/api/v1/projects/sample-app/compare?before=${r1}&after=latest`, headers);
    expect(res.body.counts).toEqual({ changed: 3, added: 0, removed: 0, ambiguous: 0, unchanged: 0 });
  });

  it('refuses unknown projects and revisions, another project’s revision, bad input and no session', async () => {
    const r1 = await publish('Sample App', 'r1');
    const other = await publish('Other App', 'r1');
    const headers = await browserHeaders(app, host);
    const url = (p: string, b: string, a: string) => `/api/v1/projects/${p}/compare?before=${b}&after=${a}`;
    expectError(await get(url('nope', r1, 'latest'), headers), 404, 'project_not_found');
    expectError(await get(url('sample-app', 'f'.repeat(32), 'latest'), headers), 404, 'revision_not_found');
    const foreign = await get(url('sample-app', r1, other), headers);
    expectError(foreign, 404, 'revision_in_other_project');
    expect(foreign.body.message).toBe('The After revision belongs to another project.');
    expectError(await get(url('sample-app', 'abc', 'latest'), headers), 400, 'invalid_request');
    expectError(await get(`/api/v1/projects/sample-app/compare?before=${r1}`, headers), 400, 'invalid_request');
    for (const flag of ['yes', '2', '1&unchanged=1'])
      expectError(await get(`${url('sample-app', r1, 'latest')}&unchanged=${flag}`, headers), 400, 'invalid_request');
    expect((await get(`${url('sample-app', r1, 'latest')}&unchanged=0`, headers)).status).toBe(200);
    expect((await get(url('sample-app', r1, 'latest'), { host })).status).toBe(401);
  });

  it('says a project with no revision has none to compare', async () => {
    db.prepare("INSERT INTO projects (id, name, created_at) VALUES ('empty', 'Empty', '2026-12-16T09:00:00Z')").run();
    const headers = await browserHeaders(app, host);
    const res = await get('/api/v1/projects/empty/compare?before=latest&after=latest', headers);
    expectError(res, 404, 'revision_not_found');
    expect((await get('/api/v1/projects/empty/revisions', headers)).body).toMatchObject({ total: 0, revisions: [] });
  });
});

describe('changed regions over HTTP', () => {
  it('computes regions only for images of this project’s revisions', async () => {
    await publish('Sample App', 'r1');
    await publish('Sample App', 'r2', 5);
    await publish('Other App', 'r1', 9);
    const headers = await browserHeaders(app, host);
    const [a, b] = [sha256(png(16, 10, 0)), sha256(png(16, 10, 5))];
    const url = (p: string, x: string, y: string) => `/api/v1/projects/${p}/compare/regions?before=${x}&after=${y}`;
    const res = await get(url('sample-app', a, b), headers);
    const body = checkChangedRegionsResponse(res.body);
    if (!body.ok) throw new Error(body.errors.join());
    expect(body.value).toMatchObject({ outcome: 'compared', visible: true, mostDiffers: true });
    expect(body.value.regions).toEqual([{ x: 0, y: 0, width: 16, height: 10 }]);
    expect((await get(url('sample-app', a, a), headers)).body).toMatchObject({ outcome: 'same-bytes', regions: [] });
    // Another project's image, an unknown hash and the manifest are all refused.
    const foreign = sha256(png(16, 10, 9));
    expectError(await get(url('sample-app', a, foreign), headers), 404, 'image_not_found');
    expectError(await get(url('sample-app', 'e'.repeat(64), b), headers), 404, 'image_not_found');
    expectError(await get(url('nope', a, b), headers), 404, 'project_not_found');
    expectError(await get(url('sample-app', 'xyz', b), headers), 400, 'invalid_request');
    expect((await get(url('sample-app', a, b), { host })).status).toBe(401);
  });
});
