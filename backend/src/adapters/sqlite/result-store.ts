/* What browsers found on a design, in SQLite (ports/result-store.ts). */
import type { DatabaseSync } from 'node:sqlite';
import type { ResultStore, StoredResult } from '../../ports/result-store.js';
import { differsBody, dayBefore } from '../result-rows.js';
import { transaction } from './transaction.js';

function statements(db: DatabaseSync) {
  return {
    design: db.prepare("SELECT 1 FROM projects WHERE id = ? AND kind = 'design'"),
    stamp: db.prepare(
      "SELECT count(*) AS n, sum(bytes) AS bytes, max(used_at) AS used FROM design_results WHERE project_id = ? AND name LIKE 's|%'",
    ),
    find: db.prepare(
      `SELECT name, browser, body FROM design_results
       WHERE project_id = ? AND name IN (SELECT value FROM json_each(?))`,
    ),
    used: db.prepare(
      `UPDATE design_results SET used_at = ?
       WHERE project_id = ? AND used_at < ? AND name IN (SELECT value FROM json_each(?))`,
    ),
    keep: db.prepare(
      `INSERT INTO design_results (project_id, name, browser, body, bytes, used_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (project_id, name) DO UPDATE SET browser = excluded.browser, body = excluded.body,
         bytes = excluded.bytes, used_at = excluded.used_at
       WHERE NOT (design_results.name LIKE 's|%' AND design_results.body = '${differsBody}')`,
    ),
    idle: db.prepare('DELETE FROM design_results WHERE project_id = ? AND used_at < ?'),
    over: db.prepare(
      `DELETE FROM design_results WHERE project_id = ?1 AND name IN (
         SELECT name FROM (
           SELECT name, row_number() OVER newest AS n, sum(bytes) OVER newest AS total
           FROM design_results WHERE project_id = ?1 WINDOW newest AS (ORDER BY used_at DESC, name)
         ) WHERE n > ?2 OR total > ?3
       )`,
    ),
  };
}

export function sqliteResultStore(db: DatabaseSync): ResultStore {
  const q = statements(db);
  return {
    stamp: async (projectId) => JSON.stringify(q.stamp.get(projectId)),
    find: async (projectId, names, now) => {
      const asked = JSON.stringify(names);
      const found = q.find.all(projectId, asked) as unknown as StoredResult[];
      if (found.length > 0) q.used.run(now.toISOString(), projectId, dayBefore(now), asked);
      return found;
    },
    keep: async (projectId, results, { now, limits }) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        const at = now.toISOString();
        for (const { name, browser, body } of results)
          q.keep.run(projectId, name, browser, body, Buffer.byteLength(body), at);
        q.idle.run(projectId, limits.usedSince);
        q.over.run(projectId, limits.rows, limits.bytes);
        return 'done';
      }),
  };
}
