import type { DatabaseSync } from 'node:sqlite';
import type { ProjectStore } from '../../ports/project-store.js';
import type { ProjectSummary } from '../../domain/project.js';
import type { RevisionSummary } from '../../domain/bundle.js';

interface Row {
  id: string;
  name: string;
  createdAt: string;
  revisionId: string | null;
  label: string | null;
  revisionAt: string | null;
  summary: string | null;
}

// Projects ordered by their most recent activity: the latest revision, else creation.
const query = `
  SELECT p.id, p.name, p.created_at AS createdAt,
         r.id AS revisionId, r.label, r.created_at AS revisionAt, r.summary
  FROM projects p
  LEFT JOIN revisions r ON r.id = (
    SELECT id FROM revisions WHERE project_id = p.id ORDER BY created_at DESC, id DESC LIMIT 1)
  ORDER BY COALESCE(r.created_at, p.created_at) DESC, p.id`;

export function sqliteProjectStore(db: DatabaseSync): ProjectStore {
  const list = db.prepare(query);
  return {
    list: () =>
      (list.all() as unknown as Row[]).map((row): ProjectSummary => ({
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
              },
      })),
  };
}
