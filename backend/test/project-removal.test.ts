import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkUploadResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import { runSample } from '../src/bootstrap/sample.js';
import type { Images } from '../src/ports/images.js';
import { sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, untilSettled } from './installation.js';

const host = '127.0.0.1:4570';
const busy = {
  error: 'project_busy',
  message: 'An upload for this project is open or being checked; remove the project once it ends.',
};
let dir: string;
let db: DatabaseSync;
let token: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-removal-'));
  for (const folder of ['backend', 'blobs', 'staging']) mkdirSync(join(dir, folder));
  db = openDatabase(join(dir, 'backend', 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

type App = ReturnType<typeof wire>;
const build = (images: Images = sharpImages()) =>
  wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], images });
const push = () => ({ host, authorization: `Bearer ${token}` });
const blobFile = (sha: string) => join(dir, 'blobs', 'sha256', sha.slice(0, 2), sha.slice(2, 4), sha);
const count = (sql: string, ...args: string[]) => (db.prepare(sql).get(...args) as { n: number }).n;

/** Starts an upload and sends the missing files, except those in `hold`; returns its id. */
async function upload(app: App, files: FixtureFile[], project?: string, hold: string[] = []) {
  const listing = files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/uploads',
    headers: push(),
    payload: { files: listing, project },
  });
  const started = checkUploadResponse(res.json());
  if (!started.ok) throw new Error(started.errors.join());
  for (const sha of started.value.missing) {
    const file = files.find((f) => sha256(f.bytes) === sha) as FixtureFile;
    if (hold.includes(file.path)) continue;
    await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${started.value.id}/blobs/${sha}?offset=0`,
      headers: { ...push(), 'content-type': 'application/octet-stream' },
      payload: file.bytes,
    });
  }
  return started.value.id;
}

async function settle(app: App, files: FixtureFile[], project?: string) {
  const id = await upload(app, files, project);
  await app.inject({ method: 'POST', url: `/api/v1/uploads/${id}/seal`, headers: push() });
  return untilSettled(app, id, push());
}

/** A bundle whose settings shot is damaged behind a valid header, so its seal is refused. */
function damaged(shade: number) {
  const { manifest, files } = sampleBundle('broken', shade);
  const image = files[3] as FixtureFile;
  const bytes = Buffer.from(image.bytes);
  bytes[bytes.length - 20] = (bytes[bytes.length - 20] as number) ^ 0xff;
  image.bytes = bytes;
  for (const shot of manifest.shots as { file: string; sha256: string }[])
    if (shot.file === image.path) shot.sha256 = sha256(bytes);
  files[0] = { path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest)) };
  return files;
}

const remove = (app: App, project: string, headers: Record<string, string>) =>
  app.inject({ method: 'DELETE', url: `/api/v1/projects/${project}`, headers });

const listed = async (app: App, headers: Record<string, string>) =>
  ((await app.inject({ url: '/api/v1/projects', headers })).json() as { projects: { id: string }[] }).projects.map(
    (p) => p.id,
  );

/** Every blob file on disk; it must match the blob records exactly. */
function blobsOnDisk(): string[] {
  const root = join(dir, 'blobs', 'sha256');
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .sort();
}
const blobRecords = () =>
  (db.prepare('SELECT sha256 FROM blobs ORDER BY sha256').all() as { sha256: string }[]).map((r) => r.sha256);

describe('removing a project', () => {
  it('deletes its revisions, review, uploads and the blobs only it used, keeping shared ones', async () => {
    const app = build();
    await settle(app, sampleBundle('r1').files);
    const second = sampleBundle('r2', 5).files;
    await settle(app, second);
    expect(await settle(app, damaged(9))).toMatchObject({ state: 'refused' });
    // Another project with the same images as r1: they and their thumbnails must stay.
    const shared = sampleBundle('o1').files;
    expect(await settle(app, shared, 'other')).toMatchObject({ state: 'sealed' });
    db.prepare("INSERT INTO reviews (project_id, version, body, updated_at) VALUES ('sample-app', 1, '{}', 'x')").run();
    const browser = await browserHeaders(app, host);
    expect(await listed(app, browser)).toEqual(['other', 'sample-app']);

    const res = await remove(app, 'sample-app', browser);
    expect(res.statusCode).toBe(204);
    expect(await listed(app, browser)).toEqual(['other']);
    expect(count("SELECT COUNT(*) AS n FROM revisions WHERE project_id = 'sample-app'")).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM reviews')).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM uploads')).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM revision_files')).toBe(5);
    expect((await app.inject({ url: '/api/v1/activity', headers: browser })).json()).toEqual({ uploads: [], total: 0 });

    // r2's own shots and the refused bundle's files are gone from disk; the shared ones stay.
    for (const file of [...second.slice(0, 4), ...damaged(9).slice(0, 4)])
      expect(existsSync(blobFile(sha256(file.bytes)))).toBe(false);
    for (const file of shared.slice(1)) {
      const sha = sha256(file.bytes);
      expect(existsSync(blobFile(sha))).toBe(true);
      expect((await app.inject({ url: `/api/v1/blobs/${sha}`, headers: browser })).statusCode).toBe(200);
    }
    // Shared images keep their thumbnails; r2's went with them. Records and files agree.
    expect(count('SELECT COUNT(*) AS n FROM images')).toBe(4);
    expect(blobsOnDisk()).toEqual(blobRecords());
    expect(blobRecords()).toHaveLength(1 + 4 + 4);
    const gone = await app.inject({ url: '/api/v1/projects/sample-app/revisions/latest', headers: browser });
    expect(gone.statusCode).toBe(404);
    const again = await remove(app, 'sample-app', browser);
    expect([again.statusCode, again.json()]).toEqual([
      404,
      { error: 'project_not_found', message: 'No such project; it may have been removed already.' },
    ]);
  }, 30_000);

  it('is refused while an upload for the project is open, and keeps what other open uploads name', async () => {
    const app = build();
    const first = sampleBundle('r1').files;
    await settle(app, first);
    const browser = await browserHeaders(app, host);
    const open = await upload(app, sampleBundle('r2', 3).files, 'sample-app', ['shots/home-phone.png']);
    const res = await remove(app, 'sample-app', browser);
    expect([res.statusCode, res.json()]).toEqual([409, busy]);
    expect(await listed(app, browser)).toEqual(['sample-app']);
    expect(readdirSync(join(dir, 'staging'))).toContain(open);

    // An open upload for another project does not block, and the blobs it names stay.
    db.prepare("UPDATE uploads SET project = 'other' WHERE id = ?").run(open);
    expect((await remove(app, 'sample-app', browser)).statusCode).toBe(204);
    expect(existsSync(blobFile(sha256((first[4] as FixtureFile).bytes)))).toBe(true);
    expect(existsSync(blobFile(sha256((first[1] as FixtureFile).bytes)))).toBe(false);
    expect(blobsOnDisk()).toEqual(blobRecords());
  }, 30_000);

  it('is refused while an upload for the project is being checked', async () => {
    let gate: Promise<void> = Promise.resolve();
    let release: () => void = () => undefined;
    const inner = sharpImages();
    const app = build({ decode: async (bytes) => gate.then(() => inner.decode(bytes)) });
    const browser = await browserHeaders(app, host);
    await settle(app, sampleBundle('r1').files);
    gate = new Promise<void>((resolve) => (release = resolve));
    // No project named: the manifest's product, Sample App, makes it an upload for sample-app.
    const id = await upload(app, sampleBundle('r2', 4).files);
    await app.inject({ method: 'POST', url: `/api/v1/uploads/${id}/seal`, headers: push() });
    const res = await remove(app, 'sample-app', browser);
    expect([res.statusCode, res.json()]).toEqual([409, busy]);
    release();
    expect(await untilSettled(app, id, push())).toMatchObject({ state: 'sealed' });
    expect((await remove(app, 'sample-app', browser)).statusCode).toBe(204);
    expect(blobsOnDisk()).toEqual([]);
  }, 30_000);

  it('needs a session, the CSRF token and the exact origin', async () => {
    const app = build();
    await settle(app, sampleBundle('r1').files);
    const browser = await browserHeaders(app, host);
    const noCsrf: Record<string, string> = { ...browser };
    delete noCsrf['x-csrf-token'];
    const cases: [Record<string, string>, number, string][] = [
      [{ host }, 401, 'session_required'],
      [noCsrf, 403, 'csrf_invalid'],
      [{ ...browser, 'x-csrf-token': 'x'.repeat(43) }, 403, 'csrf_invalid'],
      [{ ...browser, origin: 'http://evil.test' }, 403, 'csrf_invalid'],
      [{ ...browser, 'sec-fetch-site': 'cross-site' }, 403, 'cross_site'],
      [push(), 401, 'session_required'],
    ];
    for (const [headers, status, code] of cases) {
      const res = await remove(app, 'sample-app', headers);
      expect([res.statusCode, res.json().error]).toEqual([status, code]);
    }
    const bad = await remove(app, '-bad', browser);
    expect([bad.statusCode, bad.json().error]).toEqual([400, 'invalid_request']);
    expect(await listed(app, browser)).toEqual(['sample-app']);
  }, 30_000);

  it('keeps the sample marker, so setup does not put a removed sample back', async () => {
    const sample = () => runSample({ db, dataDir: dir, sampleDir: join(import.meta.dirname, '..', 'sample') });
    expect(await sample()).toMatchObject({ kind: 'installed' });
    const app = build();
    const browser = await browserHeaders(app, host);
    expect((await remove(app, '_sample', browser)).statusCode).toBe(204);
    expect(existsSync(join(dir, 'backend', 'sample-installed'))).toBe(true);
    expect(await sample()).toEqual({ kind: 'removed' });
    expect(await listed(app, browser)).toEqual([]);
    expect(blobsOnDisk()).toEqual([]);
    expect(blobRecords()).toEqual([]);
  }, 30_000);
});
