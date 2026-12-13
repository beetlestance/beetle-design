import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkUploadResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import type { Images } from '../src/ports/images.js';
import { sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { untilSettled, browserHeaders } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let db: DatabaseSync;
let token: string;
let decoded: number;

const counting = (inner: Images): Images => ({
  decode: (bytes) => {
    decoded++;
    return inner.decode(bytes);
  },
});
const build = (images: Images = counting(sharpImages())) =>
  wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host], images });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-images-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  decoded = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const headers = () => ({ host, authorization: `Bearer ${token}` });

/** Starts an upload and sends every missing file; returns its id. */
async function upload(app: ReturnType<typeof build>, files: FixtureFile[]) {
  const listing = files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/uploads',
    headers: headers(),
    payload: { files: listing },
  });
  const started = checkUploadResponse(res.json());
  if (!started.ok) throw new Error(started.errors.join());
  for (const sha of started.value.missing) {
    const file = files.find((f) => sha256(f.bytes) === sha) as FixtureFile;
    await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${started.value.id}/blobs/${sha}?offset=0`,
      headers: { ...headers(), 'content-type': 'application/octet-stream' },
      payload: file.bytes,
    });
  }
  return started.value.id;
}

const seal = (app: ReturnType<typeof build>, id: string) =>
  app.inject({ method: 'POST', url: `/api/v1/uploads/${id}/seal`, headers: headers() });

/** A sample bundle whose third image has a damaged pixel chunk behind a valid header. */
function damagedBundle() {
  const { manifest, files } = sampleBundle('r1', 5);
  const image = files[3] as FixtureFile;
  const bytes = Buffer.from(image.bytes);
  bytes[bytes.length - 20] = (bytes[bytes.length - 20] as number) ^ 0xff;
  image.bytes = bytes;
  const shots = manifest.shots as { file: string; sha256: string }[];
  for (const shot of shots) if (shot.file === image.path) shot.sha256 = sha256(bytes);
  files[0] = { path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest)) };
  return files;
}

describe('images at seal', () => {
  it('decodes every image once, stores a WebP thumbnail for each, and reports progress', async () => {
    const app = build();
    const { files } = sampleBundle();
    const id = await upload(app, files);
    const answer = await seal(app, id);
    expect(answer.statusCode).toBe(202);
    expect(answer.json()).toMatchObject({ id, state: 'checking', images: { total: 4 } });
    expect(await untilSettled(app, id, headers())).toMatchObject({ state: 'sealed', revision: { label: 'r1' } });
    expect(decoded).toBe(4);
    const rows = db.prepare('SELECT width, height, thumbnail_sha256 AS thumb FROM images ORDER BY width').all() as {
      width: number;
      height: number;
      thumb: string;
    }[];
    expect(rows.map((r) => [r.width, r.height])).toEqual([
      [8, 12],
      [16, 10],
      [16, 10],
      [16, 10],
    ]);
    const thumb = rows[0]?.thumb ?? '';
    const bytes = readFileSync(join(dir, 'blobs', 'sha256', thumb.slice(0, 2), thumb.slice(2, 4), thumb));
    expect([bytes.subarray(0, 4).toString(), bytes.subarray(8, 12).toString()]).toEqual(['RIFF', 'WEBP']);

    // The next revision shares three images: only the changed one is decoded.
    const id2 = await upload(app, sampleBundle('r2').files);
    await seal(app, id2);
    expect(await untilSettled(app, id2, headers())).toMatchObject({ state: 'sealed', revision: { label: 'r2' } });
    expect(decoded).toBe(4);
  });

  it('refuses the whole bundle when an image is damaged, naming the file', async () => {
    const app = build();
    const id = await upload(app, damagedBundle());
    expect((await seal(app, id)).statusCode).toBe(202);
    const settled = await untilSettled(app, id, headers());
    expect(settled.state).toBe('refused');
    expect(settled.reason).toMatch(/^shots\/settings-desktop\.png could not be decoded: /);
    const listed = (await app.inject({ url: '/api/v1/projects', headers: await browserHeaders(app, host) })).json();
    expect(listed).toEqual({ projects: [] });
  });

  it('leaves an upload open when the backend restarts mid-check, so it can be sealed again', async () => {
    const stuck = build({ decode: () => new Promise(() => undefined) });
    const id = await upload(stuck, sampleBundle().files);
    await seal(stuck, id);
    const again = await seal(stuck, id);
    expect(again.json()).toMatchObject({ state: 'checking', images: { checked: 0, total: 4 } });

    const restarted = build();
    expect((await restarted.inject({ url: `/api/v1/uploads/${id}`, headers: headers() })).json()).toEqual({
      id,
      state: 'open',
    });
    await seal(restarted, id);
    expect(await untilSettled(restarted, id, headers())).toMatchObject({ state: 'sealed' });
  });
});
