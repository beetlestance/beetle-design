/* Projects, revisions and images read from PostgreSQL; the same queries as
   adapters/sqlite/project-store.ts, with numbered parameters and quoted camelCase names. */
import type pg from 'pg';
import type { ProjectSettings, ProjectStore, RevisionDetail } from '../../ports/project-store.js';
import { postgresProjectMove } from './project-move.js';
import type { ImageRecord } from '../../domain/upload.js';
import type { ProjectKind, ProjectListing, RevisionInfo } from '../../domain/project.js';
import type { RevisionSummary } from '../../domain/bundle.js';
import type { RevisionRef } from '../../domain/review-anchors.js';
import { one, rows } from './sql.js';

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
const listQuery = `
  SELECT p.id, p.name, p.kind, p.created_at AS "createdAt", p.organisation_id AS organisation,
         r.id AS "revisionId", r.label, r.created_at AS "revisionAt", r.summary, r.manifest_sha256 AS manifest
  FROM projects p
  LEFT JOIN revisions r ON r.id = (
    SELECT id FROM revisions WHERE project_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1)
  ORDER BY GREATEST(p.created_at, r.created_at, (SELECT max(created_at) FROM design_versions WHERE project_id = p.id)) DESC, p.id`;

interface RevisionRow extends PageRow {
  projectId: string;
  projectName: string;
  manifest: string;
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

const revisionColumns = `p.id AS "projectId", p.name AS "projectName", r.id, r.label, r.created_at AS "createdAt",
  r.summary, r.manifest_sha256 AS manifest, v.id AS "designId", v.name AS "designName", r.cleared_at AS "clearedAt"
  FROM revisions r JOIN projects p ON p.id = r.project_id LEFT JOIN design_versions v ON v.id = r.design_version`;
const pageColumns = `r.id, r.label, r.created_at AS "createdAt", r.summary, v.id AS "designId", v.name AS "designName",
  r.cleared_at AS "clearedAt"
  FROM revisions r LEFT JOIN design_versions v ON v.id = r.design_version`;

const q = {
  byId: `SELECT ${revisionColumns} WHERE r.project_id = $1 AND r.id = $2`,
  latest: `SELECT ${revisionColumns} WHERE r.project_id = $1 ORDER BY r.created_at DESC, r.id DESC LIMIT 1`,
  refs: 'SELECT id, label, created_at AS "createdAt" FROM revisions WHERE project_id = $1 ORDER BY created_at, id',
  files: 'SELECT path, sha256 FROM revision_files WHERE revision_id = $1 ORDER BY path',
  image: `SELECT sha256, width, height, thumbnail_sha256 AS thumb, thumbnail_width AS tw, thumbnail_height AS th
          FROM images WHERE sha256 = ANY($1::text[])`,
  project: 'SELECT id, name FROM projects WHERE id = $1',
  settings:
    'SELECT name, organisation_id AS organisation, kind, largest_text AS "largestText" FROM projects WHERE id = $1',
  owner: 'SELECT project_id AS project FROM revisions WHERE id = $1',
  count: 'SELECT count(*) AS n FROM revisions WHERE project_id = $1',
  cursor: 'SELECT created_at AS "createdAt", id FROM revisions WHERE project_id = $1 AND id = $2',
  first: `SELECT ${pageColumns} WHERE r.project_id = $1 ORDER BY r.created_at DESC, r.id DESC LIMIT $2`,
  after: `SELECT ${pageColumns}
          WHERE r.project_id = $1 AND (r.created_at < $2 OR (r.created_at = $2 AND r.id < $3))
          ORDER BY r.created_at DESC, r.id DESC LIMIT $4`,
  // Decoded images (shots and boards) of this project's revisions; never the manifest.
  projectImage: `SELECT 1 FROM revision_files f JOIN revisions r ON r.id = f.revision_id JOIN images i ON i.sha256 = f.sha256
                 WHERE r.project_id = $1 AND f.sha256 = $2 AND f.path <> 'manifest.json' LIMIT 1`,
  // Images only: the manifest is served inside the revision answer, never as a blob.
  blobProjects: `SELECT r.project_id AS project FROM revision_files f JOIN revisions r ON r.id = f.revision_id
             WHERE f.sha256 = $1 AND f.path <> 'manifest.json'
             UNION SELECT r.project_id FROM images i JOIN revision_files f ON f.sha256 = i.sha256
             JOIN revisions r ON r.id = f.revision_id WHERE i.thumbnail_sha256 = $1 AND f.path <> 'manifest.json'`,
};

interface ImageRow {
  sha256: string;
  width: number;
  height: number;
  thumb: string;
  tw: number;
  th: number;
}

/** Decoded images by SHA-256, read in one query. */
export async function imagesOf(pool: pg.Pool, hashes: readonly string[]): Promise<Map<string, ImageRecord>> {
  const found = new Map<string, ImageRecord>();
  const unique = [...new Set(hashes)];
  if (unique.length === 0) return found;
  for (const row of await rows<ImageRow>(pool, q.image, [unique]))
    found.set(row.sha256, {
      sha256: row.sha256,
      width: row.width,
      height: row.height,
      thumbnail: { sha256: row.thumb, width: row.tw, height: row.th },
    });
  return found;
}

const info = (row: PageRow): RevisionInfo => ({
  id: row.id,
  label: row.label,
  createdAt: row.createdAt,
  summary: JSON.parse(row.summary) as RevisionSummary,
});

async function revisionPage(pool: pg.Pool, projectId: string, cursor: string | undefined, limit: number) {
  const total = (await one<{ n: number }>(pool, q.count, [projectId]))?.n ?? 0;
  if (cursor === undefined)
    return { revisions: (await rows<PageRow>(pool, q.first, [projectId, limit])).map(listed), total };
  const at = await one<{ createdAt: string; id: string }>(pool, q.cursor, [projectId, cursor]);
  if (!at) return undefined;
  const page = await rows<PageRow>(pool, q.after, [projectId, at.createdAt, at.id, limit]);
  return { revisions: page.map(listed), total };
}

const revisionRow = (pool: pg.Pool, projectId: string, revisionId: string) =>
  revisionId === 'latest'
    ? one<RevisionRow>(pool, q.latest, [projectId])
    : one<RevisionRow>(pool, q.byId, [projectId, revisionId]);

/** The design's version the upload named, while the design has it. */
const builtFrom = ({ designId, designName }: PageRow) =>
  designId !== null && designName !== null ? { design: { id: designId, name: designName } } : {};

const clearedOn = ({ clearedAt }: PageRow) => (clearedAt === null ? {} : { cleared: clearedAt });

const listed = (row: PageRow): RevisionDetail['revision'] => ({ ...info(row), ...builtFrom(row), ...clearedOn(row) });

const listing = (row: Row): ProjectListing => ({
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
});

export function postgresProjectStore(pool: pg.Pool): ProjectStore {
  return {
    revision: async (projectId, revisionId): Promise<RevisionDetail | undefined> => {
      const row = await revisionRow(pool, projectId, revisionId);
      if (!row) return undefined;
      return {
        project: { id: row.projectId, name: row.projectName },
        revision: listed(row),
        manifestSha256: row.manifest,
        files: await rows<{ path: string; sha256: string }>(pool, q.files, [row.id]),
      };
    },
    project: (projectId) => one<{ id: string; name: string }>(pool, q.project, [projectId]),
    settings: (projectId) => one<ProjectSettings>(pool, q.settings, [projectId]),
    revisionInfo: async (projectId, revisionId) => {
      const row = await revisionRow(pool, projectId, revisionId);
      return row && { ...info(row), ...clearedOn(row), manifestSha256: row.manifest };
    },
    revisionOwner: async (revisionId) => (await one<{ project: string }>(pool, q.owner, [revisionId]))?.project,
    revisionPage: (projectId, cursor, limit) => revisionPage(pool, projectId, cursor, limit),
    projectImage: async (projectId, sha) => (await one(pool, q.projectImage, [projectId, sha])) !== undefined,
    revisionRefs: (projectId) => rows<RevisionRef>(pool, q.refs, [projectId]),
    images: (hashes) => imagesOf(pool, hashes),
    blobProjects: async (sha) => (await rows<{ project: string }>(pool, q.blobProjects, [sha])).map((r) => r.project),
    move: postgresProjectMove(pool),
    list: async () => (await rows<Row>(pool, listQuery)).map(listing),
  };
}
