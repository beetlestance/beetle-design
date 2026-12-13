import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkProjectsResponse, checkUploadResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import { png, sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { untilSettled, browserHeaders } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let app: ReturnType<typeof wire>;
let token: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-uploads-'));
  const db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host] });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const headers = (extra: Record<string, string> = {}) => ({ host, authorization: `Bearer ${token}`, ...extra });
const listing = (files: FixtureFile[]) =>
  files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));

async function start(files: FixtureFile[], project?: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/uploads',
    headers: headers(),
    payload: { files: listing(files), project },
  });
  expect(res.statusCode).toBe(201);
  const body = checkUploadResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join());
  return body.value;
}

const put = (id: string, sha: string, offset: number, bytes: Uint8Array) =>
  app.inject({
    method: 'PUT',
    url: `/api/v1/uploads/${id}/blobs/${sha}?offset=${offset}`,
    headers: headers({ 'content-type': 'application/octet-stream' }),
    payload: Buffer.from(bytes),
  });

async function sendAll(id: string, files: FixtureFile[], missing: string[]) {
  for (const sha of missing) {
    const file = files.find((f) => sha256(f.bytes) === sha) as FixtureFile;
    const res = await put(id, sha, 0, file.bytes);
    expect(res.json()).toMatchObject({ complete: true });
  }
}

const seal = (id: string) => app.inject({ method: 'POST', url: `/api/v1/uploads/${id}/seal`, headers: headers() });

/** Seals and waits for the background checks; returns the settled upload status. */
async function published(id: string) {
  const res = await seal(id);
  expect(res.statusCode).toBe(202);
  return untilSettled(app, id, headers());
}

