/* A project's sides and its corrected pairs in SQLite. */
import type { DatabaseSync } from 'node:sqlite';
import type { Pair, PairStore } from '../../ports/pair-store.js';
import { transaction } from './transaction.js';

function statements(db: DatabaseSync) {
  return {
    sides: db.prepare(
      `SELECT kind = 'design' AS design, EXISTS (SELECT 1 FROM revisions WHERE project_id = p.id) AS implementation
       FROM projects p WHERE id = ?`,
    ),
    pairs: db.prepare(
      'SELECT kind, implementation, design FROM pairs WHERE project_id = ? ORDER BY kind, implementation',
    ),
    others: db.prepare(
      'SELECT count(*) AS n FROM pairs WHERE project_id = ? AND NOT (kind = ? AND implementation = ?)',
    ),
    set: db.prepare(
      `INSERT INTO pairs (project_id, kind, implementation, design, paired_by, paired_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (project_id, kind, implementation)
       DO UPDATE SET design = excluded.design, paired_by = excluded.paired_by, paired_at = excluded.paired_at`,
    ),
    clear: db.prepare('DELETE FROM pairs WHERE project_id = ? AND kind = ? AND implementation = ?'),
  };
}

export function sqlitePairStore(db: DatabaseSync): PairStore {
  const q = statements(db);
  const sidesOf = (projectId: string) =>
    q.sides.get(projectId) as { design: number; implementation: number } | undefined;
  return {
    sides: async (projectId) => {
      const row = sidesOf(projectId);
      if (!row) return undefined;
      const pairs = (q.pairs.all(projectId) as unknown as Pair[]).map((p) => ({ ...p }));
      return { design: row.design === 1, implementation: row.implementation === 1, pairs };
    },
    set: async (projectId, pair, by, at, limit) =>
      transaction(db, () => {
        if (sidesOf(projectId)?.design !== 1) return 'missing';
        const { kind, implementation, design } = pair;
        if (Number((q.others.get(projectId, kind, implementation) as { n: number }).n) >= limit) return 'full';
        q.set.run(projectId, kind, implementation, design, by, at);
        return 'done';
      }),
    clear: async (projectId, kind, implementation) => {
      q.clear.run(projectId, kind, implementation);
    },
  };
}
