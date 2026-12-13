import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkActivityResponse, checkUploadResponse, type ActivityResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Images } from '../src/ports/images.js';
import { png, sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, untilSettled } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let db: DatabaseSync;
let token: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-activity-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

type App = ReturnType<typeof wire>;
const build = (images: Images = sharpImages()) =>
  wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], images });
const push = () => ({ host, authorization: `Bearer ${token}` });
const blobFile = (sha: string) => join(dir, 'blobs', 'sha256', sha.slice(0, 2), sha.slice(2, 4), sha);

/** Starts an upload and sends the missing files, except those in `hold`; returns its id. */
async function upload(app: App, files: FixtureFile[], hold: string[] = [], project?: string) {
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

const seal = (app: App, id: string) =>
  app.inject({ method: 'POST', url: `/api/v1/uploads/${id}/seal`, headers: push() });

async function sealed(app: App, files: FixtureFile[]) {
  const id = await upload(app, files);
  await seal(app, id);
  return untilSettled(app, id, push());
}

async function activity(app: App, headers: Record<string, string>): Promise<ActivityResponse> {
  const res = await app.inject({ url: '/api/v1/activity', headers });
  expect(res.statusCode).toBe(200);
  const body = checkActivityResponse(res.json());
  if (!body.ok) throw new Error(body.errors.join('; '));
  return body.value;
}

const remove = (app: App, id: string, headers: Record<string, string>) =>
  app.inject({ method: 'DELETE', url: `/api/v1/activity/uploads/${id}`, headers });

/** The sample bundle with its settings shot damaged behind a valid header, and shade 5 so its
    shots differ from the plain sample; the board is the same file in both. */
function damagedBundle() {
  const { manifest, files } = sampleBundle('r2', 5);
  const image = files[3] as FixtureFile;
  const bytes = Buffer.from(image.bytes);
  bytes[bytes.length - 20] = (bytes[bytes.length - 20] as number) ^ 0xff;
  image.bytes = bytes;
  for (const shot of manifest.shots as { file: string; sha256: string }[])
    if (shot.file === image.path) shot.sha256 = sha256(bytes);
  files[0] = { path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest)) };
  return files;
}

