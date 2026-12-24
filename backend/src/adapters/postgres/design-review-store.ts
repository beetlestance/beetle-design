/* A design's comments, decisions and sorted breaks in PostgreSQL; the same rules as
   adapters/sqlite/design-review-store.ts. A write that checks stored state runs in one
   transaction holding the write lock. */
import type pg from 'pg';
import type { DesignComment, DesignDecision, DesignSorted } from '@beetle-design/contracts';
import type { DesignReviewStore } from '../../ports/design-review-store.js';
import { one, rows, transaction, type Sql } from './sql.js';

const q = {
  design: "SELECT 1 FROM projects WHERE id = $1 AND kind = 'design'",
  comments: `SELECT body FROM design_comments WHERE project_id = $1 AND ($2::text IS NULL OR screen = $2)
             ORDER BY created_at, id`,
  decisions: `SELECT body FROM design_decisions WHERE project_id = $1 AND ($2::text IS NULL OR screen = $2)
              ORDER BY screen`,
  byId: 'SELECT body FROM design_comments WHERE project_id = $1 AND id = $2',
  count: 'SELECT count(*) AS n FROM design_comments WHERE project_id = $1',
  add: 'INSERT INTO design_comments (project_id, id, screen, created_at, body) VALUES ($1, $2, $3, $4, $5)',
  update: 'UPDATE design_comments SET body = $1 WHERE project_id = $2 AND id = $3',
  decide: `INSERT INTO design_decisions (project_id, screen, body) VALUES ($1, $2, $3)
           ON CONFLICT (project_id, screen) DO UPDATE SET body = excluded.body`,
  clear: 'DELETE FROM design_decisions WHERE project_id = $1 AND screen = $2',
  sorted: `SELECT body FROM design_sorted WHERE project_id = $1 AND ($2::text IS NULL OR screen = $2)
           ORDER BY screen, field, problem`,
  otherSorted: `SELECT count(*) AS n FROM design_sorted
                WHERE project_id = $1 AND NOT (screen = $2 AND field = $3 AND problem = $4)`,
  sort: `INSERT INTO design_sorted (project_id, id, screen, field, problem, body) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (project_id, screen, field, problem) DO UPDATE SET id = excluded.id, body = excluded.body`,
  unsort: 'DELETE FROM design_sorted WHERE project_id = $1 AND id = $2',
};

const items = async <T>(sql: Sql, text: string, values: unknown[]) =>
  (await rows<{ body: string }>(sql, text, values)).map((row) => JSON.parse(row.body) as T);

const byId = async (sql: Sql, projectId: string, id: string) =>
  (await items<DesignComment>(sql, q.byId, [projectId, id]))[0];

export function postgresDesignReviewStore(pool: pg.Pool): DesignReviewStore {
  return {
    read: async (projectId, screen) => ({
      comments: await items<DesignComment>(pool, q.comments, [projectId, screen ?? null]),
      decisions: await items<DesignDecision>(pool, q.decisions, [projectId, screen ?? null]),
      sorted: await items<DesignSorted>(pool, q.sorted, [projectId, screen ?? null]),
    }),
    comment: (projectId, id) => byId(pool, projectId, id),
    add: (projectId, comment, limit) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        if (Number((await one<{ n: string | number }>(sql, q.count, [projectId]))?.n ?? 0) >= limit) return 'full';
        await sql.query(q.add, [projectId, comment.id, comment.screen, comment.at, JSON.stringify(comment)]);
        return 'added';
      }),
    change: (projectId, id, change) =>
      transaction(pool, async (sql) => {
        const found = await byId(sql, projectId, id);
        if (!found) return { kind: 'missing' };
        const next = change(found);
        if (!next) return { kind: 'refused', comment: found };
        await sql.query(q.update, [JSON.stringify(next), projectId, id]);
        return { kind: 'changed', comment: next };
      }),
    decide: (projectId, decision) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        await sql.query(q.decide, [projectId, decision.screen, JSON.stringify(decision)]);
        return 'done';
      }),
    clear: async (projectId, screen) => {
      await pool.query(q.clear, [projectId, screen]);
    },
    sort: (projectId, sorted, limit) =>
      transaction(pool, async (sql) => {
        const { id, screen, field, problem } = sorted;
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        const others = await one<{ n: string | number }>(sql, q.otherSorted, [projectId, screen, field, problem]);
        if (Number(others?.n ?? 0) >= limit) return 'full';
        await sql.query(q.sort, [projectId, id, screen, field, problem, JSON.stringify(sorted)]);
        return 'done';
      }),
    unsort: async (projectId, id) => {
      await pool.query(q.unsort, [projectId, id]);
    },
  };
}
