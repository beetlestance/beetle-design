import type { DatabaseSync } from 'node:sqlite';
import type { ProjectSettings, ProjectStore, RevisionDetail } from '../../ports/project-store.js';
import { sqliteProjectMove } from './project-move.js';
import type { ImageRecord } from '../../domain/upload.js';
import type { ProjectKind, ProjectListing, RevisionInfo } from '../../domain/project.js';
import type { RevisionSummary } from '../../domain/bundle.js';
import type { RevisionRef } from '../../domain/review-anchors.js';

interface Row {
  id: string;
  name: string;
  kind: ProjectKind;
  createdAt: string;
  organisation: string;
  revisionId: string | null;
  label: string | null;
  revisionAt: string | null;
  summary: string | null;
  manifest: string | null;
}

// Projects ordered by their most recent activity: the later of the latest revision and design version, else creation.
const query = `
  SELECT p.id, p.name, p.kind, p.created_at AS createdAt, p.organisation_id AS organisation,
         r.id AS revisionId, r.label, r.created_at AS revisionAt, r.summary, r.manifest_sha256 AS manifest
  FROM projects p
  LEFT JOIN revisions r ON r.id = (
    SELECT id FROM revisions WHERE project_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1)
  ORDER BY max(p.created_at, COALESCE(r.created_at, ''), COALESCE((SELECT max(created_at) FROM design_versions WHERE project_id = p.id), '')) DESC, p.id`;

interface RevisionRow {
  projectId: string;
  projectName: string;
  id: string;
  label: string;
  createdAt: string;
  summary: string;
  manifest: string;
  designId: string | null;
  designName: string | null;
  clearedAt: string | null;
}

const revisionColumns = `p.id AS projectId, p.name AS projectName, r.id, r.label, r.created_at AS createdAt,
  r.summary, r.manifest_sha256 AS manifest, v.id AS designId, v.name AS designName, r.cleared_at AS clearedAt
  FROM revisions r JOIN projects p ON p.id = r.project_id LEFT JOIN design_versions v ON v.id = r.design_version`;
const pageColumns = `r.id, r.label, r.created_at AS createdAt, r.summary, v.id AS designId, v.name AS designName,
  r.cleared_at AS clearedAt
  FROM revisions r LEFT JOIN design_versions v ON v.id = r.design_version`;

function statements(db: DatabaseSync) {
  return {
    list: db.prepare(query),
    byId: db.prepare(`SELECT ${revisionColumns} WHERE r.project_id = ? AND r.id = ?`),
    latest: db.prepare(
      `SELECT ${revisionColumns} WHERE r.project_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 1`,
    ),
    refs: db.prepare(
      'SELECT id, label, created_at AS createdAt FROM revisions WHERE project_id = ? ORDER BY created_at, id',
    ),
    files: db.prepare('SELECT path, sha256 FROM revision_files WHERE revision_id = ? ORDER BY path'),
    image: db.prepare(
      `SELECT sha256, width, height, thumbnail_sha256 AS thumb, thumbnail_width AS tw, thumbnail_height AS th
       FROM images WHERE sha256 = ?`,
    ),
    project: db.prepare('SELECT id, name FROM projects WHERE id = ?'),
    settings: db.prepare(
      'SELECT name, organisation_id AS organisation, kind, largest_text AS "largestText" FROM projects WHERE id = ?',
    ),
    owner: db.prepare('SELECT project_id AS project FROM revisions WHERE id = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM revisions WHERE project_id = ?'),
    cursor: db.prepare('SELECT created_at AS createdAt, id FROM revisions WHERE project_id = ? AND id = ?'),
    first: db.prepare(`SELECT ${pageColumns} WHERE r.project_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ?`),
    after: db.prepare(
      `SELECT ${pageColumns}
       WHERE r.project_id = ?1 AND (r.created_at < ?2 OR (r.created_at = ?2 AND r.id < ?3))
       ORDER BY r.created_at DESC, r.id DESC LIMIT ?4`,
    ),
    // Decoded images (shots and boards) of this project's revisions; never the manifest.
    projectImage: db.prepare(
      `SELECT 1 FROM revision_files f JOIN revisions r ON r.id = f.revision_id JOIN images i ON i.sha256 = f.sha256
       WHERE r.project_id = ? AND f.sha256 = ? AND f.path <> 'manifest.json' LIMIT 1`,
    ),
    // Images only: the manifest is served inside the revision answer, never as a blob.
    blobProjects: db.prepare(
      `SELECT r.project_id AS project FROM revision_files f JOIN revisions r ON r.id = f.revision_id
       WHERE f.sha256 = ?1 AND f.path <> 'manifest.json'
       UNION SELECT r.project_id FROM images i JOIN revision_files f ON f.sha256 = i.sha256
       JOIN revisions r ON r.id = f.revision_id WHERE i.thumbnail_sha256 = ?1 AND f.path <> 'manifest.json'`,
    ),
  };
}

