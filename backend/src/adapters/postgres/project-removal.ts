/* Deleting a project with its revisions, review, uploads, design versions, comments and
   decisions and directions, in one transaction holding the write
   lock, and the blob and image records that nothing names afterwards (./orphans.ts). The check
   that no upload for the project is open runs inside the same transaction. */
import type pg from 'pg';
import type { PendingUpload, ProjectRemoval, ProjectRemovalResult } from '../../ports/project-removal.js';
import type { AuditEvent } from '../../domain/audit.js';
import type { FullState, Write } from '../../ports/access.js';
import { insertAuditEvent, postgresAccessIn } from './access-store.js';
import { blobOrphans } from './orphans.js';
import { changed, one, rows, transaction, type Sql } from './sql.js';

const ofProject = 'SELECT id FROM revisions WHERE project_id = $1';

const q = {
  pending: `SELECT id, state, project, product_name AS product FROM uploads WHERE state IN ('open', 'refused')`,
  exists: 'SELECT created_at AS "createdAt" FROM projects WHERE id = $1',
  uploads: 'SELECT upload_id AS id FROM revisions WHERE project_id = $1',
  revisionHashes: `SELECT sha256 FROM revision_files WHERE revision_id IN (${ofProject})
                   UNION SELECT manifest_sha256 FROM revisions WHERE project_id = $1`,
  uploadHashes: 'SELECT DISTINCT sha256 FROM upload_files WHERE upload_id = $1',
  unlink: `UPDATE uploads SET revision_id = NULL WHERE revision_id IN (${ofProject})`,
  dropRevisionFiles: `DELETE FROM revision_files WHERE revision_id IN (${ofProject})`,
  dropRevisions: 'DELETE FROM revisions WHERE project_id = $1',
  dropSealed: "DELETE FROM uploads WHERE id = $1 AND state = 'sealed'",
  dropRefused: "DELETE FROM uploads WHERE id = $1 AND state = 'refused'",
  dropReview: 'DELETE FROM reviews WHERE project_id = $1',
  designHashes:
    'SELECT DISTINCT sha256 FROM design_version_files WHERE version_id IN (SELECT id FROM design_versions WHERE project_id = $1)',
  directionHashes: `SELECT DISTINCT f.sha256 AS sha256 FROM direction_files f
                    JOIN direction_versions v ON v.id = f.version_id JOIN directions d ON d.id = v.direction_id
                    WHERE d.project_id = $1 AND f.sha256 IS NOT NULL`,
  dropDirectionFiles: `DELETE FROM direction_files WHERE version_id IN (SELECT v.id FROM direction_versions v
                       JOIN directions d ON d.id = v.direction_id WHERE d.project_id = $1)`,
  dropDirectionVersions:
    'DELETE FROM direction_versions WHERE direction_id IN (SELECT id FROM directions WHERE project_id = $1)',
  dropDirections: 'DELETE FROM directions WHERE project_id = $1',
  dropDesignFiles:
    'DELETE FROM design_version_files WHERE version_id IN (SELECT id FROM design_versions WHERE project_id = $1)',
  dropDesignVersions: 'DELETE FROM design_versions WHERE project_id = $1',
  dropDesignComments: 'DELETE FROM design_comments WHERE project_id = $1',
  dropDesignDecisions: 'DELETE FROM design_decisions WHERE project_id = $1',
  dropDesignSorted: 'DELETE FROM design_sorted WHERE project_id = $1',
  dropDesignParts: 'DELETE FROM design_part_approvals WHERE project_id = $1',
  dropDesignResults: 'DELETE FROM design_results WHERE project_id = $1',
  dropGrants: 'DELETE FROM grants WHERE project = $1',
  dropProject: 'DELETE FROM projects WHERE id = $1',
};

const column = async (sql: Sql, text: string, value: string, key: string) =>
  (await rows<Record<string, string>>(sql, text, [value])).map((row) => row[key] as string);

/** Deletes the upload if it is in the expected state (its file list goes with it by cascade);
    answers the hashes that list named. */
async function dropUpload(sql: Sql, id: string, drop: string): Promise<string[]> {
  const hashes = await column(sql, q.uploadHashes, id, 'sha256');
  return (await changed(sql, drop, [id])) === 1 ? hashes : [];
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

async function remove(sql: Sql, removing: Removing): Promise<ProjectRemovalResult> {
  const { projectId, belongs, record, lost, createdAt } = removing;
  const access = postgresAccessIn(sql);
  const mine = (await rows<PendingUpload>(sql, q.pending)).filter(belongs);
  if (mine.some((upload) => upload.state === 'open')) return { kind: 'busy' };
  if (gone(await one(sql, q.exists, [projectId]), createdAt)) return { kind: 'missing' };
  const refused = mine.map((upload) => upload.id);
  const revocations = lost(await access.state(record.at));
  const sealed = await column(sql, q.uploads, projectId, 'id');
  const hashes = await column(sql, q.revisionHashes, projectId, 'sha256');
  // uploads.revision_id and revisions.upload_id name each other: unlink before deleting.
  for (const step of [q.unlink, q.dropRevisionFiles, q.dropRevisions]) await sql.query(step, [projectId]);
  for (const id of sealed) hashes.push(...(await dropUpload(sql, id, q.dropSealed)));
  for (const id of refused) hashes.push(...(await dropUpload(sql, id, q.dropRefused)));
  await sql.query(q.dropReview, [projectId]);
  hashes.push(...(await column(sql, q.designHashes, projectId, 'sha256')));
  // Directions first: each names the design version it started from.
  hashes.push(...(await column(sql, q.directionHashes, projectId, 'sha256')));
  const designSteps = [
    q.dropDirectionFiles,
    q.dropDirectionVersions,
    q.dropDirections,
    q.dropDesignFiles,
    q.dropDesignVersions,
    q.dropDesignComments,
    q.dropDesignDecisions,
    q.dropDesignSorted,
    q.dropDesignParts,
    q.dropDesignResults,
  ];
  for (const step of [...designSteps, q.dropGrants, q.dropProject]) await sql.query(step, [projectId]);
  await insertAuditEvent(sql, record);
  await access.apply(revocations);
  return { kind: 'removed', refused, orphans: await blobOrphans(sql, hashes) };
}

export function postgresProjectRemoval(pool: pg.Pool): ProjectRemoval {
  return {
    remove: (projectId, belongs, record, lost, createdAt) =>
      transaction(pool, (sql) => remove(sql, { projectId, belongs, record, lost, createdAt })),
  };
}
