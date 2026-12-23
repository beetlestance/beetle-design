/* A project's sides and its corrected pairs in PostgreSQL; the same rules as
   adapters/sqlite/pair-store.ts. */
import type pg from 'pg';
import type { Pair, PairStore } from '../../ports/pair-store.js';
import { one, rows, transaction, type Sql } from './sql.js';

const q = {
  sides: `SELECT kind = 'design' AS design, EXISTS (SELECT 1 FROM revisions WHERE project_id = p.id) AS implementation
          FROM projects p WHERE id = $1`,
  pairs: 'SELECT kind, implementation, design FROM pairs WHERE project_id = $1 ORDER BY kind, implementation',
  others: 'SELECT count(*) AS n FROM pairs WHERE project_id = $1 AND NOT (kind = $2 AND implementation = $3)',
  set: `INSERT INTO pairs (project_id, kind, implementation, design, paired_by, paired_at) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (project_id, kind, implementation)
        DO UPDATE SET design = excluded.design, paired_by = excluded.paired_by, paired_at = excluded.paired_at`,
  clear: 'DELETE FROM pairs WHERE project_id = $1 AND kind = $2 AND implementation = $3',
};

const sidesOf = (sql: Sql, projectId: string) =>
  one<{ design: boolean; implementation: boolean }>(sql, q.sides, [projectId]);

export function postgresPairStore(pool: pg.Pool): PairStore {
  return {
    sides: async (projectId) => {
      const sides = await sidesOf(pool, projectId);
      return sides && { ...sides, pairs: await rows<Pair>(pool, q.pairs, [projectId]) };
    },
    set: (projectId, pair, by, at, limit) =>
      transaction(pool, async (sql) => {
        if (!(await sidesOf(sql, projectId))?.design) return 'missing';
        const { kind, implementation, design } = pair;
        const others = await one<{ n: string | number }>(sql, q.others, [projectId, kind, implementation]);
        if (Number(others?.n ?? 0) >= limit) return 'full';
        await sql.query(q.set, [projectId, kind, implementation, design, by, at]);
        return 'done';
      }),
    clear: async (projectId, kind, implementation) => {
      await pool.query(q.clear, [projectId, kind, implementation]);
    },
  };
}
