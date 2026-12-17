/* Every committed blob the database records, in hash order, a page at a time: what the copy tool
   moves to S3-compatible storage. Reads only; as adapters/sqlite/blob-list.ts. */
import type pg from 'pg';
import type { BlobList, BlobRecord } from '../sqlite/blob-list.js';
import { one, rows } from './sql.js';

export function postgresBlobList(pool: pg.Pool): BlobList {
  return {
    count: async () => (await one<{ n: number }>(pool, 'SELECT count(*) AS n FROM blobs'))?.n ?? 0,
    from: async function* (after = '', page = 500) {
      for (let cursor = after; ;) {
        const found = await rows<BlobRecord>(
          pool,
          'SELECT sha256, size FROM blobs WHERE sha256 > $1 ORDER BY sha256 LIMIT $2',
          [cursor, page],
        );
        yield* found;
        if (found.length < page) return;
        cursor = (found[found.length - 1] as BlobRecord).sha256;
      }
    },
  };
}
