import type { DatabaseSync } from 'node:sqlite';
import type { ProjectStore, RevisionDetail } from '../../ports/project-store.js';
import type { ImageRecord } from '../../domain/upload.js';
import type { ProjectListing } from '../../domain/project.js';
import type { RevisionSummary } from '../../domain/bundle.js';
import type { RevisionRef } from '../../domain/review-legacy.js';

interface Row {
  id: string;
  name: string;
  createdAt: string;
  revisionId: string | null;
  label: string | null;
  revisionAt: string | null;
  summary: string | null;
  manifest: string | null;
}

// Projects ordered by their most recent activity: the latest revision, else creation.
const query = `
  SELECT p.id, p.name, p.created_at AS createdAt,
         r.id AS revisionId, r.label, r.created_at AS revisionAt, r.summary, r.manifest_sha256 AS manifest
  FROM projects p
  LEFT JOIN revisions r ON r.id = (
    SELECT id FROM revisions WHERE project_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1)
  ORDER BY COALESCE(r.created_at, p.created_at) DESC, p.id`;

interface RevisionRow {
  projectId: string;
  projectName: string;
  id: string;
  label: string;
  createdAt: string;
  summary: string;
  manifest: string;
}

const revisionColumns = `p.id AS projectId, p.name AS projectName, r.id, r.label, r.created_at AS createdAt,
  r.summary, r.manifest_sha256 AS manifest FROM revisions r JOIN projects p ON p.id = r.project_id`;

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
    // Images only: the manifest is served inside the revision answer, never as a blob.
    servable: db.prepare(
      `SELECT 1 FROM images WHERE thumbnail_sha256 = ?1
       UNION ALL SELECT 1 FROM revision_files WHERE sha256 = ?1 AND path <> 'manifest.json' LIMIT 1`,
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

export function sqliteProjectStore(db: DatabaseSync): ProjectStore {
  const q = statements(db);
  const list = q.list;
  return {
    revision: (projectId, revisionId): RevisionDetail | undefined => {
      const row = (revisionId === 'latest' ? q.latest.get(projectId) : q.byId.get(projectId, revisionId)) as
        RevisionRow | undefined;
      if (!row) return undefined;
      return {
        project: { id: row.projectId, name: row.projectName },
        revision: {
          id: row.id,
          label: row.label,
          createdAt: row.createdAt,
          summary: JSON.parse(row.summary) as RevisionSummary,
        },
        manifestSha256: row.manifest,
        files: q.files.all(row.id) as unknown as { path: string; sha256: string }[],
      };
    },
    revisionRefs: (projectId) => q.refs.all(projectId) as unknown as RevisionRef[],
    images: (hashes) => images(q, hashes),
    servable: (sha) => q.servable.get(sha) !== undefined,
    list: () =>
      (list.all() as unknown as Row[]).map((row): ProjectListing => ({
        id: row.id,
        name: row.name,
        createdAt: row.createdAt,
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
