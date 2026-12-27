/* What comparing two screenshots found, in SQLite (ports/verdict-store.ts). */
import type { DatabaseSync } from 'node:sqlite';
import { pairKey, type Verdict } from '../../domain/look-approvals.js';
import type { VerdictStore } from '../../ports/verdict-store.js';

export function sqliteVerdictStore(db: DatabaseSync): VerdictStore {
  const find = db.prepare('SELECT verdict FROM shot_verdicts WHERE before_sha256 = ? AND after_sha256 = ?');
  const keep = db.prepare(
    `INSERT INTO shot_verdicts (before_sha256, after_sha256, verdict, compared_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (before_sha256, after_sha256) DO UPDATE SET verdict = excluded.verdict,
       compared_at = excluded.compared_at`,
  );
  return {
    find: async (pairs) => {
      const found = new Map<string, Verdict>();
      for (const pair of pairs) {
        const row = find.get(pair.before, pair.after) as { verdict: Verdict } | undefined;
        if (row) found.set(pairKey(pair), row.verdict);
      }
      return found;
    },
    keep: async ({ before, after }, verdict, at) => void keep.run(before, after, verdict, at),
  };
}