describe('upload protocol', () => {
  it('refuses writes without a valid push token', async () => {
    const none = await app.inject({ method: 'POST', url: '/api/v1/uploads', headers: { host }, payload: {} });
    expect(none.statusCode).toBe(401);
    expect(none.json()).toMatchObject({ error: 'token_required' });
    const wrong = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      headers: { host, authorization: 'Bearer bdp_nope' },
      payload: {},
    });
    expect(wrong.json()).toMatchObject({ error: 'token_invalid' });
  });

  it('publishes a bundle as a revision with real counts, listed on Home', async () => {
    const { files } = sampleBundle();
    const upload = await start(files);
    expect(upload.missing).toHaveLength(files.length);
    await sendAll(upload.id, files, upload.missing);
    const body = await published(upload.id);
    expect(body.state).toBe('sealed');
    expect(body.project).toEqual({ id: 'sample-app', name: 'Sample App' });
    const summary = {
      cases: 2,
      shots: 3,
      skins: 1,
      viewports: 2,
      boards: 1,
      scannedShots: 1,
      findings: 1,
      missingShots: 1,
    };
    expect(body.revision?.summary).toEqual(summary);
    const listed = checkProjectsResponse(
      (await app.inject({ url: '/api/v1/projects', headers: await browserHeaders(app, host) })).json(),
    );
    expect(listed.ok && listed.value.projects[0]?.latest).toMatchObject({ label: 'r1', summary });
  });

  it('asks only for what changed on the next push', async () => {
    const first = sampleBundle('r1');
    const one = await start(first.files);
    await sendAll(one.id, first.files, one.missing);
    expect((await published(one.id)).state).toBe('sealed');
    const second = sampleBundle('r2');
    const two = await start(second.files);
    expect(two.missing).toEqual([sha256((second.files[0] as FixtureFile).bytes)]);
    await sendAll(two.id, second.files, two.missing);
    expect((await published(two.id)).state).toBe('sealed');
    const listed = checkProjectsResponse(
      (await app.inject({ url: '/api/v1/projects', headers: await browserHeaders(app, host) })).json(),
    );
    expect(listed.ok && listed.value.projects.map((p) => [p.id, p.latest?.label])).toEqual([['sample-app', 'r2']]);
  });

  it('accepts chunks and matching resends, refuses gaps, conflicts and wrong hashes', async () => {
    const { files } = sampleBundle();
    const image = files[1] as FixtureFile;
    const sha = sha256(image.bytes);
    const { id } = await start(files);
    expect((await put(id, sha, 10, image.bytes.subarray(10, 20))).json()).toMatchObject({ error: 'offset_mismatch' });
    expect((await put(id, sha, 0, image.bytes.subarray(0, 20))).json()).toMatchObject({ offset: 20, complete: false });
    expect((await put(id, sha, 0, image.bytes.subarray(0, 20))).json()).toMatchObject({ offset: 20 });
    const conflict = Buffer.from(image.bytes.subarray(10, 30)).fill(7);
    expect((await put(id, sha, 10, conflict)).json()).toMatchObject({ error: 'chunk_conflict' });
    expect((await put(id, sha, 10, image.bytes.subarray(10))).json()).toMatchObject({ complete: true });
    const other = files[2] as FixtureFile;
    const forged = Buffer.from(other.bytes).fill(1, 40);
    const bad = await put(id, sha256(other.bytes), 0, forged);
    expect([bad.statusCode, bad.json().error]).toEqual([422, 'hash_mismatch']);
    expect((await put(id, sha256(other.bytes), 0, other.bytes)).json()).toMatchObject({ complete: true });
  });

  it('returns the latest revision when the same manifest is pushed again', async () => {
    const { files } = sampleBundle();
    const one = await start(files);
    await sendAll(one.id, files, one.missing);
    const first = await published(one.id);
    const two = await start(files);
    expect(two.missing).toEqual([]);
    expect((await published(two.id)).revision?.id).toBe(first.revision?.id);
  });

  it('refuses a seal before every file has arrived', async () => {
    const { files } = sampleBundle();
    const { id } = await start(files);
    const res = await seal(id);
    expect([res.statusCode, res.json().error]).toEqual([409, 'upload_incomplete']);
  });

  it('refuses the whole bundle when an image is not what the manifest says, and keeps the reason', async () => {
    const { manifest, files } = sampleBundle();
    const shots = manifest.shots as { width: number }[];
    (shots[0] as { width: number }).width = 17;
    files[0] = { path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest)) };
    const upload = await start(files);
    await sendAll(upload.id, files, upload.missing);
    const res = await seal(upload.id);
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({
      error: 'bundle_refused',
      message: expect.stringContaining('16 × 10 px; the manifest says 17 × 10'),
    });
    expect((await seal(upload.id)).json()).toMatchObject({ error: 'upload_closed' });
    const status = await app.inject({ url: `/api/v1/uploads/${upload.id}`, headers: headers() });
    expect(status.json()).toMatchObject({ state: 'refused', reason: expect.stringContaining('the manifest says') });
    const listed = checkProjectsResponse(
      (await app.inject({ url: '/api/v1/projects', headers: await browserHeaders(app, host) })).json(),
    );
    expect(listed.ok && listed.value.projects).toEqual([]);
  });

  it('refuses files the manifest does not name, non-PNG images and unsafe paths', async () => {
    const extra = sampleBundle();
    extra.files.push({ path: 'notes.txt', bytes: Buffer.from('hello') });
    const one = await start(extra.files);
    await sendAll(one.id, extra.files, one.missing);
    expect((await seal(one.id)).json().message).toMatch(/notes\.txt was sent but the manifest does not name it/);

    const fake = sampleBundle('r1', 3);
    (fake.files[4] as FixtureFile).bytes = Buffer.from('GIF89a not a png at all');
    const two = await start(fake.files);
    await sendAll(two.id, fake.files, two.missing);
    expect((await seal(two.id)).json().message).toBe('boards/home-desktop.png is not a PNG.');

    const unsafe = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      headers: headers(),
      payload: { files: [{ path: '../escape.png', size: 1, sha256: sha256(png(1, 1)) }] },
    });
    expect([unsafe.statusCode, unsafe.json().error]).toEqual([400, 'invalid_request']);
  });

  it('refuses a chunk over 8 MiB', async () => {
    const { files } = sampleBundle();
    const { id } = await start(files);
    const res = await put(id, sha256((files[1] as FixtureFile).bytes), 0, Buffer.alloc(8 * 1024 * 1024 + 1));
    expect([res.statusCode, res.json().error]).toEqual([413, 'body_too_large']);
  });
});
