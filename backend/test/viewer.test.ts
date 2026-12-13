import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { checkBundleManifest, checkRevisionResponse, checkUploadResponse } from '@beetle-design/contracts';
import { openDatabase, migrate } from '../src/adapters/sqlite/database.js';
import { sqlitePushTokens } from '../src/adapters/sqlite/push-tokens.js';
import { wire } from '../src/bootstrap/wiring.js';
import { sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, untilSettled } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;
let db: DatabaseSync;
let token: string;
let app: ReturnType<typeof wire>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-viewer-'));
  db = openDatabase(join(dir, 'design.sqlite'));
  migrate(db);
  token = sqlitePushTokens(db).replace('2026-12-13T00:00:00.000Z');
  app = wire({ db, dataDir: dir, version: '0.1.0', allowedHosts: [host] });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const push = { host, authorization: () => `Bearer ${token}` };

/** Pushes the sample bundle and waits for it to publish. */
async function publish(files: FixtureFile[]) {
  const headers = { host: push.host, authorization: push.authorization() };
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
  return untilSettled(app, started.value.id, headers);
}

describe('viewer reads', () => {
  it('opens a revision with its manifest, file hashes and thumbnails, by id or latest', async () => {
    const { manifest, files } = sampleBundle();
    const sealed = await publish(files);
    const headers = await browserHeaders(app, host);
    const res = await app.inject({ url: '/api/v1/projects/sample-app/revisions/latest', headers });
    expect(res.statusCode).toBe(200);
    const body = checkRevisionResponse(res.json());
    if (!body.ok) throw new Error(body.errors.join());
    expect(body.value.revision.id).toBe(sealed.revision?.id);
    expect(checkBundleManifest(body.value.manifest).ok).toBe(true);
    expect(body.value.manifest).toEqual(manifest);
    expect(Object.keys(body.value.files).sort()).toEqual(
      files
        .slice(1)
        .map((f) => f.path)
        .sort(),
    );
    const shot = sha256((files[2] as FixtureFile).bytes);
    expect(body.value.images[shot]).toMatchObject({ width: 8, height: 12, thumbnail: { width: 8, height: 12 } });
    const byId = await app.inject({ url: `/api/v1/projects/sample-app/revisions/${sealed.revision?.id}`, headers });
    expect(byId.json()).toEqual(res.json());
    const missing = await app.inject({ url: '/api/v1/projects/nope/revisions/latest', headers });
    expect([missing.statusCode, missing.json().error]).toEqual([404, 'revision_not_found']);
  });

  it('serves images and thumbnails by hash, cached forever, and nothing else', async () => {
    const { files } = sampleBundle();
    await publish(files);
    const headers = await browserHeaders(app, host);
    const opened = (await app.inject({ url: '/api/v1/projects/sample-app/revisions/latest', headers })).json() as {
      files: Record<string, string>;
      images: Record<string, { thumbnail: { sha256: string } }>;
    };
    const shot = opened.files['shots/home-desktop.png'] as string;
    const image = await app.inject({ url: `/api/v1/blobs/${shot}`, headers });
    expect(image.statusCode).toBe(200);
    expect(image.headers).toMatchObject({
      'content-type': 'image/png',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      etag: `"${shot}"`,
    });
    expect(sha256(image.rawPayload)).toBe(shot);
    const thumb = opened.images[shot]?.thumbnail.sha256 as string;
    expect((await app.inject({ url: `/api/v1/blobs/${thumb}`, headers })).headers['content-type']).toBe('image/webp');
    const again = await app.inject({
      url: `/api/v1/blobs/${shot}`,
      headers: { ...headers, 'if-none-match': `"${shot}"` },
    });
    expect(again.statusCode).toBe(304);
    // The manifest is a blob too, but it is served only inside the revision answer.
    const manifestSha = sha256((files[0] as FixtureFile).bytes);
    expect((await app.inject({ url: `/api/v1/blobs/${manifestSha}`, headers })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/v1/blobs/${shot}`, headers: { host } })).statusCode).toBe(401);
  });
});
