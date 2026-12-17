/* Blob records that nothing names any more, after an upload or a project was deleted; the same
   rules as adapters/sqlite/orphans.ts. Call inside the deleting transaction. */
import { changed, one, type Sql } from './sql.js';

// Every place a blob can be named. An image's own record does not count: it goes with the blob.
const named = `
  SELECT 1 FROM revision_files WHERE sha256 = $1
  UNION ALL SELECT 1 FROM revisions WHERE manifest_sha256 = $1
  UNION ALL SELECT 1 FROM upload_files WHERE sha256 = $1
  UNION ALL SELECT 1 FROM images WHERE thumbnail_sha256 = $1
  LIMIT 1`;

const isNamed = async (sql: Sql, sha: string) => (await one(sql, named, [sha])) !== undefined;
const dropBlob = async (sql: Sql, sha: string) =>
  (await changed(sql, 'DELETE FROM blobs WHERE sha256 = $1', [sha])) === 1;

/** Deletes the blob record if nothing names it; true when it was deleted. */
async function dropIfUnnamed(sql: Sql, sha: string): Promise<boolean> {
  if (await isNamed(sql, sha)) return false;
  if ((await one(sql, 'SELECT 1 FROM images WHERE sha256 = $1', [sha])) !== undefined) return false;
  return dropBlob(sql, sha);
}

/** A blob the deleted records named: unnamed now, it goes with its image record and, if unnamed
    too, its thumbnail. Answers the hashes whose records were deleted, to delete from storage. */
async function orphansOf(sql: Sql, sha: string): Promise<string[]> {
  if (await isNamed(sql, sha)) return [];
  const thumbnail = (
    await one<{ sha: string }>(sql, 'SELECT thumbnail_sha256 AS sha FROM images WHERE sha256 = $1', [sha])
  )?.sha;
  await sql.query('DELETE FROM images WHERE sha256 = $1', [sha]);
  const orphans = (await dropBlob(sql, sha)) ? [sha] : [];
  if (thumbnail && thumbnail !== sha && (await dropIfUnnamed(sql, thumbnail))) orphans.push(thumbnail);
  return orphans;
}

/** Deletes the blob and image records of these hashes that nothing names; answers the deleted hashes. */
export async function blobOrphans(sql: Sql, hashes: Iterable<string>): Promise<string[]> {
  const orphans: string[] = [];
  for (const sha of new Set(hashes)) orphans.push(...(await orphansOf(sql, sha)));
  return orphans;
}
