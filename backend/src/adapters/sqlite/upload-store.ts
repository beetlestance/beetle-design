import type { DatabaseSync } from 'node:sqlite';
import type { FileEntry, RevisionSummary } from '../../domain/bundle.js';
import type { Upload, UploadState } from '../../domain/upload.js';
import type { NewRevision, UploadStore } from '../../ports/upload-store.js';
import { transaction } from './transaction.js';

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
  createdAt: string;
}

function statements(db: DatabaseSync) {
  return {
    insertUpload: db.prepare('INSERT INTO uploads (id, state, project, created_at) VALUES (?, ?, ?, ?)'),
    insertFile: db.prepare('INSERT INTO upload_files (upload_id, path, size, sha256) VALUES (?, ?, ?, ?)'),
    upload: db.prepare('SELECT id, state, project, created_at AS createdAt FROM uploads WHERE id = ?'),
    files: db.prepare('SELECT path, size, sha256 FROM upload_files WHERE upload_id = ? ORDER BY path'),
    blob: db.prepare('SELECT 1 FROM blobs WHERE sha256 = ?'),
    insertBlob: db.prepare('INSERT OR IGNORE INTO blobs (sha256, size, created_at) VALUES (?, ?, ?)'),
    refuse: db.prepare("UPDATE uploads SET state = 'refused', reason = ? WHERE id = ? AND state = 'open'"),
    stale: db.prepare("SELECT id FROM uploads WHERE state = 'open' AND created_at < ?"),
    seal: db.prepare("UPDATE uploads SET state = 'sealed' WHERE id = ? AND state = 'open'"),
    project: db.prepare('INSERT OR IGNORE INTO projects (id, name, created_at) VALUES (?, ?, ?)'),
    revision: db.prepare(
      `INSERT INTO revisions (id, project_id, upload_id, label, manifest_sha256, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ),
    revisionFile: db.prepare('INSERT INTO revision_files (revision_id, path, sha256) VALUES (?, ?, ?)'),
    latest: db.prepare(
      `SELECT id, label, created_at AS createdAt, summary, manifest_sha256 AS manifest FROM revisions
       WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`,
    ),
  };
}

export function sqliteUploadStore(db: DatabaseSync): UploadStore {
  const q = statements(db);
  const publish = (r: NewRevision) =>
    transaction(db, () => {
      if (Number(q.seal.run(r.uploadId).changes) !== 1) throw new Error(`upload ${r.uploadId} is not open`);
      // Pushing the same manifest again is a no-op: the latest revision is returned unchanged.
      const latest = q.latest.get(r.projectId) as (RevisionRow & { manifest: string }) | undefined;
      if (latest?.manifest === r.manifestSha256)
        return {
          id: latest.id,
          label: latest.label,
          createdAt: latest.createdAt,
          summary: JSON.parse(latest.summary) as RevisionSummary,
        };
      q.project.run(r.projectId, r.projectName, r.createdAt);
      q.revision.run(
        r.revisionId,
        r.projectId,
        r.uploadId,
        r.label,
        r.manifestSha256,
        JSON.stringify(r.summary),
        r.createdAt,
      );
      for (const file of r.files) q.revisionFile.run(r.revisionId, file.path, file.sha256);
      return { id: r.revisionId, label: r.label, createdAt: r.createdAt, summary: r.summary };
    });
  return {
    create: (u: Upload) =>
      transaction(db, () => {
        q.insertUpload.run(u.id, u.state, u.project, u.createdAt);
        for (const f of u.files) q.insertFile.run(u.id, f.path, f.size, f.sha256);
      }),
    get: (id) => {
      const row = q.upload.get(id) as UploadRow | undefined;
      return row && { ...row, files: q.files.all(id) as unknown as FileEntry[] };
    },
    knownBlobs: (hashes) => new Set(hashes.filter((h) => q.blob.get(h) !== undefined)),
    recordBlob: (sha256, size, at) => void q.insertBlob.run(sha256, size, at),
    refuse: (id, reason) => void q.refuse.run(reason, id),
    expire: (before) =>
      transaction(db, () => {
        const ids = (q.stale.all(before) as { id: string }[]).map((row) => row.id);
        for (const id of ids) q.refuse.run('Expired before it was sealed.', id);
        return ids;
      }),
    publish,
  };
}
