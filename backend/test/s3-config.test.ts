/* S3 settings at startup, and a push whose upload to the bucket fails part way. */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkUploadResponse } from '@beetle-design/contracts';
import { readConfig } from '../src/bootstrap/config.js';
import { describeBlobs } from '../src/bootstrap/blob-store.js';
import { s3BlobStore } from '../src/adapters/blobs/s3-blob-store.js';
import { sha256 } from './fixture.js';
import { testInstallation } from './installation.js';
import { s3Double, sdkError } from './s3-double.js';

const s3 = { BEETLE_DESIGN_S3_BUCKET: 'design-blobs', BEETLE_DESIGN_S3_REGION: 'eu-west-1' };

describe('S3 settings', () => {
  it('leaves blobs on the data volume when no bucket is set, empty values included', () => {
    const config = readConfig({ BEETLE_DESIGN_S3_BUCKET: '', BEETLE_DESIGN_S3_PREFIX: ' ' });
    expect(config.s3).toBeUndefined();
    expect(describeBlobs(config)).toBe('Blobs are stored on the data volume.');
  });

  it('reads a complete configuration', () => {
    const config = readConfig({
      ...s3,
      BEETLE_DESIGN_S3_ENDPOINT: 'https://objects.example.test:9000',
      BEETLE_DESIGN_S3_PREFIX: 'teams/design',
      BEETLE_DESIGN_S3_FORCE_PATH_STYLE: 'true',
    });
    expect(config.s3).toMatchObject({ bucket: 'design-blobs', region: 'eu-west-1', prefix: 'teams/design' });
    expect(config.s3?.forcePathStyle).toBe(true);
    expect(config.s3?.endpoint?.origin).toBe('https://objects.example.test:9000');
    expect(describeBlobs(config)).toBe(
      'Blobs are stored in S3-compatible storage: bucket "design-blobs" at https://objects.example.test:9000, prefix "teams/design/".',
    );
  });

  it.each([
    [
      { BEETLE_DESIGN_S3_REGION: 'eu-west-1' },
      'BEETLE_DESIGN_S3_BUCKET is required when BEETLE_DESIGN_S3_REGION is set',
    ],
    [{ BEETLE_DESIGN_S3_BUCKET: 'design-blobs' }, 'BEETLE_DESIGN_S3_REGION is required'],
    [{ ...s3, BEETLE_DESIGN_S3_BUCKET: 'Design_Blobs' }, 'BEETLE_DESIGN_S3_BUCKET must be'],
    [{ ...s3, BEETLE_DESIGN_S3_REGION: 'EU West' }, 'BEETLE_DESIGN_S3_REGION must be'],
    [{ ...s3, BEETLE_DESIGN_S3_ENDPOINT: 'ftp://objects.example.test' }, 'BEETLE_DESIGN_S3_ENDPOINT must be'],
    [{ ...s3, BEETLE_DESIGN_S3_ENDPOINT: 'https://objects.example.test/path' }, 'BEETLE_DESIGN_S3_ENDPOINT must be'],
    [{ ...s3, BEETLE_DESIGN_S3_PREFIX: '/leading' }, 'BEETLE_DESIGN_S3_PREFIX must be'],
    [{ ...s3, BEETLE_DESIGN_S3_PREFIX: 'a/../b' }, 'BEETLE_DESIGN_S3_PREFIX must be'],
    [{ ...s3, BEETLE_DESIGN_S3_FORCE_PATH_STYLE: 'yes' }, 'BEETLE_DESIGN_S3_FORCE_PATH_STYLE must be true or false'],
    [{ ...s3, AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE' }, 'AWS_SECRET_ACCESS_KEY is required when AWS_ACCESS_KEY_ID is set'],
    [{ ...s3, AWS_SECRET_ACCESS_KEY: 'example-secret' }, 'AWS_ACCESS_KEY_ID is required'],
  ])('refuses %o naming the setting', (env, message) => {
    expect(() => readConfig(env)).toThrow(message);
  });

  it('never repeats an endpoint that carries credentials', () => {
    const env = { ...s3, BEETLE_DESIGN_S3_ENDPOINT: 'https://key:example-secret@objects.example.test' };
    expect(() => readConfig(env)).toThrow('without credentials');
    expect(() => readConfig(env)).not.toThrow('example-secret');
  });
});

describe('a push while the bucket fails', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'beetle-design-s3-push-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('records nothing until the object is stored, and the resent chunk publishes it', async () => {
    const double = s3Double();
    const blobs = s3BlobStore({ client: double.client, settings: { bucket: 'b', prefix: '' }, dataDir: dir });
    const { app, token, db } = testInstallation(dir, ['127.0.0.1:4570'], { blobs });
    const bytes = randomBytes(1000);
    const sha = sha256(bytes);
    const headers = { host: '127.0.0.1:4570', authorization: `Bearer ${token}` };
    const files = [{ path: 'manifest.json', size: bytes.length, sha256: sha }];
    const started = checkUploadResponse(
      (await app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: { files } })).json(),
    );
    if (!started.ok) throw new Error(started.errors.join());
    const send = (part: Buffer, offset: number) =>
      app.inject({
        method: 'PUT',
        url: `/api/v1/uploads/${started.value.id}/blobs/${sha}?offset=${offset}`,
        headers: { ...headers, 'content-type': 'application/octet-stream' },
        payload: part,
      });
    expect((await send(bytes.subarray(0, 600), 0)).json()).toMatchObject({ offset: 600, complete: false });
    double.fail = (name) => (name === 'PutObjectCommand' ? sdkError('ServiceUnavailable', 503) : undefined);
    expect((await send(bytes.subarray(600), 600)).statusCode).toBe(500);
    expect(db.prepare('SELECT count(*) AS n FROM blobs').get()).toEqual({ n: 0 });
    double.fail = () => undefined;
    expect((await send(bytes.subarray(600), 600)).json()).toMatchObject({ offset: 1000, complete: true });
    expect(db.prepare('SELECT count(*) AS n FROM blobs').get()).toEqual({ n: 1 });
    expect(double.objects.get(`blobs/${sha}`)?.equals(bytes)).toBe(true);
    db.close();
  });
});
