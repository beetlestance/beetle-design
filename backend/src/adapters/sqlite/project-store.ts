import type { DatabaseSync } from 'node:sqlite';
import type { ProjectStore } from '../../ports/project-store.js';
import type { ProjectSummary } from '../../domain/project.js';

export function sqliteProjectStore(db: DatabaseSync): ProjectStore {
  const list = db.prepare('SELECT id, name, created_at AS createdAt FROM projects ORDER BY created_at DESC, id');
  return { list: () => list.all() as unknown as ProjectSummary[] };
}
