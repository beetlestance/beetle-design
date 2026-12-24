/* A design's comments, decisions and sorted breaks in SQLite, one row each holding the item as JSON. A write
   that checks stored state does so inside its transaction. */
import type { DatabaseSync } from 'node:sqlite';
import type { DesignComment, DesignDecision, DesignSorted } from '@beetle-design/contracts';
import type { DesignReviewStore } from '../../ports/design-review-store.js';
import { transaction } from './transaction.js';

function statements(db: DatabaseSync) {
  return {
    design: db.prepare("SELECT 1 FROM projects WHERE id = ? AND kind = 'design'"),
    comments: db.prepare(
      `SELECT body FROM design_comments WHERE project_id = ?1 AND (?2 IS NULL OR screen = ?2)
       ORDER BY created_at, id`,
    ),
    decisions: db.prepare(
      'SELECT body FROM design_decisions WHERE project_id = ?1 AND (?2 IS NULL OR screen = ?2) ORDER BY screen',
    ),
    byId: db.prepare('SELECT body FROM design_comments WHERE project_id = ? AND id = ?'),
    count: db.prepare('SELECT count(*) AS n FROM design_comments WHERE project_id = ?'),
    add: db.prepare('INSERT INTO design_comments (project_id, id, screen, created_at, body) VALUES (?, ?, ?, ?, ?)'),
    update: db.prepare('UPDATE design_comments SET body = ? WHERE project_id = ? AND id = ?'),
    decide: db.prepare(
      `INSERT INTO design_decisions (project_id, screen, body) VALUES (?, ?, ?)
       ON CONFLICT (project_id, screen) DO UPDATE SET body = excluded.body`,
    ),
    clear: db.prepare('DELETE FROM design_decisions WHERE project_id = ? AND screen = ?'),
    sorted: db.prepare(
      `SELECT body FROM design_sorted WHERE project_id = ?1 AND (?2 IS NULL OR screen = ?2)
       ORDER BY screen, field, problem`,
    ),
    otherSorted: db.prepare(
      `SELECT count(*) AS n FROM design_sorted
       WHERE project_id = ? AND NOT (screen = ? AND field = ? AND problem = ?)`,
    ),
    sort: db.prepare(
      `INSERT INTO design_sorted (project_id, id, screen, field, problem, body) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (project_id, screen, field, problem) DO UPDATE SET id = excluded.id, body = excluded.body`,
    ),
    unsort: db.prepare('DELETE FROM design_sorted WHERE project_id = ? AND id = ?'),
  };
}

const item = <T>(row: unknown): T => JSON.parse((row as { body: string }).body) as T;

export function sqliteDesignReviewStore(db: DatabaseSync): DesignReviewStore {
  const q = statements(db);
  const byId = (projectId: string, id: string) => {
    const row = q.byId.get(projectId, id);
    return row === undefined ? undefined : item<DesignComment>(row);
  };
  return {
    read: async (projectId, screen) => ({
      comments: q.comments.all(projectId, screen ?? null).map((row) => item<DesignComment>(row)),
      decisions: q.decisions.all(projectId, screen ?? null).map((row) => item<DesignDecision>(row)),
      sorted: q.sorted.all(projectId, screen ?? null).map((row) => item<DesignSorted>(row)),
    }),
    comment: async (projectId, id) => byId(projectId, id),
    add: async (projectId, comment, limit) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        if (Number((q.count.get(projectId) as { n: number }).n) >= limit) return 'full';
        q.add.run(projectId, comment.id, comment.screen, comment.at, JSON.stringify(comment));
        return 'added';
      }),
    change: async (projectId, id, change) =>
      transaction(db, () => {
        const found = byId(projectId, id);
        if (!found) return { kind: 'missing' };
        const next = change(found);
        if (!next) return { kind: 'refused', comment: found };
        q.update.run(JSON.stringify(next), projectId, id);
        return { kind: 'changed', comment: next };
      }),
    decide: async (projectId, decision) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        q.decide.run(projectId, decision.screen, JSON.stringify(decision));
        return 'done';
      }),
    clear: async (projectId, screen) => {
      q.clear.run(projectId, screen);
    },
    sort: async (projectId, sorted, limit) =>
      transaction(db, () => {
        const { id, screen, field, problem } = sorted;
        if (q.design.get(projectId) === undefined) return 'missing';
        if (Number((q.otherSorted.get(projectId, screen, field, problem) as { n: number }).n) >= limit) return 'full';
        q.sort.run(projectId, id, screen, field, problem, JSON.stringify(sorted));
        return 'done';
      }),
    unsort: async (projectId, id) => {
      q.unsort.run(projectId, id);
    },
  };
}
