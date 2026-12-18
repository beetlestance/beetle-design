/* Per-upload staging on the data volume, shared by every blob store: staging/<upload>/<hash>.part
   keeps the bytes received so far, so an interrupted push resumes at its offset. */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, open, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { BlobStore, StagingFolder } from '../../ports/blob-store.js';

const hex = /^[0-9a-f]{64}$/;
const uploadId = /^[0-9a-f]{32}$/;

/** Refuses anything but a lowercase SHA-256, so a hash can never name a path or key elsewhere. */
export function checkedHash(sha: string): string {
  if (!hex.test(sha)) throw new Error('invalid blob hash');
  return sha;
}

/** A file's size in bytes, or 0 when it is not there. */
export const fileSize = (path: string): Promise<number> =>
  stat(path).then(
    (s) => s.size,
    () => 0,
  );

/** The SHA-256 of a file, read as a stream. */
export const fileHash = (path: string): Promise<string> =>
  new Promise<string>((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (d) => hash.update(d))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });

/** The folder's newest change and the bytes of the files directly in it; undefined once gone. */
async function folderOf(dir: string, upload: string): Promise<StagingFolder | undefined> {
  try {
    let modified = (await stat(dir)).mtimeMs;
    let bytes = 0;
    for (const name of await readdir(dir)) {
      const file = await stat(join(dir, name)).catch(() => undefined);
      if (!file) continue;
      modified = Math.max(modified, file.mtimeMs);
      if (file.isFile()) bytes += file.size;
    }
    return { upload, modified: new Date(modified), bytes };
  } catch {
    return undefined;
  }
}

export type Staging = Pick<BlobStore, 'staged' | 'sameAt' | 'append' | 'discard' | 'stagingFolders'> & {
  /** Where a blob's staged bytes are. */
  part(upload: string, sha: string): string;
};

export function staging(dataDir: string): Staging {
  const stageDir = (upload: string) => {
    if (!uploadId.test(upload)) throw new Error('invalid upload id');
    return join(dataDir, 'staging', upload);
  };
  const part = (upload: string, sha: string) => join(stageDir(upload), `${checkedHash(sha)}.part`);
  return {
    part,
    staged: (upload, sha) => fileSize(part(upload, sha)),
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
      return fileSize(part(upload, sha));
    },
    discard: (upload) => rm(stageDir(upload), { recursive: true, force: true }),
    // Only upload ids: import-, restore-, backup- and made/ belong to other owners.
    stagingFolders: async function* () {
      const names = await readdir(join(dataDir, 'staging')).catch(() => [] as string[]);
      for (const name of names.filter((n) => uploadId.test(n))) {
        const folder = await folderOf(stageDir(name), name);
        if (folder) yield folder;
      }
    },
  };
}
