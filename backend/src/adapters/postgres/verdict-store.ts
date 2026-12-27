/* What comparing two screenshots found, in PostgreSQL; the same rules as
   adapters/sqlite/verdict-store.ts. */
import type pg from 'pg';
import { pairKey, type Verdict } from '../../domain/look-approvals.js';
import type { VerdictStore } from '../../ports/verdict-store.js';
import { rows } from './sql.js';

const q = {
  find: `SELECT before_sha256 AS before, after_sha256 AS after, verdict FROM shot_verdicts
         WHERE (before_sha256, after_sha256) IN (SELECT * FROM unnest($1::text[], $2::text[]))`,
  keep: `INSERT INTO shot_verdicts (before_sha256, after_sha256, verdict, compared_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (before_sha256, after_sha256) DO UPDATE SET verdict = excluded.verdict,
           compared_at = excluded.compared_at`,
};

export function postgresVerdictStore(pool: pg.Pool): VerdictStore {
  return {
    find: async (pairs) => {
      if (pairs.length === 0) return new Map();
      const found = await rows<{ before: string; after: string; verdict: Verdict }>(pool, q.find, [
        pairs.map((p) => p.before),
        pairs.map((p) => p.after),
      ]);
      return new Map(found.map((row) => [pairKey(row), row.verdict]));
    },
    keep: async ({ before, after }, verdict, at) => void (await pool.query(q.keep, [before, after, verdict, at])),
  };
}
