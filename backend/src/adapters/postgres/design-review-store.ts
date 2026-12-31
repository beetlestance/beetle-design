/* A design's comments, decisions and sorted breaks in PostgreSQL; the same rules as
   adapters/sqlite/design-review-store.ts. A write that checks stored state runs in one
   transaction holding the write lock. */
import type pg from 'pg';
import type { DesignComment, DesignDecision, DesignSorted } from '@beetle-design/contracts';
import type { CommentRemoval, DesignReviewStore, Removing } from '../../ports/design-review-store.js';
import { decisionKey, decisionOf, placedOver, withdrawnFrom, type StoredDecision } from '../decision-rows.js';
import { approvalsOf, partKey, type StoredApproval } from '../../domain/design-units.js';
import { countsByDirection } from '../direction-rows.js';
import { insertAuditEvent } from './access-store.js';
import { one, rows, transaction, type Sql } from './sql.js';

const q = {
  design: "SELECT 1 FROM projects WHERE id = $1 AND kind = 'design'",
  comments: `SELECT body FROM design_comments WHERE project_id = $1
             AND direction IS NOT DISTINCT FROM $2::text ORDER BY created_at, id`,
  decisions: 'SELECT body FROM design_decisions WHERE project_id = $1 ORDER BY screen',
  byId: `SELECT body FROM design_comments WHERE project_id = $1 AND id = $2
         AND direction IS NOT DISTINCT FROM $3::text`,
  held: 'SELECT direction, body FROM design_comments WHERE project_id = $1 AND id = $2',
  directed: 'SELECT direction, body FROM design_comments WHERE project_id = $1 AND direction IS NOT NULL',
  state: 'SELECT state FROM directions WHERE project_id = $1 AND id = $2',
  count: `SELECT count(*) AS n FROM design_comments WHERE project_id = $1
          AND direction IS NOT DISTINCT FROM $2::text`,
  add: `INSERT INTO design_comments (project_id, id, screen, created_at, body, direction)
        VALUES ($1, $2, $3, $4, $5, $6)`,
  update: 'UPDATE design_comments SET body = $1 WHERE project_id = $2 AND id = $3',
  decide: `INSERT INTO design_decisions (project_id, screen, body) VALUES ($1, $2, $3)
           ON CONFLICT (project_id, screen) DO UPDATE SET body = excluded.body`,
  decided: 'SELECT body FROM design_decisions WHERE project_id = $1 AND screen = $2',
  keep: `INSERT INTO design_decisions (project_id, screen, body) VALUES ($1, $2, $3)
         ON CONFLICT (project_id, screen) DO NOTHING`,
  clear: 'DELETE FROM design_decisions WHERE project_id = $1 AND screen = $2',
  clearStates: "DELETE FROM design_decisions WHERE project_id = $1 AND screen LIKE $2::text || '/%'",
  parts: 'SELECT body FROM design_part_approvals WHERE project_id = $1 ORDER BY part',
  approvePart: `INSERT INTO design_part_approvals (project_id, part, body) VALUES ($1, $2, $3)
                ON CONFLICT (project_id, part) DO UPDATE SET body = excluded.body`,
  clearPart: 'DELETE FROM design_part_approvals WHERE project_id = $1 AND part = $2',
  remove: 'DELETE FROM design_comments WHERE project_id = $1 AND id = $2',
  sorted: 'SELECT body FROM design_sorted WHERE project_id = $1 ORDER BY screen, field, problem',
  otherSorted: `SELECT count(*) AS n FROM design_sorted
                WHERE project_id = $1 AND NOT (screen = $2 AND field = $3 AND problem = $4)`,
  sort: `INSERT INTO design_sorted (project_id, id, screen, field, problem, body) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (project_id, screen, field, problem) DO UPDATE SET id = excluded.id, body = excluded.body`,
  unsort: 'DELETE FROM design_sorted WHERE project_id = $1 AND id = $2',
};

const items = async <T>(sql: Sql, text: string, values: unknown[]) =>
  (await rows<{ body: string }>(sql, text, values)).map((row) => JSON.parse(row.body) as T);

const byId = async (sql: Sql, projectId: string, id: string, direction: string | undefined) =>
  (await items<DesignComment>(sql, q.byId, [projectId, id, direction ?? null]))[0];

/** Why a direction's comments cannot be written; undefined for the design's and an open direction's. */
async function shut(sql: Sql, projectId: string, direction: string | undefined) {
  if (direction === undefined) return undefined;
  const found = await one<{ state: string }>(sql, q.state, [projectId, direction]);
  if (!found) return 'missing';
  return found.state === 'open' ? undefined : 'closed';
}

function remove(
  pool: pg.Pool,
  { projectId, id, direction }: { projectId: string; id: string; direction: string | undefined },
  removing: Removing,
): Promise<CommentRemoval> {
  return transaction(pool, async (sql): Promise<CommentRemoval> => {
    const found = await byId(sql, projectId, id, direction);
    if (!found) return { kind: 'missing' };
    if (await shut(sql, projectId, direction)) return { kind: 'closed' };
    if (!removing.allowed(found)) return { kind: 'refused', comment: found };
    await sql.query(q.remove, [projectId, id]);
    for (const sorted of await items<DesignSorted>(sql, q.sorted, [projectId]))
      if (sorted.comment === id) await sql.query(q.unsort, [projectId, sorted.id]);
    await insertAuditEvent(sql, removing.record(found));
    return { kind: 'removed' };
  });
}

