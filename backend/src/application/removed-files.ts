/* The files of what a removal deleted, taken off storage after the request has been answered: in a
   bucket, thousands of them take minutes. What a stopping or killed process leaves has no record any
   more, so the unused-files sweep takes it (sweep-unused.ts). */
import { deleteUnusedBlobs } from './blob-lock.js';
import type { UploadDeps } from './deps.js';

export interface RemovedFiles {
  /** Starts deleting these, and returns at once; a failure is reported. */
  delete(orphans: readonly string[]): void;
  /** Starts no further file, and ends once those under way have. */
  stop(): Promise<void>;
}

export function removedFiles(deps: Pick<UploadDeps, 'uploads' | 'blobs' | 'runtime'>): RemovedFiles {
  let stopping = false;
  const running = new Set<Promise<void>>();
  return {
    delete: (orphans) => {
      const task: Promise<void> = deleteUnusedBlobs(deps, orphans, () => stopping)
        .catch((error: unknown) => deps.runtime.report('deleting removed files', error))
        .finally(() => running.delete(task));
      running.add(task);
    },
    stop: async () => {
      stopping = true;
      await Promise.all(running);
    },
  };
}
