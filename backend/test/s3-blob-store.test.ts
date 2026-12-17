/* The S3 blob store's own behaviour and error paths, against an in-memory client double. The same
   store runs the shared contract against MinIO in s3-integration.test.ts. */
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { s3BlobStore, blobKey } from '../src/adapters/blobs/s3-blob-store.js';
import { checkBucket, errorCode } from '../src/adapters/blobs/s3-client.js';
import { copyBlobs, describeCopy } from '../src/adapters/blobs/copy-blobs.js';
import { fsBlobStore } from '../src/adapters/blobs/fs-blob-store.js';
import { blobStoreContract } from './blob-store-contract.js';
import { s3Double, sdkError, type S3Double } from './s3-double.js';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const upload = 'a'.repeat(32);
const parts = { partBytes: 1024, multipartFrom: 2048 };
const settings = { bucket: 'design-test', prefix: 'team/design' };
let dir: string;
let s3: S3Double;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-s3-'));
  s3 = s3Double();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const store = () => s3BlobStore({ client: s3.client, settings, dataDir: dir, parts });

describe('S3 blob store against a client double', () => {
  blobStoreContract(store, { largeBytes: 5000 });
});

describe('S3 blob store', () => {
  it('keeps blobs at <prefix>/blobs/<sha256>, or blobs/<sha256> without a prefix', async () => {
    const bytes = randomBytes(64);
    await store().put(bytes);
    expect([...s3.objects.keys()]).toEqual([`team/design/blobs/${sha(bytes)}`]);
    expect(blobKey('', sha(bytes))).toBe(`blobs/${sha(bytes)}`);
    expect(() => blobKey('', 'ABC')).toThrow('invalid blob hash');
  });

  it('treats an object already at the key as published, without writing it again', async () => {
    const bytes = randomBytes(100);
    s3.objects.set(`team/design/blobs/${sha(bytes)}`, bytes);
    const blobs = store();
    await blobs.append(upload, sha(bytes), bytes);
    expect(await blobs.publish(upload, sha(bytes))).toBe(true);
    expect(s3.sent).not.toContain('PutObjectCommand');
    expect(await blobs.staged(upload, sha(bytes))).toBe(0);
  });

  it('keeps the staged file when the upload fails, so resending publishes it', async () => {
    const bytes = randomBytes(100);
    const blobs = store();
    await blobs.append(upload, sha(bytes), bytes);
    s3.fail = (name) => (name === 'PutObjectCommand' ? sdkError('SlowDown', 503) : undefined);
    await expect(blobs.publish(upload, sha(bytes))).rejects.toThrow('SlowDown');
    expect(s3.objects.size).toBe(0);
    expect(await blobs.staged(upload, sha(bytes))).toBe(100);
    s3.fail = () => undefined;
    expect(await blobs.publish(upload, sha(bytes))).toBe(true);
    expect(s3.objects.get(`team/design/blobs/${sha(bytes)}`)?.equals(bytes)).toBe(true);
  });

  it('uploads large files in parts, and aborts the upload when a part fails', async () => {
    const bytes = randomBytes(2500);
    const blobs = store();
    await blobs.append(upload, sha(bytes), bytes);
    s3.fail = (name, input) =>
      name === 'UploadPartCommand' && input.PartNumber === 2 ? sdkError('InternalError', 500) : undefined;
    await expect(blobs.publish(upload, sha(bytes))).rejects.toThrow('InternalError');
    expect(s3.sent).toContain('AbortMultipartUploadCommand');
    expect(s3.objects.size).toBe(0);
    s3.fail = () => undefined;
    s3.sent.length = 0;
    expect(await blobs.publish(upload, sha(bytes))).toBe(true);
    expect(s3.sent.filter((name) => name === 'UploadPartCommand')).toHaveLength(3);
    expect(sha(await blobs.read(sha(bytes)))).toBe(sha(bytes));
  });

  it('refuses an object the provider stored at another size', async () => {
    const bytes = randomBytes(100);
    const blobs = store();
    await blobs.append(upload, sha(bytes), bytes);
    const send = s3.client.send.bind(s3.client);
    s3.client.send = (async (command: { constructor: { name: string } }) => {
      const answer: unknown = await send(command as never);
      return command.constructor.name === 'HeadObjectCommand' && s3.objects.size ? { ContentLength: 99 } : answer;
    }) as never;
    await expect(blobs.publish(upload, sha(bytes))).rejects.toThrow('stored object has 99 bytes, expected 100');
    expect(await blobs.staged(upload, sha(bytes))).toBe(100);
  });

  it('reports a failed read and tolerates removing a blob already gone', async () => {
    const blobs = store();
    s3.fail = (name) => (name === 'DeleteObjectCommand' ? sdkError('NoSuchKey', 404) : undefined);
    await blobs.remove(sha(randomBytes(4)));
    s3.fail = (name) => (name === 'HeadObjectCommand' ? sdkError('AccessDenied', 403) : undefined);
    await expect(blobs.size(sha(randomBytes(4)))).rejects.toThrow('AccessDenied');
    expect(await store().head(sha(randomBytes(4)), 0)).toHaveLength(0);
  });

  it('answers head on an empty object with no bytes', async () => {
    s3.objects.set(`team/design/blobs/${sha(new Uint8Array(0))}`, Buffer.alloc(0));
    expect(await store().head(sha(new Uint8Array(0)), 12)).toHaveLength(0);
  });
});

