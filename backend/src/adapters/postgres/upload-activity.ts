/* Unsealed uploads for Home: listing them with what has arrived, and removing a refused one with
   the blob and image records that nothing else names; as adapters/sqlite/upload-activity.ts. */
import type pg from 'pg';
import type { Removal, StoredActivity, UploadStore } from '../../ports/upload-store.js';
import { blobOrphans } from './orphans.js';
import { one, rows, transaction, type Sql } from './sql.js';

interface ActivityRow {
  id: string;
  state: 'open' | 'refused';
  project: string | null;
  organisation: string | null;
  reason: string | null;
  createdAt: string;
  productName: string | null;
  revisionLabel: string | null;
  files: number;
  bytes: number;
  filesReceived: number;
  bytesReceived: number;
}

// A file has arrived when its blob is stored, whether this upload sent it or an earlier one did.
const listQuery = `
  SELECT u.id, u.state, u.project, u.organisation_id AS organisation, u.reason, u.created_at AS "createdAt",
         u.product_name AS "productName", u.revision_label AS "revisionLabel",
         count(f.path) AS files, COALESCE(sum(f.size), 0)::bigint AS bytes,
         count(b.sha256) AS "filesReceived",
         COALESCE(sum(CASE WHEN b.sha256 IS NULL THEN 0 ELSE f.size END), 0)::bigint AS "bytesReceived"
  FROM (SELECT * FROM uploads WHERE state IN ('open', 'refused') ORDER BY created_at DESC, id DESC LIMIT $1) u
  LEFT JOIN upload_files f ON f.upload_id = u.id
  LEFT JOIN blobs b ON b.sha256 = f.sha256
  GROUP BY u.id, u.state, u.project, u.organisation_id, u.reason, u.created_at, u.product_name, u.revision_label
  ORDER BY u.created_at DESC, u.id DESC`;

const activityOf = (row: ActivityRow): StoredActivity => ({
  id: row.id,
  state: row.state,
  createdAt: row.createdAt,
  project: row.project,
  organisation: row.organisation,
  product:
    row.productName !== null && row.revisionLabel !== null
      ? { name: row.productName, revision: row.revisionLabel }
      : null,
  files: { received: row.filesReceived, total: row.files },
  bytes: { received: row.bytesReceived, total: row.bytes },
  reason: row.reason,
});

async function remove(sql: Sql, id: string, cancel: boolean): Promise<Removal> {
  const row = await one<{ state: string }>(sql, 'SELECT state FROM uploads WHERE id = $1', [id]);
  if (!row) return { kind: 'missing' };
  if (row.state === 'sealed') return { kind: 'sealed' };
  if (row.state === 'open' && !cancel) return { kind: 'open' };
  const hashes = (
    await rows<{ sha256: string }>(sql, 'SELECT DISTINCT sha256 FROM upload_files WHERE upload_id = $1', [id])
  ).map((r) => r.sha256);
  await sql.query('DELETE FROM upload_files WHERE upload_id = $1', [id]);
  await sql.query('DELETE FROM uploads WHERE id = $1', [id]);
  return { kind: 'removed', orphans: await blobOrphans(sql, hashes) };
}

export function postgresUploadActivity(pool: pg.Pool): Pick<UploadStore, 'describe' | 'activity' | 'remove'> {
  return {
    describe: async (id, product) =>
      void (await pool.query('UPDATE uploads SET product_name = $1, revision_label = $2 WHERE id = $3', [
        product.name,
        product.revision,
        id,
      ])),
    activity: async (limit) => ({
      uploads: (await rows<ActivityRow>(pool, listQuery, [limit])).map(activityOf),
      total:
        (await one<{ n: number }>(pool, "SELECT count(*) AS n FROM uploads WHERE state IN ('open', 'refused')"))?.n ??
        0,
    }),
    remove: (id, cancel = false) => transaction(pool, (sql) => remove(sql, id, cancel)),
  };
}
