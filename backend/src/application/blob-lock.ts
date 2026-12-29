import type { BlobStore } from '../ports/blob-store.js';
import type { UploadStore } from '../ports/upload-store.js';
import { inParallel } from './in-parallel.js';
import { keyedLock } from './keyed-lock.js';

/** One task per blob hash at a time: publishing a blob's bytes and deleting an unused blob never
    interleave, so a removal cannot delete a file another upload has just stored. */
export const blobLock = keyedLock();

/** Deletes from disk the blobs whose records a removal deleted. Each runs under its hash's lock,
    and a blob stored again since the records were deleted belongs to a newer upload: it stays. */
export async function deleteUnusedBlobs(
  deps: { uploads: Pick<UploadStore, 'knownBlobs'>; blobs: Pick<BlobStore, 'remove'> },
  orphans: readonly string[],
  stopping: () => boolean = () => false,
): Promise<void> {
  await inParallel(orphans, (sha) =>
    blobLock(sha, async () => {
      if (stopping()) return;
      if (!(await deps.uploads.knownBlobs([sha])).has(sha)) await deps.blobs.remove(sha);
    }),
  );
}