/** What has that id already, wherever it is; undefined when it is free. */
async function held(sql: Sql, projectId: string, id: string, direction: string | undefined) {
  const had = await one<{ direction: string | null; body: string }>(sql, q.held, [projectId, id]);
  if (!had) return undefined;
  return had.direction === (direction ?? null) ? { saved: JSON.parse(had.body) as DesignComment } : 'taken';
}

type Comments = Pick<DesignReviewStore, 'comment' | 'directionCounts' | 'add' | 'change' | 'remove'>;

function comments(pool: pg.Pool): Comments {
  return {
    comment: (projectId, id, direction) => byId(pool, projectId, id, direction),
    directionCounts: async (projectId) =>
      countsByDirection(await rows<{ direction: string; body: string }>(pool, q.directed, [projectId])),
    add: (projectId, comment, limit, direction) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        const had = await held(sql, projectId, comment.id, direction);
        if (had) return had;
        const refused = await shut(sql, projectId, direction);
        if (refused) return refused;
        const count = await one<{ n: string | number }>(sql, q.count, [projectId, direction ?? null]);
        if (Number(count?.n ?? 0) >= limit) return 'full';
        const { id, screen, at } = comment;
        await sql.query(q.add, [projectId, id, screen, at, JSON.stringify(comment), direction ?? null]);
        return 'added';
      }),
    change: (projectId, id, change, direction) =>
      transaction(pool, async (sql) => {
        const found = await byId(sql, projectId, id, direction);
        if (!found) return { kind: 'missing' };
        if (await shut(sql, projectId, direction)) return { kind: 'closed' };
        const next = change(found);
        if (!next) return { kind: 'refused', comment: found };
        await sql.query(q.update, [JSON.stringify(next), projectId, id]);
        return { kind: 'changed', comment: next };
      }),
    remove: (projectId, id, removing, direction) => remove(pool, { projectId, id, direction }, removing),
  };
}

type Decisions = Pick<DesignReviewStore, 'decide' | 'clear' | 'clearState'>;

async function clearScreen(sql: Sql, projectId: string, screen: string) {
  await sql.query(q.clear, [projectId, screen]);
  await sql.query(q.clearStates, [projectId, screen]);
}

function decisions(pool: pg.Pool): Decisions {
  return {
    decide: (projectId, decision) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        if (decision.state === undefined) await clearScreen(sql, projectId, decision.screen);
        await sql.query(q.decide, [projectId, decisionKey(decision), JSON.stringify(decision)]);
        return 'done';
      }),
    clear: (projectId, screen) => transaction(pool, (sql) => clearScreen(sql, projectId, screen)),
    clearState: (projectId, at, split) =>
      transaction(pool, async (sql) => {
        const [whole] = await items<DesignDecision>(sql, q.decided, [projectId, at.screen]);
        const rest = whole ? split(whole) : [];
        if (!rest) return 'changed';
        for (const kept of rest) await sql.query(q.keep, [projectId, decisionKey(kept), JSON.stringify(kept)]);
        await sql.query(q.clear, [projectId, decisionKey(at)]);
        await sql.query(q.clear, [projectId, at.screen]);
        return 'done';
      }),
  };
}

type Parts = Pick<DesignReviewStore, 'approveParts' | 'clearParts'>;

function parts(pool: pg.Pool): Parts {
  return {
    approveParts: (projectId, approvals, decisions) =>
      transaction(pool, async (sql) => {
        if ((await one(sql, q.design, [projectId])) === undefined) return 'missing';
        for (const a of approvals) await sql.query(q.approvePart, [projectId, partKey(a), JSON.stringify(a)]);
        for (const d of decisions) {
          const [replaced] = await items<StoredDecision>(sql, q.decided, [projectId, decisionKey(d)]);
          await sql.query(q.decide, [projectId, decisionKey(d), JSON.stringify(placedOver(d, replaced))]);
        }
        return 'done';
      }),
    clearParts: (projectId, keys, gone) =>
      transaction(pool, async (sql) => {
        for (const key of keys) await sql.query(q.clearPart, [projectId, key]);
        for (const row of await items<StoredDecision>(sql, q.decisions, [projectId])) {
          const left = withdrawnFrom(row, gone);
          if (left === undefined) await sql.query(q.clear, [projectId, decisionKey(row)]);
          else if (left !== row) await sql.query(q.decide, [projectId, decisionKey(row), JSON.stringify(left)]);
        }
      }),
  };
}

export function postgresDesignReviewStore(pool: pg.Pool): DesignReviewStore {
  const only = <T>(direction: string | undefined, text: string, values: unknown[]) =>
    direction === undefined ? items<T>(pool, text, values) : Promise.resolve<T[]>([]);
  return {
    ...comments(pool),
    read: async (projectId, direction) => ({
      comments: await items<DesignComment>(pool, q.comments, [projectId, direction ?? null]),
      decisions: (await only<StoredDecision>(direction, q.decisions, [projectId])).map(decisionOf),
      sorted: await only<DesignSorted>(direction, q.sorted, [projectId]),
      ...approvalsOf(await only<StoredApproval>(direction, q.parts, [projectId])),
    }),
    ...parts(pool),
    ...decisions(pool),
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