describe('upload activity', () => {
  it('needs a session', async () => {
    const app = build();
    const res = await app.inject({ url: '/api/v1/activity', headers: { host } });
    expect([res.statusCode, res.json().error]).toEqual([401, 'session_required']);
  });

  it('lists an open upload with the files and bytes that arrived, and never a sealed one', async () => {
    const app = build();
    await sealed(app, sampleBundle('r1').files);
    const { files } = sampleBundle('r2', 7);
    const id = await upload(app, files, ['shots/home-phone.png'], 'billing');
    const browser = await browserHeaders(app, host);
    const listed = await activity(app, browser);
    const held = files.find((f) => f.path === 'shots/home-phone.png') as FixtureFile;
    const total = files.reduce((sum, f) => sum + f.bytes.length, 0);
    expect(listed).toEqual({
      total: 1,
      uploads: [
        {
          id,
          state: 'open',
          createdAt: expect.any(String),
          project: 'billing',
          product: null,
          files: { received: 4, total: 5 },
          bytes: { received: total - held.bytes.length, total },
        },
      ],
    });
  });

  it('shows checking with a count, and refuses to remove an upload while it is checked', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const inner = sharpImages();
    const app = build({
      decode: async (bytes) => {
        await gate;
        return inner.decode(bytes);
      },
    });
    const id = await upload(app, sampleBundle().files);
    await seal(app, id);
    const browser = await browserHeaders(app, host);
    expect((await activity(app, browser)).uploads[0]).toMatchObject({
      state: 'checking',
      images: { checked: 0, total: 4 },
      product: { name: 'Sample App', revision: 'r1' },
    });
    const busy = await remove(app, id, browser);
    expect([busy.statusCode, busy.json().error]).toEqual([409, 'upload_checking']);
    release();
    expect(await untilSettled(app, id, push())).toMatchObject({ state: 'sealed' });
    expect(await activity(app, browser)).toEqual({ uploads: [], total: 0 });
    const closed = await remove(app, id, browser);
    expect([closed.statusCode, closed.json().error]).toEqual([409, 'upload_closed']);
  });

  it('removes a refused upload and the blobs only it used, keeping what a revision uses', async () => {
    const app = build();
    const first = await sealed(app, sampleBundle('r1').files);
    const files = damagedBundle();
    const id = await upload(app, files);
    await seal(app, id);
    expect(await untilSettled(app, id, push())).toMatchObject({ state: 'refused' });
    const browser = await browserHeaders(app, host);
    const [refused] = (await activity(app, browser)).uploads;
    expect(refused).toMatchObject({ id, state: 'refused', product: { name: 'Sample App', revision: 'r2' } });
    expect(refused?.reason).toMatch(/^shots\/settings-desktop\.png could not be decoded: /);

    const thumbs = () =>
      (db.prepare('SELECT thumbnail_sha256 AS t FROM images').all() as { t: string }[]).map((r) => r.t);
    const before = thumbs();
    expect(before).toHaveLength(6);
    const res = await remove(app, id, browser);
    expect(res.statusCode).toBe(204);
    expect(await activity(app, browser)).toEqual({ uploads: [], total: 0 });

    // Only the refused bundle's manifest, its three shots and two thumbnails are gone.
    const own = [0, 1, 2, 3].map((i) => sha256((files[i] as FixtureFile).bytes));
    for (const sha of own) expect(existsSync(blobFile(sha))).toBe(false);
    const after = thumbs();
    expect(after).toHaveLength(4);
    for (const gone of before.filter((t) => !after.includes(t))) expect(existsSync(blobFile(gone))).toBe(false);
    const board = sha256((files[4] as FixtureFile).bytes);
    expect(existsSync(blobFile(board))).toBe(true);
    for (const kept of after) expect(existsSync(blobFile(kept))).toBe(true);
    expect(db.prepare('SELECT COUNT(*) AS n FROM blobs').get()).toEqual({ n: 9 });
    const latest = await app.inject({ url: '/api/v1/projects/sample-app/revisions/latest', headers: browser });
    expect(latest.json().revision.id).toBe(first.revision?.id);
    expect((await app.inject({ url: `/api/v1/blobs/${board}`, headers: browser })).statusCode).toBe(200);
  });

  it('refuses to remove an open upload, keeping its staging', async () => {
    const app = build();
    const { files } = sampleBundle('r1', 9);
    const open = await upload(app, files, ['shots/settings-desktop.png']);
    const settings = files.find((f) => f.path === 'shots/settings-desktop.png') as FixtureFile;
    await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${open}/blobs/${sha256(settings.bytes)}?offset=0`,
      headers: { ...push(), 'content-type': 'application/octet-stream' },
      payload: settings.bytes.subarray(0, 10),
    });
    const browser = await browserHeaders(app, host);
    const res = await remove(app, open, browser);
    expect([res.statusCode, res.json()]).toEqual([
      409,
      { error: 'upload_open', message: 'This upload is still open; only a refused upload can be removed.' },
    ]);
    expect(readdirSync(join(dir, 'staging'))).toContain(open);
    expect(existsSync(blobFile(sha256((files[2] as FixtureFile).bytes)))).toBe(true);
    expect((await activity(app, browser)).uploads.map((u) => u.id)).toEqual([open]);
  });

  it('keeps a blob of a removed upload that an open upload still names', async () => {
    const app = build();
    const files = damagedBundle();
    const refused = await upload(app, files);
    await seal(app, refused);
    expect(await untilSettled(app, refused, push())).toMatchObject({ state: 'refused' });
    const extra = { path: 'shots/extra.png', bytes: png(4, 4, 33) };
    const list = { path: 'manifest.json', bytes: Buffer.from('{}') };
    const other = await upload(app, [list, files[1] as FixtureFile, extra], [list.path, extra.path]);
    const browser = await browserHeaders(app, host);
    expect((await remove(app, refused, browser)).statusCode).toBe(204);
    expect(existsSync(blobFile(sha256((files[1] as FixtureFile).bytes)))).toBe(true);
    expect(existsSync(blobFile(sha256((files[2] as FixtureFile).bytes)))).toBe(false);
    expect((await activity(app, browser)).uploads.map((u) => u.id)).toEqual([other]);
    const again = await remove(app, refused, browser);
    expect([again.statusCode, again.json()]).toEqual([
      404,
      { error: 'upload_not_found', message: 'No such upload; start a new one.' },
    ]);
  });

  it('needs a session, the CSRF token and the exact origin to remove', async () => {
    const app = build();
    const id = await upload(app, sampleBundle().files, ['shots/home-phone.png']);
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
      const res = await remove(app, id, headers);
      expect([res.statusCode, res.json().error]).toEqual([status, code]);
    }
    const bad = await remove(app, 'not-an-id', browser);
    expect([bad.statusCode, bad.json().error]).toEqual([400, 'invalid_request']);
    expect((await activity(app, browser)).total).toBe(1);
  });
});
