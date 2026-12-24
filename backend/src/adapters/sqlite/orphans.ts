/* Blob records that nothing names any more, after an upload or a project was deleted or when the
   unused-files sweep finds one. Shared by every removal and both databases so they agree on what
   "named" means. Call inside the deleting transaction. */
import type { DatabaseSync } from 'node:sqlite';

/** Every place a blob can be named, as rows when the hash `sha` (a parameter or a column) is
    named. An image's own record does not count: it goes with the blob. */
export const namedBy = (sha: string) => `
  SELECT 1 FROM revision_files WHERE sha256 = ${sha}
  UNION ALL SELECT 1 FROM revisions WHERE manifest_sha256 = ${sha}
  UNION ALL SELECT 1 FROM upload_files WHERE sha256 = ${sha}
  UNION ALL SELECT 1 FROM images WHERE thumbnail_sha256 = ${sha}
  UNION ALL SELECT 1 FROM design_version_files WHERE sha256 = ${sha}
  UNION ALL SELECT 1 FROM direction_files WHERE sha256 = ${sha}`;

const namedQuery = `${namedBy('?1')} LIMIT 1`;

function statements(db: DatabaseSync) {
  return {
    named: db.prepare(namedQuery),
    decodedAs: db.prepare('SELECT 1 FROM images WHERE sha256 = ?'),
    thumbnail: db.prepare('SELECT thumbnail_sha256 AS sha FROM images WHERE sha256 = ?'),
    dropImage: db.prepare('DELETE FROM images WHERE sha256 = ?'),
    dropBlob: db.prepare('DELETE FROM blobs WHERE sha256 = ?'),
  };
}

type Statements = ReturnType<typeof statements>;

/** Deletes the blob record if nothing names it; true when it was deleted. */
function dropIfUnnamed(q: Statements, sha: string, image: boolean): boolean {
  if (q.named.get(sha) !== undefined) return false;
  if (!image && q.decodedAs.get(sha) !== undefined) return false;
  return Number(q.dropBlob.run(sha).changes) === 1;
}

/** A blob the deleted records named: unnamed now, it goes with its image record and, if unnamed
    too, its thumbnail. Answers the hashes whose records were deleted, to delete from disk. */
function orphansOf(q: Statements, sha: string): string[] {
  if (q.named.get(sha) !== undefined) return [];
  const thumbnail = (q.thumbnail.get(sha) as { sha: string } | undefined)?.sha;
  q.dropImage.run(sha);
  const orphans = Number(q.dropBlob.run(sha).changes) === 1 ? [sha] : [];
  if (thumbnail && thumbnail !== sha && dropIfUnnamed(q, thumbnail, false)) orphans.push(thumbnail);
  return orphans;
}

/** Deletes the blob and image records of these hashes that nothing names; answers the deleted hashes. */
export function blobOrphans(db: DatabaseSync): (hashes: Iterable<string>) => string[] {
  const q = statements(db);
  return (hashes) => [...new Set(hashes)].flatMap((sha) => orphansOf(q, sha));
}
