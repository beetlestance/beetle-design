/* Every committed blob the database records (bundle files and thumbnails), in hash order, a page
   at a time: what the copy tool moves to S3-compatible storage. Reads only. */
import type { DatabaseSync } from 'node:sqlite';

export interface BlobRecord {
  sha256: string;
  size: number;
}

export interface BlobList {
  count(): Promise<number>;
  /** Records after `after` (exclusive) in hash order, `page` at a time. */
  from(after?: string, page?: number): AsyncIterable<BlobRecord>;
}

export function sqliteBlobList(db: DatabaseSync): BlobList {
  const total = db.prepare('SELECT count(*) AS n FROM blobs');
  const next = db.prepare('SELECT sha256, size FROM blobs WHERE sha256 > ? ORDER BY sha256 LIMIT ?');
  return {
    count: async () => Number((total.get() as { n: number }).n),
    from: async function* (after = '', page = 500) {
      for (let cursor = after; ;) {
        const rows = next.all(cursor, page) as unknown as BlobRecord[];
        yield* rows;
        if (rows.length < page) return;
        cursor = (rows[rows.length - 1] as BlobRecord).sha256;
      }
    },
  };
}
