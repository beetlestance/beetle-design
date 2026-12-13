/* Unsealed uploads for Home: listing them with what has arrived, and removing a refused one with
   the blob and image records that nothing else names. */
import type { DatabaseSync } from 'node:sqlite';
import type { Removal, StoredActivity, UploadStore } from '../../ports/upload-store.js';
import { transaction } from './transaction.js';

interface ActivityRow {
  id: string;
  state: 'open' | 'refused';
  project: string | null;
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
  SELECT u.id, u.state, u.project, u.reason, u.created_at AS createdAt,
         u.product_name AS productName, u.revision_label AS revisionLabel,
         COUNT(f.path) AS files, COALESCE(SUM(f.size), 0) AS bytes,
         COUNT(b.sha256) AS filesReceived,
         COALESCE(SUM(CASE WHEN b.sha256 IS NULL THEN 0 ELSE f.size END), 0) AS bytesReceived
  FROM (SELECT * FROM uploads WHERE state IN ('open', 'refused') ORDER BY created_at DESC, id DESC LIMIT ?) u
  LEFT JOIN upload_files f ON f.upload_id = u.id
  LEFT JOIN blobs b ON b.sha256 = f.sha256
  GROUP BY u.id
  ORDER BY u.created_at DESC, u.id DESC`;

// Every place a blob can be named. An image's own record does not count: it goes with the blob.
const namedQuery = `
  SELECT 1 FROM revision_files WHERE sha256 = ?1
  UNION ALL SELECT 1 FROM revisions WHERE manifest_sha256 = ?1
  UNION ALL SELECT 1 FROM upload_files WHERE sha256 = ?1
  UNION ALL SELECT 1 FROM images WHERE thumbnail_sha256 = ?1
  LIMIT 1`;

function statements(db: DatabaseSync) {
  return {
    list: db.prepare(listQuery),
    count: db.prepare("SELECT COUNT(*) AS n FROM uploads WHERE state IN ('open', 'refused')"),
    describe: db.prepare('UPDATE uploads SET product_name = ?, revision_label = ? WHERE id = ?'),
    state: db.prepare('SELECT state FROM uploads WHERE id = ?'),
    hashes: db.prepare('SELECT DISTINCT sha256 FROM upload_files WHERE upload_id = ?'),
    dropFiles: db.prepare('DELETE FROM upload_files WHERE upload_id = ?'),
    dropUpload: db.prepare('DELETE FROM uploads WHERE id = ?'),
    named: db.prepare(namedQuery),
    decodedAs: db.prepare('SELECT 1 FROM images WHERE sha256 = ?'),
    thumbnail: db.prepare('SELECT thumbnail_sha256 AS sha FROM images WHERE sha256 = ?'),
    dropImage: db.prepare('DELETE FROM images WHERE sha256 = ?'),
    dropBlob: db.prepare('DELETE FROM blobs WHERE sha256 = ?'),
  };
}

type Statements = ReturnType<typeof statements>;

const activityOf = (row: ActivityRow): StoredActivity => ({
  id: row.id,
  state: row.state,
  createdAt: row.createdAt,
  project: row.project,
  product:
    row.productName !== null && row.revisionLabel !== null
      ? { name: row.productName, revision: row.revisionLabel }
      : null,
  files: { received: row.filesReceived, total: row.files },
  bytes: { received: row.bytesReceived, total: row.bytes },
  reason: row.reason,
});

/** Deletes the blob record if nothing names it; true when it was deleted. */
function dropIfUnnamed(q: Statements, sha: string, image: boolean): boolean {
  if (q.named.get(sha) !== undefined) return false;
  if (!image && q.decodedAs.get(sha) !== undefined) return false;
  return Number(q.dropBlob.run(sha).changes) === 1;
}

/** A blob of the removed upload: unnamed, it goes with its image record and, if unnamed too, its thumbnail. */
function orphansOf(q: Statements, sha: string): string[] {
  if (q.named.get(sha) !== undefined) return [];
  const thumbnail = (q.thumbnail.get(sha) as { sha: string } | undefined)?.sha;
  q.dropImage.run(sha);
  const orphans = Number(q.dropBlob.run(sha).changes) === 1 ? [sha] : [];
  if (thumbnail && thumbnail !== sha && dropIfUnnamed(q, thumbnail, false)) orphans.push(thumbnail);
  return orphans;
}

function remove(db: DatabaseSync, q: Statements, id: string): Removal {
  return transaction(db, () => {
    const row = q.state.get(id) as { state: string } | undefined;
    if (!row) return { kind: 'missing' };
    if (row.state === 'sealed') return { kind: 'sealed' };
    if (row.state === 'open') return { kind: 'open' };
    const hashes = (q.hashes.all(id) as { sha256: string }[]).map((r) => r.sha256);
    q.dropFiles.run(id);
    q.dropUpload.run(id);
    return { kind: 'removed', orphans: hashes.flatMap((sha) => orphansOf(q, sha)) };
  });
}

export function sqliteUploadActivity(db: DatabaseSync): Pick<UploadStore, 'describe' | 'activity' | 'remove'> {
  const q = statements(db);
  return {
    describe: (id, product) => void q.describe.run(product.name, product.revision, id),
    activity: (limit) => ({
      uploads: (q.list.all(limit) as unknown as ActivityRow[]).map(activityOf),
      total: (q.count.get() as { n: number }).n,
    }),
    remove: (id) => remove(db, q, id),
  };
}
