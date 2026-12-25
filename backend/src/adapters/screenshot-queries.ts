/* The queries of clearing old screenshots that SQLite and PostgreSQL share. `list` turns a
   parameter holding the revision ids into rows. */

/** Pictures one transaction takes out of a revision, so a large one never holds up requests. */
export const clearBatch = 200;

const pictures = "SELECT sha256 FROM revision_files WHERE path <> 'manifest.json'";

export const usageQuery = `SELECT COALESCE(sum(size), 0) AS n FROM blobs WHERE sha256 IN (
  ${pictures}
  UNION SELECT i.thumbnail_sha256 FROM images i JOIN revision_files f ON f.sha256 = i.sha256
    WHERE f.path <> 'manifest.json')`;

/** Revisions of project `p` after its newest ones, still to clear. */
export const oldQuery = (p: string, offset: string) => `
  SELECT id, cleared_at AS "clearedAt" FROM (
    SELECT id, cleared_at, created_at FROM revisions WHERE project_id = ${p}
    ORDER BY created_at DESC, id DESC ${offset}
  ) o
  WHERE cleared_at IS NULL
     OR EXISTS (SELECT 1 FROM revision_files f WHERE f.revision_id = o.id AND f.path <> 'manifest.json')
  ORDER BY created_at, id`;

/** What nothing else would name once these revisions lost their pictures: the same places
    adapters/sqlite/orphans.ts looks in. */
export const freedQuery = (list: string) => `
  WITH gone AS (${list}),
  gone_uploads AS (
    SELECT id FROM uploads WHERE revision_id IN (SELECT id FROM gone)
    UNION SELECT upload_id FROM revisions WHERE id IN (SELECT id FROM gone)
  ),
  freed AS (
    ${pictures} AND revision_id IN (SELECT id FROM gone)
    EXCEPT SELECT sha256 FROM revision_files
      WHERE revision_id NOT IN (SELECT id FROM gone) OR path = 'manifest.json'
    EXCEPT SELECT sha256 FROM upload_files WHERE upload_id NOT IN (SELECT id FROM gone_uploads)
    EXCEPT SELECT sha256 FROM design_version_files
    EXCEPT SELECT sha256 FROM direction_files WHERE sha256 IS NOT NULL
  )
  SELECT COALESCE(sum(size), 0) AS n FROM blobs WHERE sha256 IN (
    SELECT sha256 FROM freed
    UNION SELECT thumbnail_sha256 FROM images WHERE sha256 IN (SELECT sha256 FROM freed)
      AND thumbnail_sha256 NOT IN
        (SELECT thumbnail_sha256 FROM images WHERE sha256 NOT IN (SELECT sha256 FROM freed))
  )`;
