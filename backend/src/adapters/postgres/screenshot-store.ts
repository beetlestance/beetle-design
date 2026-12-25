/* Which screenshots are kept, and clearing a revision's pictures; the same rules as
   adapters/sqlite/screenshot-store.ts. Each step is one transaction holding the write lock, which
   review writes take too. */
import type pg from 'pg';
import type { Keeping } from '../../domain/screenshots.js';
import type { Cleared, ClearStep, ScreenshotStore } from '../../ports/screenshot-store.js';
import type { DroppedBlob } from '../../ports/unused-blobs.js';
import { clearBatch, freedQuery, oldQuery, usageQuery } from '../screenshot-queries.js';
import { insertAuditEvent } from './access-store.js';
import { blobOrphans } from './orphans.js';
import { changed, one, rows, transaction, type Sql } from './sql.js';

const q = {
  keeping: 'SELECT screenshots AS keep FROM installation_settings WHERE id = 1',
  keep: 'UPDATE installation_settings SET screenshots = $1 WHERE id = 1 AND screenshots <> $1',
  projects: 'SELECT project_id AS id FROM revisions GROUP BY project_id HAVING count(*) > $1',
  old: oldQuery('$1', 'OFFSET $2'),
  freed: freedQuery('SELECT unnest($1::text[]) AS id'),
  revision: 'SELECT cleared_at AS "clearedAt" FROM revisions WHERE id = $1 AND project_id = $2',
  review: 'SELECT version FROM reviews WHERE project_id = $1',
  mark: 'UPDATE revisions SET cleared_at = $1 WHERE id = $2',
  batch: `SELECT DISTINCT sha256 FROM revision_files WHERE revision_id = $1 AND path <> 'manifest.json'
          LIMIT ${clearBatch}`,
  sizes: `SELECT sha256, size FROM blobs WHERE sha256 = ANY($1::text[])
          OR sha256 IN (SELECT thumbnail_sha256 FROM images WHERE sha256 = ANY($1::text[]))`,
  uploadFiles: `DELETE FROM upload_files WHERE sha256 = ANY($2::text[]) AND path <> 'manifest.json' AND upload_id IN (
                  SELECT id FROM uploads WHERE revision_id = $1 UNION SELECT upload_id FROM revisions WHERE id = $1)`,
  revisionFiles: `DELETE FROM revision_files
                  WHERE revision_id = $1 AND sha256 = ANY($2::text[]) AND path <> 'manifest.json'`,
};

const keepingOf = async (sql: Sql) => (await one<{ keep: Keeping }>(sql, q.keeping))?.keep ?? 'all';
const bytes = async (sql: Sql, text: string, values: unknown[] = []) =>
  Number((await one<{ n: string | number }>(sql, text, values))?.n ?? 0);

/** Takes these pictures out of the revision and its uploads; answers the blob records deleted. */
async function takeOut(sql: Sql, revisionId: string, hashes: string[]): Promise<DroppedBlob[]> {
  const found = await rows<{ sha256: string; size: string | number }>(sql, q.sizes, [hashes]);
  const sizes = new Map(found.map((r) => [r.sha256, Number(r.size)]));
  await sql.query(q.uploadFiles, [revisionId, hashes]);
  await sql.query(q.revisionFiles, [revisionId, hashes]);
  return (await blobOrphans(sql, hashes)).map((sha256) => ({ sha256, size: sizes.get(sha256) ?? 0 }));
}

async function clearOne(sql: Sql, { projectId, revisionId, reviewVersion, at }: ClearStep): Promise<Cleared> {
  if ((await keepingOf(sql)) !== 'newest') return 'changed';
  const row = await one<{ clearedAt: string | null }>(sql, q.revision, [revisionId, projectId]);
  if (!row) return { dropped: [], done: true, first: false };
  const first = row.clearedAt === null;
  if (first) {
    const review = await one<{ version: number }>(sql, q.review, [projectId]);
    if (Number(review?.version ?? 0) !== reviewVersion) return 'changed';
    await sql.query(q.mark, [at, revisionId]);
  }
  const hashes = (await rows<{ sha256: string }>(sql, q.batch, [revisionId])).map((r) => r.sha256);
  return { dropped: await takeOut(sql, revisionId, hashes), done: hashes.length < clearBatch, first };
}

export function postgresScreenshotStore(pool: pg.Pool): ScreenshotStore {
  return {
    keeping: () => keepingOf(pool),
    setKeeping: (keep, record) =>
      transaction(pool, async (sql) => {
        if ((await changed(sql, q.keep, [keep])) !== 1) return false;
        await insertAuditEvent(sql, record);
        return true;
      }),
    usage: () => bytes(pool, usageQuery),
    projects: async (kept) => (await rows<{ id: string }>(pool, q.projects, [kept])).map((r) => r.id),
    old: async (projectId, kept) =>
      (await rows<{ id: string; clearedAt: string | null }>(pool, q.old, [projectId, kept])).map((r) => ({
        id: r.id,
        cleared: r.clearedAt !== null,
      })),
    freed: (ids) => bytes(pool, q.freed, [[...ids]]),
    clear: (step) => transaction(pool, (sql) => clearOne(sql, step)),
    record: (event) => transaction(pool, (sql) => insertAuditEvent(sql, event)),
  };
}
