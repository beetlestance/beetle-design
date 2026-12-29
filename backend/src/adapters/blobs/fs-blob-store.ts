/* Blobs on the data volume: blobs/sha256/ab/cd/<hash>, written once by rename from
   staging/<upload>/<hash>.part on the same filesystem, so a reader never sees half a file. */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { BlobStore, StoredBlob } from '../../ports/blob-store.js';
import { checkedHash, fileHash, fileSize, staging } from './staging.js';

const pair = /^[0-9a-f]{2}$/;
const hash = /^[0-9a-f]{64}$/;

/** The names in a folder that match, sorted; none when the folder is not there. */
const entries = async (dir: string, match: RegExp) =>
  (await readdir(dir).catch(() => [] as string[])).filter((name) => match.test(name)).sort();

/** Every regular file at blobs/sha256/ab/cd/<hash> whose name and folders agree; anything else
    there (a link, a partial copy, a stray name) is left alone. */
async function* listBlobs(root: string): AsyncIterable<StoredBlob> {
  for (const ab of await entries(root, pair))
    for (const cd of await entries(join(root, ab), pair))
      for (const sha256 of await entries(join(root, ab, cd), hash)) {
        if (!sha256.startsWith(ab + cd)) continue;
        const file = await lstat(join(root, ab, cd, sha256)).catch(() => undefined);
        if (file?.isFile()) yield { sha256, size: file.size, modified: file.mtime };
      }
}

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
    stagingFolders: stage.stagingFolders,
    list: () => listBlobs(join(dataDir, 'blobs', 'sha256')),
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
    open: async (sha) => {
      const { size } = await stat(blobPath(sha));
      return { size, bytes: createReadStream(blobPath(sha), { highWaterMark: 256 * 1024 }) };
    },
    size: (sha) => fileSize(blobPath(sha)),
    remove: (sha) => rm(blobPath(sha), { force: true }),
    put: async (bytes) => {
      const sha = createHash('sha256').update(bytes).digest('hex');
      if ((await fileSize(blobPath(sha))) === bytes.length) return { sha256: sha, written: false };
      const made = join(dataDir, 'staging', 'made');
      const temp = join(made, `${randomBytes(8).toString('hex')}.part`);
      await mkdir(made, { recursive: true, mode: 0o700 });
      await writeFile(temp, bytes, { mode: 0o600 });
      await mkdir(dirname(blobPath(sha)), { recursive: true, mode: 0o700 });
      await rename(temp, blobPath(sha));
      return { sha256: sha, written: true };
    },
  };
}
