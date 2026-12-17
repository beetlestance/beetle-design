/* The S3 blob store against a real S3-compatible service (a disposable MinIO in CI's ci/s3 job).
   Runs only when BEETLE_DESIGN_TEST_S3_ENDPOINT is set; credentials come from the SDK's chain
   (AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY). Each run makes its own bucket and deletes it. */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  type S3Client,
} from '@aws-sdk/client-s3';
import { checkUploadResponse } from '@beetle-design/contracts';
import { s3Client, type S3Settings } from '../src/adapters/blobs/s3-client.js';
import { s3BlobStore } from '../src/adapters/blobs/s3-blob-store.js';
import { copyBlobs } from '../src/adapters/blobs/copy-blobs.js';
import { fsBlobStore } from '../src/adapters/blobs/fs-blob-store.js';
import { sqliteBlobList } from '../src/adapters/sqlite/blob-list.js';
import { openBlobStore } from '../src/bootstrap/blob-store.js';
import { readConfig } from '../src/bootstrap/config.js';
import type { BlobStore } from '../src/ports/blob-store.js';
import { blobStoreContract } from './blob-store-contract.js';
import { sampleBundle, sha256, type FixtureFile } from './fixture.js';
import { browserHeaders, testInstallation, untilSettled } from './installation.js';

const endpoint = process.env.BEETLE_DESIGN_TEST_S3_ENDPOINT;
const skipped =
  'S3 integration skipped: set BEETLE_DESIGN_TEST_S3_ENDPOINT to an S3-compatible endpoint (a local MinIO)';
if (!endpoint) process.stderr.write(`${skipped}\n`);

const host = '127.0.0.1:4570';
const bucket = `bd-test-${randomBytes(6).toString('hex')}`;
const parts = { partBytes: 5 * 1024 * 1024, multipartFrom: 6 * 1024 * 1024 };
const env = {
  BEETLE_DESIGN_S3_BUCKET: bucket,
  BEETLE_DESIGN_S3_REGION: process.env.BEETLE_DESIGN_TEST_S3_REGION ?? 'us-east-1',
  BEETLE_DESIGN_S3_ENDPOINT: endpoint ?? '',
  BEETLE_DESIGN_S3_FORCE_PATH_STYLE: 'true',
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
};

async function keys(client: S3Client, prefix: string): Promise<string[]> {
  const listed = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }));
  return (listed.Contents ?? []).map((o) => o.Key as string);
}

type App = ReturnType<typeof testInstallation>['app'];

/** Pushes a bundle over the API and waits for its checks. */
async function push(app: App, token: string, files: FixtureFile[]) {
  const headers = { host, authorization: `Bearer ${token}` };
  const listing = files.map((f) => ({ path: f.path, size: f.bytes.length, sha256: sha256(f.bytes) }));
  const res = await app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: { files: listing } });
  const started = checkUploadResponse(res.json());
  if (!started.ok) throw new Error(started.errors.join());
  for (const sha of started.value.missing)
    await app.inject({
      method: 'PUT',
      url: `/api/v1/uploads/${started.value.id}/blobs/${sha}?offset=0`,
      headers: { ...headers, 'content-type': 'application/octet-stream' },
      payload: (files.find((f) => sha256(f.bytes) === sha) as FixtureFile).bytes,
    });
  await app.inject({ method: 'POST', url: `/api/v1/uploads/${started.value.id}/seal`, headers });
  return untilSettled(app, started.value.id, headers);
}

describe.skipIf(!endpoint)(endpoint ? 'S3 blob store against an S3-compatible service' : skipped, () => {
  let settings: S3Settings;
  let client: S3Client;
  const dirs: string[] = [];
  const tempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'beetle-design-s3-it-'));
    dirs.push(dir);
    return dir;
  };

  beforeAll(async () => {
    settings = readConfig(env).s3 as S3Settings;
    client = s3Client(settings);
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  });
  afterAll(async () => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    if (!client) return;
    for (const key of await keys(client, '')) await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    await client.send(new DeleteBucketCommand({ Bucket: bucket }));
  });

  describe('contract', () => {
    blobStoreContract(
      () =>
        s3BlobStore({
          client,
          settings: { bucket, prefix: `contract/${randomBytes(4).toString('hex')}` },
          dataDir: tempDir(),
          parts,
        }),
      { largeBytes: 11 * 1024 * 1024 },
    );
  });

  it('opens the configured bucket, and refuses a missing bucket and an unreachable endpoint', async () => {
    await expect(openBlobStore({ dataDir: tempDir(), s3: settings })).resolves.toBeDefined();
    await expect(
      openBlobStore({ dataDir: tempDir(), s3: { ...settings, bucket: `${bucket}-absent` } }),
    ).rejects.toThrow(
      `bucket "${bucket}-absent" at ${settings.endpoint?.origin} cannot be reached, NotFound (HTTP 404) after 1 attempt`,
    );
    const closed = { ...settings, endpoint: new URL('http://127.0.0.1:9') };
    await expect(openBlobStore({ dataDir: tempDir(), s3: closed }, { wait: async () => undefined })).rejects.toThrow(
      /at http:\/\/127\.0\.0\.1:9 cannot be reached, ECONNREFUSED after 2 attempts/,
    );
  }, 60_000);

  it('copies an installation’s blobs, then serves, pushes and removes from the bucket', async () => {
    const dir = tempDir();
    const before = testInstallation(dir, [host]);
    expect(await push(before.app, before.token, sampleBundle('r1').files)).toMatchObject({ state: 'sealed' });
    const list = sqliteBlobList(before.db);
    const total = await list.count();
    const prefix = `installation/${randomBytes(4).toString('hex')}`;
    const target: BlobStore = s3BlobStore({ client, settings: { bucket, prefix }, dataDir: dir, parts });
    const copy = () =>
      copyBlobs({ records: list.from(), total, source: fsBlobStore(dir), target, log: () => undefined });
    const first = await copy();
    expect(first).toMatchObject({ copied: total, present: 0, missing: 0, failed: 0 });
    expect(await copy()).toMatchObject({ copied: 0, present: total, missing: 0, failed: 0 });
    before.db.close();

    const after = testInstallation(dir, [host], { blobs: target });
    const browser = await browserHeaders(after.app, host);
    const shot = sampleBundle('r1').files[1] as FixtureFile;
    const served = await after.app.inject({ url: `/api/v1/blobs/${sha256(shot.bytes)}`, headers: browser });
    expect(served.statusCode).toBe(200);
    expect(served.rawPayload.equals(shot.bytes)).toBe(true);
    expect(await push(after.app, after.token, sampleBundle('r2', 3).files)).toMatchObject({ state: 'sealed' });
    expect((await keys(client, `${prefix}/blobs/`)).length).toBeGreaterThan(first.copied);
    const removed = await after.app.inject({ method: 'DELETE', url: '/api/v1/projects/sample-app', headers: browser });
    expect(removed.statusCode).toBe(204);
    expect(await keys(client, `${prefix}/blobs/`)).toEqual([]);
    after.db.close();
  }, 60_000);
});
