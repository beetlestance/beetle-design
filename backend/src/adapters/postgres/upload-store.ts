/* Upload, blob and revision records in PostgreSQL, as adapters/sqlite/upload-store.ts. Methods that
   check stored state before writing run in one transaction holding the write lock (./sql.ts). */
import type pg from 'pg';
import type { FileEntry, RevisionSummary } from '../../domain/bundle.js';
import type { RevisionInfo } from '../../domain/project.js';
import type { Upload, UploadState } from '../../domain/upload.js';
import type { NewRevision, StoredOutcome, UploadStore } from '../../ports/upload-store.js';
import type { FullState } from '../../ports/access.js';
import { postgresAccessIn } from './access-store.js';
import { postgresElsewhere } from './elsewhere.js';
import { imagesOf } from './project-store.js';
import { changed, one, rows, transaction, type Sql } from './sql.js';
import { postgresUploadActivity } from './upload-activity.js';

interface RevisionRow {
  id: string;
  label: string;
  createdAt: string;
  summary: string;
  manifest: string;
}

interface UploadRow {
  id: string;
  state: UploadState;
  project: string | null;
  designVersion: string | null;
  organisation: string | null;
  createdAt: string;
}

const q = {
  upload: `SELECT id, state, project, design_version AS "designVersion", organisation_id AS organisation,
             created_at AS "createdAt" FROM uploads WHERE id = $1`,
  files: 'SELECT path, size, sha256 FROM upload_files WHERE upload_id = $1 ORDER BY path',
  fileOf: 'SELECT path, size, sha256 FROM upload_files WHERE upload_id = $1 AND sha256 = $2 LIMIT 1',
  known: 'SELECT sha256 FROM blobs WHERE sha256 = ANY($1::text[])',
  insertBlob: 'INSERT INTO blobs (sha256, size, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
  insertFiles: `INSERT INTO upload_files (upload_id, path, size, sha256)
                SELECT $1, * FROM unnest($2::text[], $3::bigint[], $4::text[])`,
  refuse: "UPDATE uploads SET state = 'refused', reason = $1, checking = false WHERE id = $2 AND state = 'open'",
  // One statement: an upload marked as being checked before it runs is never expired.
  expire: `UPDATE uploads SET state = 'refused', reason = 'Expired before it was sealed.'
           WHERE state = 'open' AND NOT checking AND created_at < $1 RETURNING id`,
  seal: "UPDATE uploads SET state = 'sealed', revision_id = $1, checking = false WHERE id = $2 AND state = 'open'",
  insertImage: `INSERT INTO images (sha256, width, height, thumbnail_sha256, thumbnail_width, thumbnail_height, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
  outcome: `SELECT u.state, u.reason, r.id, r.label, r.created_at AS "createdAt", r.summary,
                   p.id AS "projectId", p.name AS "projectName"
            FROM uploads u LEFT JOIN revisions r ON r.id = u.revision_id LEFT JOIN projects p ON p.id = r.project_id
            WHERE u.id = $1`,
  project: `INSERT INTO projects (id, name, created_at, organisation_id)
            VALUES ($1, $2, $3, COALESCE($4, (SELECT id FROM organisations ORDER BY created_at, id LIMIT 1)))
            ON CONFLICT DO NOTHING`,
  revision: `INSERT INTO revisions (id, project_id, upload_id, label, design_version, manifest_sha256, summary, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
  rebuilt: 'UPDATE revisions SET design_version = $1 WHERE id = $2',
  revisionFiles: `INSERT INTO revision_files (revision_id, path, sha256)
                  SELECT $1, * FROM unnest($2::text[], $3::text[])`,
  latest: `SELECT id, label, created_at AS "createdAt", summary, manifest_sha256 AS manifest FROM revisions
           WHERE project_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
};

const knownBlobs = async (sql: Sql, hashes: readonly string[]) =>
  new Set((await rows<{ sha256: string }>(sql, q.known, [[...new Set(hashes)]])).map((r) => r.sha256));

async function create(sql: Sql, u: Upload): Promise<Set<string>> {
  // Read in the same transaction: once the upload names its blobs, no removal deletes them.
  const known = await knownBlobs(
    sql,
    u.files.map((f) => f.sha256),
  );
  await sql.query(
    `INSERT INTO uploads (id, state, project, design_version, organisation_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [u.id, u.state, u.project, u.designVersion, u.organisation, u.createdAt],
  );
  const { files } = u;
  await sql.query(q.insertFiles, [
    u.id,
    files.map((f) => f.path),
    files.map((f) => f.size),
    files.map((f) => f.sha256),
  ]);
  return known;
}

/** The revision the upload became: the latest one when it was the same manifest. */
const published = (r: NewRevision, same: RevisionRow | undefined): RevisionInfo =>
  same
    ? {
        id: same.id,
        label: same.label,
        createdAt: same.createdAt,
        summary: JSON.parse(same.summary) as RevisionSummary,
      }
    : { id: r.revisionId, label: r.label, createdAt: r.createdAt, summary: r.summary };

async function refused(sql: Sql, r: NewRevision, admits: ((state: FullState) => boolean) | undefined) {
  if (await postgresElsewhere(sql, r.projectId, r.organisation)) return 'elsewhere';
  return admits && !admits(await postgresAccessIn(sql).state(r.createdAt)) ? 'forbidden' : undefined;
}

async function publish(
  sql: Sql,
  r: NewRevision,
  admits: ((state: FullState) => boolean) | undefined,
): Promise<RevisionInfo | 'elsewhere' | 'forbidden'> {
  const refusal = await refused(sql, r, admits);
  if (refusal) return refusal;
  // Pushing the same manifest again is a no-op: the latest revision is returned unchanged.
  const latest = await one<RevisionRow>(sql, q.latest, [r.projectId]);
  const same = latest?.manifest === r.manifestSha256 ? latest : undefined;
  if (!same) {
    await sql.query(q.project, [r.projectId, r.projectName, r.createdAt, r.organisation]);
    const summary = JSON.stringify(r.summary);
    await sql.query(q.revision, [
      r.revisionId,
      r.projectId,
      r.uploadId,
      r.label,
      r.designVersion,
      r.manifestSha256,
      summary,
      r.createdAt,
    ]);
    await sql.query(q.revisionFiles, [r.revisionId, r.files.map((f) => f.path), r.files.map((f) => f.sha256)]);
  }
  if (same && r.designVersion !== null) await sql.query(q.rebuilt, [r.designVersion, same.id]);
  if ((await changed(sql, q.seal, [same?.id ?? r.revisionId, r.uploadId])) !== 1)
    throw new Error(`upload ${r.uploadId} is not open`);
  return published(r, same);
}

interface OutcomeRow {
  state: UploadState;
  reason: string | null;
  id: string | null;
  label: string;
  createdAt: string;
  summary: string;
  projectId: string;
  projectName: string;
}

function outcomeOf(row: OutcomeRow): StoredOutcome {
  if (row.id === null) return { state: row.state, reason: row.reason };
  return {
    state: row.state,
    reason: row.reason,
    project: { id: row.projectId, name: row.projectName },
    revision: {
      id: row.id,
      label: row.label,
      createdAt: row.createdAt,
      summary: JSON.parse(row.summary) as RevisionSummary,
    },
  };
}

/** An upload with its whole file list, or its state and one listed file by hash. */
function uploadReads(pool: pg.Pool): Pick<UploadStore, 'get' | 'fileOf' | 'outcome'> {
  return {
    get: async (id) => {
      const row = await one<UploadRow>(pool, q.upload, [id]);
      return row && { ...row, files: await rows<FileEntry>(pool, q.files, [id]) };
    },
    fileOf: async (id, sha256) => {
      const row = await one<UploadRow>(pool, q.upload, [id]);
      return row && { state: row.state, file: await one<FileEntry>(pool, q.fileOf, [id, sha256]) };
    },
    outcome: async (id) => {
      const row = await one<OutcomeRow>(pool, q.outcome, [id]);
      return row && outcomeOf(row);
    },
  };
}

/** Marks for uploads whose images are being checked, which expiry leaves open. */
function checkingMarks(pool: pg.Pool): Pick<UploadStore, 'expire' | 'markChecking' | 'unmarkChecking' | 'unmarkAll'> {
  return {
    expire: async (before) => (await rows<{ id: string }>(pool, q.expire, [before])).map((row) => row.id),
    markChecking: async (id) =>
      (await changed(pool, "UPDATE uploads SET checking = true WHERE id = $1 AND state = 'open'", [id])) === 1,
    unmarkChecking: async (id) => void (await pool.query('UPDATE uploads SET checking = false WHERE id = $1', [id])),
    unmarkAll: () => changed(pool, 'UPDATE uploads SET checking = false WHERE checking'),
  };
}

export function postgresUploadStore(pool: pg.Pool): UploadStore {
  return {
    ...postgresUploadActivity(pool),
    ...uploadReads(pool),
    ...checkingMarks(pool),
    create: (upload) => transaction(pool, (sql) => create(sql, upload)),
    knownBlobs: (hashes) => knownBlobs(pool, hashes),
    recordBlob: async (sha256, size, at) => void (await pool.query(q.insertBlob, [sha256, size, at])),
    refuse: async (id, reason) => void (await pool.query(q.refuse, [reason, id])),
    publish: (revision, admits) => transaction(pool, (sql) => publish(sql, revision, admits)),
    images: (hashes) => imagesOf(pool, hashes),
    recordImage: (image, thumbnailSize, at) =>
      transaction(pool, async (sql) => {
        await sql.query(q.insertBlob, [image.thumbnail.sha256, thumbnailSize, at]);
        const t = image.thumbnail;
        await sql.query(q.insertImage, [image.sha256, image.width, image.height, t.sha256, t.width, t.height, at]);
      }),
  };
}
