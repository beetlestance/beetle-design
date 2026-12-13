/* Blobs on the data volume: blobs/sha256/ab/cd/<hash>, written once by rename from
   staging/<upload>/<hash>.part on the same filesystem, so a reader never sees half a file. */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { BlobStore } from '../../ports/blob-store.js';

const hex = /^[0-9a-f]{64}$/;
const uploadId = /^[0-9a-f]{32}$/;

export function fsBlobStore(dataDir: string): BlobStore {
  const blobPath = (sha: string) => {
    if (!hex.test(sha)) throw new Error('invalid blob hash');
    return join(dataDir, 'blobs', 'sha256', sha.slice(0, 2), sha.slice(2, 4), sha);
  };
  const stageDir = (upload: string) => {
    if (!uploadId.test(upload)) throw new Error('invalid upload id');
    return join(dataDir, 'staging', upload);
  };
  const part = (upload: string, sha: string) => join(stageDir(upload), `${blobPath(sha).slice(-64)}.part`);
  const size = (path: string) =>
    stat(path).then(
      (s) => s.size,
      () => 0,
    );
  const hashOf = (path: string) =>
    new Promise<string>((resolve, reject) => {
      const hash = createHash('sha256');
      createReadStream(path)
        .on('data', (d) => hash.update(d))
        .on('error', reject)
        .on('end', () => resolve(hash.digest('hex')));
    });

  return {
    staged: (upload, sha) => size(part(upload, sha)),
    sameAt: async (upload, sha, offset, bytes) => {
      const file = await open(part(upload, sha), 'r');
      try {
        const existing = Buffer.alloc(bytes.length);
        await file.read(existing, 0, bytes.length, offset);
        return existing.equals(bytes);
      } finally {
        await file.close();
      }
    },
    append: async (upload, sha, bytes) => {
      await mkdir(stageDir(upload), { recursive: true, mode: 0o700 });
      await appendFile(part(upload, sha), bytes, { mode: 0o600 });
      return size(part(upload, sha));
    },
    publish: async (upload, sha) => {
      const staged = part(upload, sha);
      if ((await hashOf(staged)) !== sha) {
        await rm(staged, { force: true });
        return false;
      }
      await mkdir(dirname(blobPath(sha)), { recursive: true, mode: 0o700 });
      await rename(staged, blobPath(sha));
      return true;
    },
    head: async (sha, bytes) => {
      const file = await open(blobPath(sha), 'r');
      try {
        const buffer = Buffer.alloc(bytes);
        const { bytesRead } = await file.read(buffer, 0, bytes, 0);
        return buffer.subarray(0, bytesRead);
      } finally {
        await file.close();
      }
    },
    read: (sha) => readFile(blobPath(sha)),
    stream: (sha) => createReadStream(blobPath(sha), { highWaterMark: 256 * 1024 }),
    size: (sha) => size(blobPath(sha)),
    remove: (sha) => rm(blobPath(sha), { force: true }),
    discard: (upload) => rm(stageDir(upload), { recursive: true, force: true }),
    put: async (bytes) => {
      const sha = createHash('sha256').update(bytes).digest('hex');
      if ((await size(blobPath(sha))) === bytes.length) return sha;
      const made = join(dataDir, 'staging', 'made');
      const temp = join(made, `${randomBytes(8).toString('hex')}.part`);
      await mkdir(made, { recursive: true, mode: 0o700 });
      await writeFile(temp, bytes, { mode: 0o600 });
      await mkdir(dirname(blobPath(sha)), { recursive: true, mode: 0o700 });
      await rename(temp, blobPath(sha));
      return sha;
    },
  };
}
