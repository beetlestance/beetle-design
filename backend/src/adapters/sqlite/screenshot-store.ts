/* Which screenshots are kept, and clearing a revision's pictures; adapters/postgres/screenshot-store.ts
   is the same for PostgreSQL. */
import type { DatabaseSync } from 'node:sqlite';
import type { Keeping } from '../../domain/screenshots.js';
import type { Cleared, ClearStep, ScreenshotStore } from '../../ports/screenshot-store.js';
import type { DroppedBlob } from '../../ports/unused-blobs.js';
import { clearBatch, freedQuery, oldQuery, usageQuery } from '../screenshot-queries.js';
import { insertAuditEvent } from './access-store.js';
import { blobOrphans } from './orphans.js';
import { transaction } from './transaction.js';

function statements(db: DatabaseSync) {
  return {
    keeping: db.prepare('SELECT screenshots AS keep FROM installation_settings WHERE id = 1'),
    keep: db.prepare('UPDATE installation_settings SET screenshots = ? WHERE id = 1 AND screenshots <> ?'),
    usage: db.prepare(usageQuery),
    projects: db.prepare('SELECT project_id AS id FROM revisions GROUP BY project_id HAVING count(*) > ?'),
    old: db.prepare(oldQuery('?1', 'LIMIT -1 OFFSET ?2')),
    freed: db.prepare(freedQuery('SELECT value AS id FROM json_each(?1)')),
    revision: db.prepare('SELECT cleared_at AS clearedAt FROM revisions WHERE id = ? AND project_id = ?'),
    review: db.prepare('SELECT version FROM reviews WHERE project_id = ?'),
    mark: db.prepare('UPDATE revisions SET cleared_at = ? WHERE id = ?'),
    batch: db.prepare(
      `SELECT DISTINCT sha256 FROM revision_files WHERE revision_id = ? AND path <> 'manifest.json'
       LIMIT ${clearBatch}`,
    ),
    // The blob and the thumbnail its image record names: the records a drop can delete.
    sizes: db.prepare(
      `SELECT sha256, size FROM blobs
       WHERE sha256 = ?1 OR sha256 = (SELECT thumbnail_sha256 FROM images WHERE sha256 = ?1)`,
    ),
    uploadFiles: db.prepare(
      `DELETE FROM upload_files WHERE sha256 = ?2 AND path <> 'manifest.json' AND upload_id IN (
         SELECT id FROM uploads WHERE revision_id = ?1 UNION SELECT upload_id FROM revisions WHERE id = ?1)`,
    ),
    revisionFiles: db.prepare(
      "DELETE FROM revision_files WHERE revision_id = ? AND sha256 = ? AND path <> 'manifest.json'",
    ),
    orphans: blobOrphans(db),
  };
}

type Statements = ReturnType<typeof statements>;

const keepingOf = (q: Statements) => (q.keeping.get() as { keep: Keeping }).keep;

/** Takes these pictures out of the revision and its uploads; answers the blob records deleted. */
function takeOut(q: Statements, revisionId: string, hashes: string[]): DroppedBlob[] {
  const sizes = new Map<string, number>();
  for (const sha of hashes) {
    for (const blob of q.sizes.all(sha) as unknown as DroppedBlob[]) sizes.set(blob.sha256, Number(blob.size));
    q.uploadFiles.run(revisionId, sha);
    q.revisionFiles.run(revisionId, sha);
  }
  return q.orphans(hashes).map((sha256) => ({ sha256, size: sizes.get(sha256) ?? 0 }));
}

function clearOne(q: Statements, { projectId, revisionId, reviewVersion, at }: ClearStep): Cleared {
  if (keepingOf(q) !== 'newest') return 'changed';
  const row = q.revision.get(revisionId, projectId) as { clearedAt: string | null } | undefined;
  if (!row) return { dropped: [], done: true, first: false };
  const first = row.clearedAt === null;
  if (first) {
    const review = q.review.get(projectId) as { version: number } | undefined;
    if ((review?.version ?? 0) !== reviewVersion) return 'changed';
    q.mark.run(at, revisionId);
  }
  const hashes = (q.batch.all(revisionId) as { sha256: string }[]).map((r) => r.sha256);
  return { dropped: takeOut(q, revisionId, hashes), done: hashes.length < clearBatch, first };
}

export function sqliteScreenshotStore(db: DatabaseSync): ScreenshotStore {
  const q = statements(db);
  return {
    keeping: async () => keepingOf(q),
    setKeeping: async (keep, record) =>
      transaction(db, () => {
        if (Number(q.keep.run(keep, keep).changes) !== 1) return false;
        insertAuditEvent(db, record);
        return true;
      }),
    usage: async () => Number((q.usage.get() as { n: number }).n),
    projects: async (kept) => (q.projects.all(kept) as { id: string }[]).map((r) => r.id),
    old: async (projectId, kept) =>
      (q.old.all(projectId, kept) as { id: string; clearedAt: string | null }[]).map((r) => ({
        id: r.id,
        cleared: r.clearedAt !== null,
      })),
    freed: async (ids) => Number((q.freed.get(JSON.stringify(ids)) as { n: number }).n),
    clear: async (step) => transaction(db, () => clearOne(q, step)),
    record: async (event) => transaction(db, () => insertAuditEvent(db, event)),
  };
}
