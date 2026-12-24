/* A project's sides in SQLite. */
import type { DatabaseSync } from 'node:sqlite';
import type { SidesStore } from '../../ports/sides-store.js';

export function sqliteSidesStore(db: DatabaseSync): SidesStore {
  const sides = db.prepare(
    `SELECT kind = 'design' AS design, EXISTS (SELECT 1 FROM revisions WHERE project_id = p.id) AS implementation
     FROM projects p WHERE id = ?`,
  );
  return {
    read: async (projectId) => {
      const row = sides.get(projectId) as { design: number; implementation: number } | undefined;
      return row && { design: row.design === 1, implementation: row.implementation === 1 };
    },
  };
}