function images(q: ReturnType<typeof statements>, hashes: readonly string[]): Map<string, ImageRecord> {
  const found = new Map<string, ImageRecord>();
  for (const sha of new Set(hashes)) {
    const row = q.image.get(sha) as
      { sha256: string; width: number; height: number; thumb: string; tw: number; th: number } | undefined;
    if (row)
      found.set(sha, {
        sha256: row.sha256,
        width: row.width,
        height: row.height,
        thumbnail: { sha256: row.thumb, width: row.tw, height: row.th },
      });
  }
  return found;
}

interface PageRow {
  id: string;
  label: string;
  createdAt: string;
  summary: string;
  designId: string | null;
  designName: string | null;
  clearedAt: string | null;
}

const info = (row: PageRow): RevisionInfo => ({
  id: row.id,
  label: row.label,
  createdAt: row.createdAt,
  summary: JSON.parse(row.summary) as RevisionSummary,
});

function revisionPage(q: ReturnType<typeof statements>, projectId: string, cursor: string | undefined, limit: number) {
  const total = (q.count.get(projectId) as { n: number }).n;
  if (cursor === undefined)
    return { revisions: (q.first.all(projectId, limit) as unknown as PageRow[]).map(listed), total };
  const at = q.cursor.get(projectId, cursor) as { createdAt: string; id: string } | undefined;
  if (!at) return undefined;
  return { revisions: (q.after.all(projectId, at.createdAt, at.id, limit) as unknown as PageRow[]).map(listed), total };
}

function revisionRow(q: ReturnType<typeof statements>, projectId: string, revisionId: string) {
  return (revisionId === 'latest' ? q.latest.get(projectId) : q.byId.get(projectId, revisionId)) as
    RevisionRow | undefined;
}

/** The design's version the upload named, while the design has it. */
const builtFrom = ({ designId, designName }: Pick<RevisionRow, 'designId' | 'designName'>) =>
  designId !== null && designName !== null ? { design: { id: designId, name: designName } } : {};

const clearedOn = ({ clearedAt }: Pick<RevisionRow, 'clearedAt'>) => (clearedAt === null ? {} : { cleared: clearedAt });

const listed = (row: PageRow): RevisionDetail['revision'] => ({ ...info(row), ...builtFrom(row), ...clearedOn(row) });

/** Reads run synchronously on `node:sqlite`; each method answers an already settled promise. */
export function sqliteProjectStore(db: DatabaseSync): ProjectStore {
  const q = statements(db);
  const list = q.list;
  return {
    revision: async (projectId, revisionId): Promise<RevisionDetail | undefined> => {
      const row = revisionRow(q, projectId, revisionId);
      if (!row) return undefined;
      return {
        project: { id: row.projectId, name: row.projectName },
        revision: listed(row),
        manifestSha256: row.manifest,
        files: q.files.all(row.id) as unknown as { path: string; sha256: string }[],
      };
    },
    project: async (projectId) => q.project.get(projectId) as { id: string; name: string } | undefined,
    settings: async (projectId) => q.settings.get(projectId) as ProjectSettings | undefined,
    revisionInfo: async (projectId, revisionId) => {
      const row = revisionRow(q, projectId, revisionId);
      return row && { ...info(row), ...clearedOn(row), manifestSha256: row.manifest };
    },
    revisionOwner: async (revisionId) => (q.owner.get(revisionId) as { project: string } | undefined)?.project,
    revisionPage: async (projectId, cursor, limit) => revisionPage(q, projectId, cursor, limit),
    projectImage: async (projectId, sha) => q.projectImage.get(projectId, sha) !== undefined,
    revisionRefs: async (projectId) => q.refs.all(projectId) as unknown as RevisionRef[],
    images: async (hashes) => images(q, hashes),
    blobProjects: async (sha) => (q.blobProjects.all(sha) as unknown as { project: string }[]).map((r) => r.project),
    move: sqliteProjectMove(db),
    list: async () =>
      (list.all() as unknown as Row[]).map((row): ProjectListing => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        createdAt: row.createdAt,
        organisation: row.organisation,
        latest:
          row.revisionId === null
            ? null
            : {
                id: row.revisionId,
                label: row.label ?? '',
                createdAt: row.revisionAt ?? '',
                summary: JSON.parse(row.summary ?? '{}') as RevisionSummary,
                manifestSha256: row.manifest ?? '',
              },
      })),
  };
}
