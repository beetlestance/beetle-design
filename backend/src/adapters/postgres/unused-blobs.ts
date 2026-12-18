/* The unused-files sweep's records; the same rules as adapters/sqlite/unused-blobs.ts. Each drop
   is one transaction holding the write lock. */
import type pg from 'pg';
import type { DroppedBlob, UnusedBlobRecords } from '../../ports/unused-blobs.js';
import { namedBy } from '../sqlite/orphans.js';
import { blobOrphans } from './orphans.js';
import { one, rows, transaction } from './sql.js';

const q = {
  candidates: `SELECT sha256 FROM blobs b WHERE created_at < $1 AND sha256 > $2 AND NOT EXISTS (${namedBy('b.sha256')})
               ORDER BY sha256 LIMIT $3`,
  old: 'SELECT 1 FROM blobs WHERE sha256 = $1 AND created_at < $2',
  sizes: `SELECT sha256, size FROM blobs
          WHERE sha256 = $1 OR sha256 = (SELECT thumbnail_sha256 FROM images WHERE sha256 = $1)`,
  open: "SELECT id FROM uploads WHERE id = ANY($1) AND state = 'open'",
};

export function postgresUnusedBlobs(pool: pg.Pool): UnusedBlobRecords {
  return {
    candidates: async (before, after, page) =>
      (await rows<{ sha256: string }>(pool, q.candidates, [before, after, page])).map((row) => row.sha256),
    drop: (sha, before) =>
      transaction(pool, async (sql): Promise<DroppedBlob[]> => {
        if ((await one(sql, q.old, [sha, before])) === undefined) return [];
        const sizes = new Map(
          (await rows<{ sha256: string; size: string | number }>(sql, q.sizes, [sha])).map((r) => [
            r.sha256,
            Number(r.size),
          ]),
        );
        return (await blobOrphans(sql, [sha])).map((dropped) => ({ sha256: dropped, size: sizes.get(dropped) ?? 0 }));
      }),
    open: async (ids) => new Set((await rows<{ id: string }>(pool, q.open, [[...ids]])).map((row) => row.id)),
  };
}
