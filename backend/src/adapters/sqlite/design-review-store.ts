/* A design's comments, decisions and sorted breaks in SQLite, one row each holding the item as JSON. A write
   that checks stored state does so inside its transaction. */
import type { DatabaseSync } from 'node:sqlite';
import type { DesignComment, DesignDecision, DesignSorted } from '@beetle-design/contracts';
import type { CommentRemoval, DesignReviewStore, Removing } from '../../ports/design-review-store.js';
import { decisionKey, decisionOf, placedOver, withdrawnFrom, type StoredDecision } from '../decision-rows.js';
import { approvalsOf, partKey, type StoredApproval } from '../../domain/design-units.js';
import { countsByDirection } from '../direction-rows.js';
import { insertAuditEvent } from './access-store.js';
import { transaction } from './transaction.js';

function statements(db: DatabaseSync) {
  return {
    design: db.prepare("SELECT 1 FROM projects WHERE id = ? AND kind = 'design'"),
    comments: db.prepare(
      'SELECT body FROM design_comments WHERE project_id = ? AND direction IS ? ORDER BY created_at, id',
    ),
    decisions: db.prepare('SELECT body FROM design_decisions WHERE project_id = ? ORDER BY screen'),
    byId: db.prepare('SELECT body FROM design_comments WHERE project_id = ? AND id = ? AND direction IS ?'),
    held: db.prepare('SELECT direction, body FROM design_comments WHERE project_id = ? AND id = ?'),
    directed: db.prepare('SELECT direction, body FROM design_comments WHERE project_id = ? AND direction IS NOT NULL'),
    state: db.prepare('SELECT state FROM directions WHERE project_id = ? AND id = ?'),
    count: db.prepare('SELECT count(*) AS n FROM design_comments WHERE project_id = ? AND direction IS ?'),
    add: db.prepare(
      'INSERT INTO design_comments (project_id, id, screen, created_at, body, direction) VALUES (?, ?, ?, ?, ?, ?)',
    ),
    update: db.prepare('UPDATE design_comments SET body = ? WHERE project_id = ? AND id = ?'),
    decide: db.prepare(
      `INSERT INTO design_decisions (project_id, screen, body) VALUES (?, ?, ?)
       ON CONFLICT (project_id, screen) DO UPDATE SET body = excluded.body`,
    ),
    decided: db.prepare('SELECT body FROM design_decisions WHERE project_id = ? AND screen = ?'),
    keep: db.prepare(
      `INSERT INTO design_decisions (project_id, screen, body) VALUES (?, ?, ?)
       ON CONFLICT (project_id, screen) DO NOTHING`,
    ),
    clear: db.prepare('DELETE FROM design_decisions WHERE project_id = ? AND screen = ?'),
    clearStates: db.prepare("DELETE FROM design_decisions WHERE project_id = ? AND screen LIKE ? || '/%'"),
    parts: db.prepare('SELECT body FROM design_part_approvals WHERE project_id = ? ORDER BY part'),
    approvePart: db.prepare(
      `INSERT INTO design_part_approvals (project_id, part, body) VALUES (?, ?, ?)
       ON CONFLICT (project_id, part) DO UPDATE SET body = excluded.body`,
    ),
    clearPart: db.prepare('DELETE FROM design_part_approvals WHERE project_id = ? AND part = ?'),
    remove: db.prepare('DELETE FROM design_comments WHERE project_id = ? AND id = ?'),
    sorted: db.prepare('SELECT body FROM design_sorted WHERE project_id = ? ORDER BY screen, field, problem'),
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

type Statements = ReturnType<typeof statements>;

/** Why a direction's comments cannot be written; undefined for the design's and an open direction's. */
function shut(q: Statements, projectId: string, direction: string | undefined): 'missing' | 'closed' | undefined {
  if (direction === undefined) return undefined;
  const found = q.state.get(projectId, direction) as { state: string } | undefined;
  if (!found) return 'missing';
  return found.state === 'open' ? undefined : 'closed';
}

const byId = (q: Statements, projectId: string, id: string, direction: string | undefined) => {
  const row = q.byId.get(projectId, id, direction ?? null);
  return row === undefined ? undefined : item<DesignComment>(row);
};

function remove(
  db: DatabaseSync,
  q: Statements,
  { projectId, id, direction }: { projectId: string; id: string; direction: string | undefined },
  removing: Removing,
): CommentRemoval {
  return transaction(db, (): CommentRemoval => {
    const found = byId(q, projectId, id, direction);
    if (!found) return { kind: 'missing' };
    if (shut(q, projectId, direction)) return { kind: 'closed' };
    if (!removing.allowed(found)) return { kind: 'refused', comment: found };
    q.remove.run(projectId, id);
    for (const row of q.sorted.all(projectId)) {
      const sorted = item<DesignSorted>(row);
      if (sorted.comment === id) q.unsort.run(projectId, sorted.id);
    }
    insertAuditEvent(db, removing.record(found));
    return { kind: 'removed' };
  });
}

/** What has that id already, wherever it is; undefined when it is free. */
function held(q: Statements, projectId: string, id: string, direction: string | undefined) {
  const had = q.held.get(projectId, id) as { direction: string | null; body: string } | undefined;
  if (!had) return undefined;
  return had.direction === (direction ?? null) ? { saved: item<DesignComment>(had) } : 'taken';
}

type Comments = Pick<DesignReviewStore, 'comment' | 'directionCounts' | 'add' | 'change' | 'remove'>;

function comments(db: DatabaseSync, q: Statements): Comments {
  return {
    comment: async (projectId, id, direction) => byId(q, projectId, id, direction),
    directionCounts: async (projectId) =>
      countsByDirection(q.directed.all(projectId) as unknown as { direction: string; body: string }[]),
    add: async (projectId, comment, limit, direction) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        const had = held(q, projectId, comment.id, direction);
        if (had) return had;
        const refused = shut(q, projectId, direction);
        if (refused) return refused;
        if (Number((q.count.get(projectId, direction ?? null) as { n: number }).n) >= limit) return 'full';
        const { id, screen, at } = comment;
        q.add.run(projectId, id, screen ?? '', at, JSON.stringify(comment), direction ?? null);
        return 'added';
      }),
    change: async (projectId, id, change, direction) =>
      transaction(db, () => {
        const found = byId(q, projectId, id, direction);
        if (!found) return { kind: 'missing' };
        if (shut(q, projectId, direction)) return { kind: 'closed' };
        const next = change(found);
        if (!next) return { kind: 'refused', comment: found };
        q.update.run(JSON.stringify(next), projectId, id);
        return { kind: 'changed', comment: next };
      }),
    remove: async (projectId, id, removing, direction) => remove(db, q, { projectId, id, direction }, removing),
  };
}