describe('bucket check at startup', () => {
  const location = { ...settings, region: 'eu-west-1', forcePathStyle: false };
  const noWait = { wait: async () => undefined };

  it('tries again after a network error, then answers', async () => {
    let calls = 0;
    s3.fail = () => (++calls === 1 ? Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) : undefined);
    await checkBucket(s3.client, location, noWait);
    expect(calls).toBe(2);
  });

  it('gives up after its attempts, naming the bucket and the error code but no message', async () => {
    s3.fail = () => Object.assign(new Error('connect ECONNREFUSED secret-in-message'), { code: 'ECONNREFUSED' });
    const failure = checkBucket(s3.client, { ...location, endpoint: new URL('https://objects.example.test') }, noWait);
    await expect(failure).rejects.toThrow(
      'S3 storage (BEETLE_DESIGN_S3_BUCKET): bucket "design-test" at https://objects.example.test cannot be reached, ECONNREFUSED after 2 attempts',
    );
    await expect(failure).rejects.not.toThrow('secret-in-message');
  });

  it('fails at once when the provider refuses', async () => {
    s3.fail = () => sdkError('Forbidden', 403);
    await expect(checkBucket(s3.client, location, noWait)).rejects.toThrow(
      'bucket "design-test" at AWS region eu-west-1 cannot be reached, Forbidden (HTTP 403) after 1 attempt',
    );
    expect(s3.sent).toHaveLength(1);
  });

  it('describes errors by code only', () => {
    expect(errorCode(sdkError('NoSuchBucket', 404))).toBe('NoSuchBucket (HTTP 404)');
    expect(errorCode(new Error('plain'))).toBe('UnknownError');
    expect(errorCode({ name: 'has spaces and secrets' })).toBe('UnknownError');
  });
});

describe('copying blobs to the bucket', () => {
  it('copies, verifies, resumes, and counts what cannot be copied', async () => {
    const source = fsBlobStore(dir);
    const kept = [randomBytes(40), randomBytes(3000)];
    for (const bytes of kept) await source.put(bytes);
    const records = [
      ...kept.map((b) => ({ sha256: sha(b), size: b.length })),
      { sha256: sha(randomBytes(8)), size: 8 },
    ];
    const lines: string[] = [];
    const run = () =>
      copyBlobs({
        records: (async function* () {
          yield* records;
        })(),
        total: 3,
        source,
        target: store(),
        log: (l) => lines.push(l),
      });
    const first = await run();
    expect(first).toEqual({ total: 3, copied: 2, present: 0, missing: 1, failed: 0 });
    expect(describeCopy(first).complete).toBe(false);
    expect(lines.some((l) => l.includes('missing or damaged'))).toBe(true);
    records.pop();
    const again = await run();
    expect(again).toMatchObject({ copied: 0, present: 2, missing: 0, failed: 0 });
    expect(describeCopy(again).complete).toBe(true);
    s3.fail = (name) => (name === 'GetObjectCommand' ? sdkError('SlowDown', 503) : undefined);
    expect(await run()).toMatchObject({ present: 0, failed: 2 });
  });
});
