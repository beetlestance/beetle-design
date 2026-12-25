import type { DatabaseSync } from 'node:sqlite';
import type { ReviewFile } from '../../domain/review.js';
import type { ReviewStore } from '../../ports/review-store.js';
import { insertAuditEvent } from './access-store.js';
import { transaction } from './transaction.js';

/** Reviews as one JSON document per project. The version check is in the statement itself. */
export function sqliteReviewStore(db: DatabaseSync): ReviewStore {
  const q = {
    read: db.prepare('SELECT version, body FROM reviews WHERE project_id = ?'),
    insert: db.prepare(
      `INSERT INTO reviews (project_id, version, body, updated_at) VALUES (?, 1, ?, ?)
       ON CONFLICT (project_id) DO NOTHING`,
    ),
    update: db.prepare(
      'UPDATE reviews SET version = version + 1, body = ?, updated_at = ? WHERE project_id = ? AND version = ?',
    ),
    cleared: db.prepare('SELECT 1 FROM revisions WHERE id = ? AND cleared_at IS NOT NULL'),
  };
  return {
    read: async (projectId) => {
      const row = q.read.get(projectId) as { version: number; body: string } | undefined;
      return row && { version: row.version, file: JSON.parse(row.body) as ReviewFile };
    },
    write: async (projectId, expected, file, at, { records = [], judged = [] } = {}) =>
      transaction(db, () => {
        if (judged.some((id) => q.cleared.get(id))) return false;
        const body = JSON.stringify(file);
        const result = expected === 0 ? q.insert.run(projectId, body, at) : q.update.run(body, at, projectId, expected);
        if (Number(result.changes) !== 1) return false;
        for (const record of records) insertAuditEvent(db, record);
        return true;
      }),
  };
}
