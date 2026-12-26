/* Unsealed uploads for Home: listing them with what has arrived, and removing a refused (or
   cancelled) one with the blob and image records that nothing else names. */
import type { DatabaseSync } from 'node:sqlite';
import type { Removal, StoredActivity, UploadStore } from '../../ports/upload-store.js';
import { blobOrphans } from './orphans.js';
import { transaction } from './transaction.js';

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
  SELECT u.id, u.state, u.project, u.organisation_id AS organisation, u.reason, u.created_at AS createdAt,
         u.product_name AS productName, u.revision_label AS revisionLabel,
         COUNT(f.path) AS files, COALESCE(SUM(f.size), 0) AS bytes,
         COUNT(b.sha256) AS filesReceived,
         COALESCE(SUM(CASE WHEN b.sha256 IS NULL THEN 0 ELSE f.size END), 0) AS bytesReceived
  FROM (SELECT * FROM uploads WHERE state IN ('open', 'refused') ORDER BY created_at DESC, id DESC LIMIT ?) u
  LEFT JOIN upload_files f ON f.upload_id = u.id
  LEFT JOIN blobs b ON b.sha256 = f.sha256
  GROUP BY u.id
  ORDER BY u.created_at DESC, u.id DESC`;

function statements(db: DatabaseSync) {
  return {
    list: db.prepare(listQuery),
    count: db.prepare("SELECT COUNT(*) AS n FROM uploads WHERE state IN ('open', 'refused')"),
    describe: db.prepare('UPDATE uploads SET product_name = ?, revision_label = ? WHERE id = ?'),
    state: db.prepare('SELECT state FROM uploads WHERE id = ?'),
    hashes: db.prepare('SELECT DISTINCT sha256 FROM upload_files WHERE upload_id = ?'),
    dropFiles: db.prepare('DELETE FROM upload_files WHERE upload_id = ?'),
    dropUpload: db.prepare('DELETE FROM uploads WHERE id = ?'),
    orphans: blobOrphans(db),
  };
}

type Statements = ReturnType<typeof statements>;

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

function remove(db: DatabaseSync, q: Statements, id: string, cancel: boolean): Removal {
  return transaction(db, () => {
    const row = q.state.get(id) as { state: string } | undefined;
    if (!row) return { kind: 'missing' };
    if (row.state === 'sealed') return { kind: 'sealed' };
    if (row.state === 'open' && !cancel) return { kind: 'open' };
    const hashes = (q.hashes.all(id) as { sha256: string }[]).map((r) => r.sha256);
    q.dropFiles.run(id);
    q.dropUpload.run(id);
    return { kind: 'removed', orphans: q.orphans(hashes) };
  });
}

export function sqliteUploadActivity(db: DatabaseSync): Pick<UploadStore, 'describe' | 'activity' | 'remove'> {
  const q = statements(db);
  return {
    describe: async (id, product) => void q.describe.run(product.name, product.revision, id),
    activity: async (limit) => ({
      uploads: (q.list.all(limit) as unknown as ActivityRow[]).map(activityOf),
      total: (q.count.get() as { n: number }).n,
    }),
    remove: async (id, cancel = false) => remove(db, q, id, cancel),
  };
}
