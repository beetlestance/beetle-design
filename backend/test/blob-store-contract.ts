/* What every BlobStore promises, run against the data volume (blob-store.test.ts) and against an
   S3-compatible bucket (s3-integration.test.ts). `make` gives a fresh, empty store each test. */
import { createHash, randomBytes } from 'node:crypto';
import type { BlobStore } from '../src/ports/blob-store.js';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const uploadId = () => randomBytes(16).toString('hex');

async function collect(stream: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  for await (const part of stream) parts.push(part);
  return Buffer.concat(parts);
}

/** Stages `bytes` for one upload in `chunk`-sized appends, as receive-chunk does. */
async function stage(store: BlobStore, upload: string, bytes: Uint8Array, chunk = 1024 * 1024) {
  for (let offset = 0; offset < bytes.length; offset += chunk)
    await store.append(upload, sha(bytes), bytes.subarray(offset, offset + chunk));
}

export interface ContractOptions {
  /** A blob size that takes the store's large-file path (multipart for S3). */
  largeBytes: number;
}

export function blobStoreContract(make: () => BlobStore, options: ContractOptions): void {
  let store: BlobStore;
  beforeEach(() => {
    store = make();
  });

  it('stages bytes resumably, publishes a verified blob and drops its staging', async () => {
    const bytes = randomBytes(3000);
    const upload = uploadId();
    expect(await store.staged(upload, sha(bytes))).toBe(0);
    expect(await store.append(upload, sha(bytes), bytes.subarray(0, 1000))).toBe(1000);
    expect(await store.sameAt(upload, sha(bytes), 500, bytes.subarray(500, 1000))).toBe(true);
    expect(await store.sameAt(upload, sha(bytes), 500, randomBytes(500))).toBe(false);
    expect(await store.append(upload, sha(bytes), bytes.subarray(1000))).toBe(3000);
    expect(await store.publish(upload, sha(bytes))).toBe(true);
    expect(await store.staged(upload, sha(bytes))).toBe(0);
    expect(await store.size(sha(bytes))).toBe(3000);
    expect(Buffer.from(await store.read(sha(bytes))).equals(bytes)).toBe(true);
    expect(Buffer.from(await store.head(sha(bytes), 8)).equals(bytes.subarray(0, 8))).toBe(true);
    expect((await collect(store.stream(sha(bytes)))).equals(bytes)).toBe(true);
  });

  it('refuses bytes that do not hash to their name and drops them', async () => {
    const bytes = randomBytes(500);
    const claimed = sha(randomBytes(500));
    const upload = uploadId();
    await store.append(upload, claimed, bytes);
    expect(await store.publish(upload, claimed)).toBe(false);
    expect(await store.staged(upload, claimed)).toBe(0);
    expect(await store.size(claimed)).toBe(0);
  });

  it('publishes the same blob from two uploads (content-addressed)', async () => {
    const bytes = randomBytes(700);
    const [a, b] = [uploadId(), uploadId()];
    await stage(store, a, bytes);
    await stage(store, b, bytes);
    expect(await store.publish(a, sha(bytes))).toBe(true);
    expect(await store.publish(b, sha(bytes))).toBe(true);
    expect(await store.staged(b, sha(bytes))).toBe(0);
    expect(Buffer.from(await store.read(sha(bytes))).equals(bytes)).toBe(true);
  });

  it('publishes a large blob whole', async () => {
    const bytes = randomBytes(options.largeBytes);
    const upload = uploadId();
    await stage(store, upload, bytes, 4 * 1024 * 1024);
    expect(await store.publish(upload, sha(bytes))).toBe(true);
    expect(await store.size(sha(bytes))).toBe(bytes.length);
    expect(sha(await collect(store.stream(sha(bytes))))).toBe(sha(bytes));
  });

  it('answers head with at most the blob, and missing blobs as size 0 or an error', async () => {
    const bytes = randomBytes(10);
    const name = await store.put(bytes);
    expect(name).toBe(sha(bytes));
    expect(Buffer.from(await store.head(name, 64)).equals(bytes)).toBe(true);
    const absent = sha(randomBytes(32));
    expect(await store.size(absent)).toBe(0);
    await expect(store.read(absent)).rejects.toThrow();
    await expect(collect(store.stream(absent))).rejects.toThrow();
  });

  it('puts bytes once, and removes a blob, gone or not', async () => {
    const bytes = randomBytes(256);
    expect(await store.put(bytes)).toBe(sha(bytes));
    expect(await store.put(bytes)).toBe(sha(bytes));
    expect(Buffer.from(await store.read(sha(bytes))).equals(bytes)).toBe(true);
    await store.remove(sha(bytes));
    expect(await store.size(sha(bytes))).toBe(0);
    await store.remove(sha(bytes));
  });

  it('discards an upload’s staging and refuses hashes that are not SHA-256', async () => {
    const bytes = randomBytes(100);
    const upload = uploadId();
    await store.append(upload, sha(bytes), bytes);
    await store.discard(upload);
    expect(await store.staged(upload, sha(bytes))).toBe(0);
    await expect(async () => store.size('../../etc/passwd')).rejects.toThrow('invalid blob hash');
    await expect(async () => store.append('not-an-upload', sha(bytes), bytes)).rejects.toThrow('invalid upload id');
  });
}
