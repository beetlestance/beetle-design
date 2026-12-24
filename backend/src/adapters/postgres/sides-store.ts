/* A project's sides in PostgreSQL; the same rules as adapters/sqlite/sides-store.ts. */
import type pg from 'pg';
import type { SidesStore } from '../../ports/sides-store.js';
import { one } from './sql.js';

const sides = `SELECT kind = 'design' AS design, EXISTS (SELECT 1 FROM revisions WHERE project_id = p.id) AS implementation
               FROM projects p WHERE id = $1`;

export function postgresSidesStore(pool: pg.Pool): SidesStore {
  return {
    read: (projectId) => one<{ design: boolean; implementation: boolean }>(pool, sides, [projectId]),
  };
}