type Decisions = Pick<DesignReviewStore, 'decide' | 'clear' | 'clearState'>;

function decisions(db: DatabaseSync, q: Statements): Decisions {
  const clearScreen = (projectId: string, screen: string) => {
    q.clear.run(projectId, screen);
    q.clearStates.run(projectId, screen);
  };
  return {
    decide: async (projectId, decision) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        if (decision.state === undefined) clearScreen(projectId, decision.screen);
        q.decide.run(projectId, decisionKey(decision), JSON.stringify(decision));
        return 'done';
      }),
    clear: async (projectId, screen) => transaction(db, () => clearScreen(projectId, screen)),
    clearState: async (projectId, at, split) =>
      transaction(db, () => {
        const row = q.decided.get(projectId, at.screen);
        const rest = row === undefined ? [] : split(item<DesignDecision>(row));
        if (!rest) return 'changed';
        for (const one of rest) q.keep.run(projectId, decisionKey(one), JSON.stringify(one));
        q.clear.run(projectId, decisionKey(at));
        q.clear.run(projectId, at.screen);
        return 'done';
      }),
  };
}

type Parts = Pick<DesignReviewStore, 'approveParts' | 'clearParts'>;

function parts(db: DatabaseSync, q: Statements): Parts {
  return {
    approveParts: async (projectId, approvals, decided) =>
      transaction(db, () => {
        if (q.design.get(projectId) === undefined) return 'missing';
        for (const one of approvals) q.approvePart.run(projectId, partKey(one), JSON.stringify(one));
        for (const one of decided) {
          const row = q.decided.get(projectId, decisionKey(one));
          const placed = placedOver(one, row === undefined ? undefined : item<StoredDecision>(row));
          q.decide.run(projectId, decisionKey(one), JSON.stringify(placed));
        }
        return 'done';
      }),
    clearParts: async (projectId, keys, gone) =>
      transaction(db, () => {
        for (const key of keys) q.clearPart.run(projectId, key);
        for (const row of q.decisions.all(projectId).map((found) => item<StoredDecision>(found))) {
          const left = withdrawnFrom(row, gone);
          if (left === undefined) q.clear.run(projectId, decisionKey(row));
          else if (left !== row) q.decide.run(projectId, decisionKey(row), JSON.stringify(left));
        }
      }),
  };
}

export function sqliteDesignReviewStore(db: DatabaseSync): DesignReviewStore {
  const q = statements(db);
  const rows = <T>(query: Statements['decisions'], projectId: string) =>
    query.all(projectId).map((row) => item<T>(row));
  return {
    ...comments(db, q),
    read: async (projectId, direction) => ({
      comments: q.comments.all(projectId, direction ?? null).map((row) => item<DesignComment>(row)),
      decisions: direction === undefined ? rows<StoredDecision>(q.decisions, projectId).map(decisionOf) : [],
      sorted: direction === undefined ? rows<DesignSorted>(q.sorted, projectId) : [],
      ...approvalsOf(direction === undefined ? rows<StoredApproval>(q.parts, projectId) : []),
    }),
    ...parts(db, q),
    ...decisions(db, q),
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
