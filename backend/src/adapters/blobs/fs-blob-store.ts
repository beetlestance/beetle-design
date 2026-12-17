/* Blobs on the data volume: blobs/sha256/ab/cd/<hash>, written once by rename from
   staging/<upload>/<hash>.part on the same filesystem, so a reader never sees half a file. */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { BlobStore } from '../../ports/blob-store.js';
import { checkedHash, fileHash, fileSize, staging } from './staging.js';

export function fsBlobStore(dataDir: string): BlobStore {
  const blobPath = (sha: string) => {
    checkedHash(sha);
    return join(dataDir, 'blobs', 'sha256', sha.slice(0, 2), sha.slice(2, 4), sha);
  };
  const stage = staging(dataDir);

  return {
    staged: stage.staged,
    sameAt: stage.sameAt,
    append: stage.append,
    discard: stage.discard,
    publish: async (upload, sha) => {
      const staged = stage.part(upload, sha);
      if ((await fileHash(staged)) !== sha) {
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
    size: (sha) => fileSize(blobPath(sha)),
    remove: (sha) => rm(blobPath(sha), { force: true }),
    put: async (bytes) => {
      const sha = createHash('sha256').update(bytes).digest('hex');
      if ((await fileSize(blobPath(sha))) === bytes.length) return sha;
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
