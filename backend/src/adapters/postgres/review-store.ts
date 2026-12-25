/* Reviews as one JSON document per project, as adapters/sqlite/review-store.ts. The version check
   is in the statement itself: PostgreSQL re-reads a row another transaction updated before it
   applies the WHERE clause, so two writes from one version cannot both succeed. */
import type pg from 'pg';
import type { ReviewFile } from '../../domain/review.js';
import type { ReviewStore } from '../../ports/review-store.js';
import { insertAuditEvent } from './access-store.js';
import { changed, one, transaction } from './sql.js';

const insert = `INSERT INTO reviews (project_id, version, body, updated_at) VALUES ($1, 1, $2, $3)
                ON CONFLICT (project_id) DO NOTHING`;
const update =
  'UPDATE reviews SET version = version + 1, body = $1, updated_at = $2 WHERE project_id = $3 AND version = $4';
const cleared = 'SELECT 1 FROM revisions WHERE id = ANY($1::text[]) AND cleared_at IS NOT NULL LIMIT 1';

export function postgresReviewStore(pool: pg.Pool): ReviewStore {
  return {
    read: async (projectId) => {
      const row = await one<{ version: number; body: string }>(
        pool,
        'SELECT version, body FROM reviews WHERE project_id = $1',
        [projectId],
      );
      return row && { version: row.version, file: JSON.parse(row.body) as ReviewFile };
    },
    write: (projectId, expected, file, at, { records = [], judged = [] } = {}) =>
      transaction(pool, async (sql) => {
        if (await one(sql, cleared, [judged])) return false;
        const body = JSON.stringify(file);
        const count =
          expected === 0
            ? await changed(sql, insert, [projectId, body, at])
            : await changed(sql, update, [body, at, projectId, expected]);
        if (count !== 1) return false;
        for (const record of records) await insertAuditEvent(sql, record);
        return true;
      }),
  };
}
