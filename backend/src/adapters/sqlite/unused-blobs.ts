/* The unused-files sweep's records: old blob records nothing names, deleted one hash per
   transaction with the removals' rules (./orphans.ts), and which uploads are open. */
import type { DatabaseSync } from 'node:sqlite';
import type { DroppedBlob, UnusedBlobRecords } from '../../ports/unused-blobs.js';
import { blobOrphans, namedBy } from './orphans.js';
import { transaction } from './transaction.js';

function statements(db: DatabaseSync) {
  return {
    candidates: db.prepare(
      `SELECT sha256 FROM blobs b WHERE created_at < ?1 AND sha256 > ?2 AND NOT EXISTS (${namedBy('b.sha256')})
       ORDER BY sha256 LIMIT ?3`,
    ),
    old: db.prepare('SELECT 1 FROM blobs WHERE sha256 = ? AND created_at < ?'),
    // The blob and the thumbnail its image record names: the records a drop can delete.
    sizes: db.prepare(
      `SELECT sha256, size FROM blobs
       WHERE sha256 = ?1 OR sha256 = (SELECT thumbnail_sha256 FROM images WHERE sha256 = ?1)`,
    ),
    state: db.prepare('SELECT state FROM uploads WHERE id = ?'),
    orphans: blobOrphans(db),
  };
}

export function sqliteUnusedBlobs(db: DatabaseSync): UnusedBlobRecords {
  const q = statements(db);
  return {
    candidates: async (before, after, page) =>
      (q.candidates.all(before, after, page) as { sha256: string }[]).map((row) => row.sha256),
    drop: async (sha, before) =>
      transaction(db, (): DroppedBlob[] => {
        if (q.old.get(sha, before) === undefined) return [];
        const sizes = new Map((q.sizes.all(sha) as unknown as DroppedBlob[]).map((r) => [r.sha256, Number(r.size)]));
        return q.orphans([sha]).map((dropped) => ({ sha256: dropped, size: sizes.get(dropped) ?? 0 }));
      }),
    open: async (ids) =>
      new Set(ids.filter((id) => (q.state.get(id) as { state: string } | undefined)?.state === 'open')),
  };
}
