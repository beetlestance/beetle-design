/* What browsers found on a design, in PostgreSQL; the same rules as
   adapters/sqlite/result-store.ts. */
import type pg from 'pg';
import type { ResultStore, StoredResult } from '../../ports/result-store.js';
import { dayBefore, differsBody } from '../result-rows.js';
import { one, rows, transaction } from './sql.js';

const q = {
  design: "SELECT 1 FROM projects WHERE id = $1 AND kind = 'design'",
  stamp:
    "SELECT count(*) AS n, sum(bytes) AS bytes, max(used_at) AS used FROM design_results WHERE project_id = $1 AND name LIKE 'w|%'",
  find: 'SELECT name, browser, body FROM design_results WHERE project_id = $1 AND name = ANY($2::text[])',
  used: 'UPDATE design_results SET used_at = $1 WHERE project_id = $2 AND used_at < $3 AND name = ANY($4::text[])',
  // One statement for a batch; the names in it are distinct.
  keep: `INSERT INTO design_results (project_id, name, browser, body, bytes, used_at)
         SELECT $1, r.name, r.browser, r.body, octet_length(r.body), $2
         FROM unnest($3::text[], $4::text[], $5::text[]) AS r(name, browser, body)
         ON CONFLICT (project_id, name) DO UPDATE SET browser = excluded.browser, body = excluded.body,
           bytes = excluded.bytes, used_at = excluded.used_at
         WHERE NOT (design_results.name LIKE 'w|%' AND design_results.body = '${differsBody}')`,
  idle: 'DELETE FROM design_results WHERE project_id = $1 AND used_at < $2',
  over: `DELETE FROM design_results WHERE project_id = $1 AND name IN (
           SELECT name FROM (
             SELECT name, row_number() OVER newest AS n, sum(bytes) OVER newest AS total
             FROM design_results WHERE project_id = $1 WINDOW newest AS (ORDER BY used_at DESC, name)
           ) AS ranked WHERE n > $2 OR total > $3
         )`,
};

export function postgresResultStore(pool: pg.Pool): ResultStore {
  return {
    stamp: async (projectId) => JSON.stringify(await one(pool, q.stamp, [projectId])),
    find: async (projectId, names, now) => {
      const found = await rows<StoredResult>(pool, q.find, [projectId, names]);
      if (found.length > 0) await pool.query(q.used, [now.toISOString(), projectId, dayBefore(now), names]);
      return found;
    },
    keep: (projectId, results, { now, limits }) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        const columns = (['name', 'browser', 'body'] as const).map((key) => results.map((r) => r[key]));
        await sql.query(q.keep, [projectId, now.toISOString(), ...columns]);
        await sql.query(q.idle, [projectId, limits.usedSince]);
        await sql.query(q.over, [projectId, limits.rows, limits.bytes]);
        return 'done';
      }),
  };
}
