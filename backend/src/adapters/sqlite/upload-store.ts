import type { DatabaseSync } from 'node:sqlite';
import type { FileEntry, RevisionSummary } from '../../domain/bundle.js';
import type { ImageRecord, Upload, UploadState } from '../../domain/upload.js';
import type { NewRevision, StoredOutcome, UploadStore } from '../../ports/upload-store.js';
import type { FullState } from '../../ports/access.js';
import { sqliteAccessIn } from './access-store.js';
import { sqliteElsewhere } from './elsewhere.js';
import { transaction } from './transaction.js';
import { sqliteUploadActivity } from './upload-activity.js';

interface RevisionRow {
  id: string;
  label: string;
  createdAt: string;
  summary: string;
}

interface UploadRow {
  id: string;
  state: UploadState;
  project: string | null;
  designVersion: string | null;
  organisation: string | null;
  createdAt: string;
}

function statements(db: DatabaseSync) {
  return {
    insertUpload: db.prepare(
      `INSERT INTO uploads (id, state, project, design_version, organisation_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ),
    insertFile: db.prepare('INSERT INTO upload_files (upload_id, path, size, sha256) VALUES (?, ?, ?, ?)'),
    upload: db.prepare(
      `SELECT id, state, project, design_version AS designVersion, organisation_id AS organisation,
         created_at AS createdAt FROM uploads WHERE id = ?`,
    ),
    files: db.prepare('SELECT path, size, sha256 FROM upload_files WHERE upload_id = ? ORDER BY path'),
    fileOf: db.prepare('SELECT path, size, sha256 FROM upload_files WHERE upload_id = ? AND sha256 = ? LIMIT 1'),
    blob: db.prepare('SELECT 1 FROM blobs WHERE sha256 = ?'),
    insertBlob: db.prepare('INSERT OR IGNORE INTO blobs (sha256, size, created_at) VALUES (?, ?, ?)'),
    refuse: db.prepare(
      "UPDATE uploads SET state = 'refused', reason = ?, checking = 0 WHERE id = ? AND state = 'open'",
    ),
    // One statement: an upload marked as being checked before it runs is never expired.
    expire: db.prepare(
      `UPDATE uploads SET state = 'refused', reason = 'Expired before it was sealed.'
       WHERE state = 'open' AND checking = 0 AND created_at < ? RETURNING id`,
    ),
    mark: db.prepare("UPDATE uploads SET checking = 1 WHERE id = ? AND state = 'open'"),
    unmark: db.prepare('UPDATE uploads SET checking = 0 WHERE id = ?'),
    unmarkAll: db.prepare('UPDATE uploads SET checking = 0 WHERE checking = 1'),
    seal: db.prepare(
      "UPDATE uploads SET state = 'sealed', revision_id = ?, checking = 0 WHERE id = ? AND state = 'open'",
    ),
    image: db.prepare(
      `SELECT sha256, width, height, thumbnail_sha256 AS thumb, thumbnail_width AS tw, thumbnail_height AS th
       FROM images WHERE sha256 = ?`,
    ),
    insertImage: db.prepare(
      `INSERT OR IGNORE INTO images (sha256, width, height, thumbnail_sha256, thumbnail_width, thumbnail_height, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ),
    outcome: db.prepare(
      `SELECT u.state, u.reason, r.id, r.label, r.created_at AS createdAt, r.summary, p.id AS projectId, p.name AS projectName
       FROM uploads u LEFT JOIN revisions r ON r.id = u.revision_id LEFT JOIN projects p ON p.id = r.project_id
       WHERE u.id = ?`,
    ),
    project: db.prepare(
      `INSERT OR IGNORE INTO projects (id, name, created_at, organisation_id)
       VALUES (?, ?, ?, COALESCE(?, (SELECT id FROM organisations ORDER BY created_at, id LIMIT 1)))`,
    ),
    revision: db.prepare(
      `INSERT INTO revisions (id, project_id, upload_id, label, design_version, manifest_sha256, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    rebuilt: db.prepare('UPDATE revisions SET design_version = ? WHERE id = ?'),
    revisionFile: db.prepare('INSERT INTO revision_files (revision_id, path, sha256) VALUES (?, ?, ?)'),
    latest: db.prepare(
      `SELECT id, label, created_at AS createdAt, summary, manifest_sha256 AS manifest FROM revisions
       WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`,
    ),
  };
}

/** An upload with its whole file list, or its state and one listed file by hash. */
function uploadReads(q: ReturnType<typeof statements>): Pick<UploadStore, 'get' | 'fileOf'> {
  return {
    get: async (id) => {
      const row = q.upload.get(id) as UploadRow | undefined;
      return row && { ...row, files: q.files.all(id) as unknown as FileEntry[] };
    },
    fileOf: async (id, sha256) => {
      const row = q.upload.get(id) as UploadRow | undefined;
      return row && { state: row.state, file: q.fileOf.get(id, sha256) as FileEntry | undefined };
    },
  };
}

/** A new revision with its files, in its project, which is made when new. */
function insertRevision(q: ReturnType<typeof statements>, r: NewRevision): void {
  q.project.run(r.projectId, r.projectName, r.createdAt, r.organisation);
  q.revision.run(
    r.revisionId,
    r.projectId,
    r.uploadId,
    r.label,
    r.designVersion,
    r.manifestSha256,
    JSON.stringify(r.summary),
    r.createdAt,
  );
  for (const file of r.files) q.revisionFile.run(r.revisionId, file.path, file.sha256);
}

/** The revision the upload became: the latest one when it was the same manifest. */
const published = (r: NewRevision, same: RevisionRow | undefined) =>
  same
    ? {
        id: same.id,
        label: same.label,
        createdAt: same.createdAt,
        summary: JSON.parse(same.summary) as RevisionSummary,
      }
    : { id: r.revisionId, label: r.label, createdAt: r.createdAt, summary: r.summary };

export function sqliteUploadStore(db: DatabaseSync): UploadStore {
  const q = statements(db);
  const elsewhere = sqliteElsewhere(db);
  const access = sqliteAccessIn(db);
  const knownBlobs = (hashes: readonly string[]) => new Set(hashes.filter((h) => q.blob.get(h) !== undefined));
  const refused = (r: NewRevision, admits: ((state: FullState) => boolean) | undefined) => {
    if (elsewhere(r.projectId, r.organisation)) return 'elsewhere';
    return admits && !admits(access.state(r.createdAt)) ? 'forbidden' : undefined;
  };
  const publish = async (r: NewRevision, admits?: (state: FullState) => boolean) =>
    transaction(db, () => {
      const refusal = refused(r, admits);
      if (refusal) return refusal;
      // Pushing the same manifest again is a no-op: the latest revision is returned unchanged.
      const latest = q.latest.get(r.projectId) as (RevisionRow & { manifest: string }) | undefined;
      const same = latest?.manifest === r.manifestSha256 ? latest : undefined;
      if (!same) insertRevision(q, r);
      if (same && r.designVersion !== null) q.rebuilt.run(r.designVersion, same.id);
      const id = same?.id ?? r.revisionId;
      if (Number(q.seal.run(id, r.uploadId).changes) !== 1) throw new Error(`upload ${r.uploadId} is not open`);
      return published(r, same);
    });
  return {
    ...sqliteUploadActivity(db),
    create: async (u: Upload) =>
      transaction(db, () => {
        // Read in the same transaction: once the upload names its blobs, no removal deletes them.
        const known = knownBlobs(u.files.map((f) => f.sha256));
        q.insertUpload.run(u.id, u.state, u.project, u.designVersion, u.organisation, u.createdAt);
        for (const f of u.files) q.insertFile.run(u.id, f.path, f.size, f.sha256);
        return known;
      }),
    ...uploadReads(q),
    knownBlobs: async (hashes) => knownBlobs(hashes),
    recordBlob: async (sha256, size, at) => void q.insertBlob.run(sha256, size, at),
    refuse: async (id, reason) => void q.refuse.run(reason, id),
    expire: async (before) => (q.expire.all(before) as { id: string }[]).map((row) => row.id),
    markChecking: async (id) => Number(q.mark.run(id).changes) === 1,
    unmarkChecking: async (id) => void q.unmark.run(id),
    unmarkAll: async () => Number(q.unmarkAll.run().changes),
    publish,
    images: async (hashes) => {
      const found = new Map<string, ImageRecord>();
      for (const sha of hashes) {
        const row = q.image.get(sha) as ImageRow | undefined;
        if (row)
          found.set(sha, {
            sha256: row.sha256,
            width: row.width,
            height: row.height,
            thumbnail: { sha256: row.thumb, width: row.tw, height: row.th },
          });
      }
      return found;
    },
    recordImage: async (image, thumbnailSize, at) =>
      transaction(db, () => {
        q.insertBlob.run(image.thumbnail.sha256, thumbnailSize, at);
        const t = image.thumbnail;
        q.insertImage.run(image.sha256, image.width, image.height, t.sha256, t.width, t.height, at);
      }),
    outcome: async (id) => {
      const row = q.outcome.get(id) as OutcomeRow | undefined;
      return row && outcomeOf(row);
    },
  };
}

interface ImageRow {
  sha256: string;
  width: number;
  height: number;
  thumb: string;
  tw: number;
  th: number;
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
