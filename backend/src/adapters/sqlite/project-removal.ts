/* Deleting a project with its revisions, review, uploads, design versions, comments and
   decisions and directions, in one transaction, and the blob
   and image records that nothing names afterwards (./orphans.ts). The check that no upload for
   the project is open runs inside the same transaction. */
import type { DatabaseSync } from 'node:sqlite';
import type { PendingUpload, ProjectRemoval, ProjectRemovalResult } from '../../ports/project-removal.js';
import type { AuditEvent } from '../../domain/audit.js';
import type { FullState, Write } from '../../ports/access.js';
import { insertAuditEvent, sqliteAccessIn } from './access-store.js';
import { blobOrphans } from './orphans.js';
import { transaction } from './transaction.js';

const ofProject = 'SELECT id FROM revisions WHERE project_id = ?1';

function statements(db: DatabaseSync) {
  return {
    pending: db.prepare(
      `SELECT id, state, project, product_name AS product FROM uploads WHERE state IN ('open', 'refused')`,
    ),
    exists: db.prepare('SELECT created_at AS createdAt FROM projects WHERE id = ?'),
    uploads: db.prepare('SELECT upload_id AS id FROM revisions WHERE project_id = ?'),
    revisionHashes: db.prepare(
      `SELECT sha256 FROM revision_files WHERE revision_id IN (${ofProject})
       UNION SELECT manifest_sha256 FROM revisions WHERE project_id = ?1`,
    ),
    uploadHashes: db.prepare('SELECT DISTINCT sha256 FROM upload_files WHERE upload_id = ?'),
    unlink: db.prepare(`UPDATE uploads SET revision_id = NULL WHERE revision_id IN (${ofProject})`),
    dropRevisionFiles: db.prepare(`DELETE FROM revision_files WHERE revision_id IN (${ofProject})`),
    dropRevisions: db.prepare('DELETE FROM revisions WHERE project_id = ?'),
    dropSealed: db.prepare("DELETE FROM uploads WHERE id = ? AND state = 'sealed'"),
    dropRefused: db.prepare("DELETE FROM uploads WHERE id = ? AND state = 'refused'"),
    dropReview: db.prepare('DELETE FROM reviews WHERE project_id = ?'),
    designHashes: db.prepare(
      `SELECT DISTINCT sha256 FROM design_version_files WHERE version_id IN (SELECT id FROM design_versions WHERE project_id = ?1)`,
    ),
    directionHashes: db.prepare(
      `SELECT DISTINCT f.sha256 AS sha256 FROM direction_files f JOIN direction_versions v ON v.id = f.version_id
       JOIN directions d ON d.id = v.direction_id WHERE d.project_id = ? AND f.sha256 IS NOT NULL`,
    ),
    dropDirectionFiles: db.prepare(
      `DELETE FROM direction_files WHERE version_id IN (SELECT v.id FROM direction_versions v
       JOIN directions d ON d.id = v.direction_id WHERE d.project_id = ?)`,
    ),
    dropDirectionVersions: db.prepare(
      'DELETE FROM direction_versions WHERE direction_id IN (SELECT id FROM directions WHERE project_id = ?)',
    ),
    dropDirections: db.prepare('DELETE FROM directions WHERE project_id = ?'),
    dropDesignFiles: db.prepare(
      'DELETE FROM design_version_files WHERE version_id IN (SELECT id FROM design_versions WHERE project_id = ?1)',
    ),
    dropDesignVersions: db.prepare('DELETE FROM design_versions WHERE project_id = ?'),
    dropDesignComments: db.prepare('DELETE FROM design_comments WHERE project_id = ?'),
    dropDesignDecisions: db.prepare('DELETE FROM design_decisions WHERE project_id = ?'),
    dropDesignSorted: db.prepare('DELETE FROM design_sorted WHERE project_id = ?'),
    dropDesignParts: db.prepare('DELETE FROM design_part_approvals WHERE project_id = ?'),
    dropDesignResults: db.prepare('DELETE FROM design_results WHERE project_id = ?'),
    dropGrants: db.prepare('DELETE FROM grants WHERE project = ?'),
    dropProject: db.prepare('DELETE FROM projects WHERE id = ?'),
    orphans: blobOrphans(db),
  };
}

type Statements = ReturnType<typeof statements>;

const column = (rows: unknown[], key: string) => rows.map((row) => (row as Record<string, string>)[key] as string);

/** Deletes the upload if it is in the expected state (its file list goes with it by cascade);
    answers the hashes that list named. */
function dropUpload(q: Statements, id: string, drop: Statements['dropSealed']): string[] {
  const hashes = column(q.uploadHashes.all(id), 'sha256');
  return Number(drop.run(id).changes) === 1 ? hashes : [];
}

type Belongs = (upload: PendingUpload) => boolean;

interface Removing {
  projectId: string;
  belongs: Belongs;
  record: AuditEvent;
  lost: (state: FullState) => Write[];
  createdAt: string | undefined;
}

/** No project has the id, or the one that has it is not the one asked for. */
const gone = (found: unknown, createdAt: string | undefined) =>
  found === undefined || (createdAt !== undefined && (found as { createdAt: string }).createdAt !== createdAt);

function remove(db: DatabaseSync, q: Statements, removing: Removing): ProjectRemovalResult {
  const { projectId, belongs, record, lost, createdAt } = removing;
  const access = sqliteAccessIn(db);
  return transaction(db, (): ProjectRemovalResult => {
    const mine = (q.pending.all() as unknown as PendingUpload[]).filter(belongs);
    if (mine.some((upload) => upload.state === 'open')) return { kind: 'busy' };
    if (gone(q.exists.get(projectId), createdAt)) return { kind: 'missing' };
    const refused = mine.map((upload) => upload.id);
    const revocations = lost(access.state(record.at));
    const sealed = column(q.uploads.all(projectId), 'id');
    const hashes = column(q.revisionHashes.all(projectId), 'sha256');
    // uploads.revision_id and revisions.upload_id name each other: unlink before deleting.
    q.unlink.run(projectId);
    q.dropRevisionFiles.run(projectId);
    q.dropRevisions.run(projectId);
    for (const id of sealed) hashes.push(...dropUpload(q, id, q.dropSealed));
    for (const id of refused) hashes.push(...dropUpload(q, id, q.dropRefused));
    q.dropReview.run(projectId);
    hashes.push(...column(q.designHashes.all(projectId), 'sha256'));
    // Directions first: each names the design version it started from.
    hashes.push(...column(q.directionHashes.all(projectId), 'sha256'));
    q.dropDirectionFiles.run(projectId);
    q.dropDirectionVersions.run(projectId);
    q.dropDirections.run(projectId);
    q.dropDesignFiles.run(projectId);
    q.dropDesignVersions.run(projectId);
    q.dropDesignComments.run(projectId);
    q.dropDesignDecisions.run(projectId);
    q.dropDesignSorted.run(projectId);
    q.dropDesignParts.run(projectId);
    q.dropDesignResults.run(projectId);
    q.dropGrants.run(projectId);
    q.dropProject.run(projectId);
    insertAuditEvent(db, record);
    access.apply(revocations);
    return { kind: 'removed', refused, orphans: q.orphans(hashes) };
  });
}

export function sqliteProjectRemoval(db: DatabaseSync): ProjectRemoval {
  const q = statements(db);
  return {
    remove: async (projectId, belongs, record, lost, createdAt) =>
      remove(db, q, { projectId, belongs, record, lost, createdAt }),
  };
}
