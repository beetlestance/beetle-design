/* What both databases read of a direction: one query with its head, its start and the version it
   became, and the row as the port answers it. */
import type { DesignComment } from '@beetle-design/contracts';
import type { CommentCounts } from '../ports/design-review-store.js';
import type { Direction, DirectionState } from '../ports/direction-store.js';

export const directionSelect = `SELECT d.id AS "id", d.name AS "name", d.sentence AS "sentence", d.state AS "state",
    d.created_at AS "createdAt", d.created_by AS "by", d.differs AS "differs", d.closed_at AS "closedAt",
    d.closed_by AS "closedBy", d.closed_for AS "closedFor", b.id AS "fromId", b.seq AS "fromSeq", b.name AS "fromName",
    (SELECT n.name FROM design_versions n WHERE n.project_id = d.project_id AND n.seq <= b.seq AND n.name IS NOT NULL
      ORDER BY n.seq DESC LIMIT 1) AS "after",
    u.id AS "usedId", u.name AS "usedName", h.id AS "headId", h.seq AS "headSeq", h.created_at AS "headAt",
    h.created_by AS "headBy", h.message AS "headMessage"
  FROM directions d
  JOIN design_versions b ON b.id = d.base_version
  LEFT JOIN design_versions u ON u.id = d.used_version
  JOIN direction_versions h ON h.direction_id = d.id
    AND h.seq = (SELECT max(seq) FROM direction_versions WHERE direction_id = d.id)`;

export interface DirectionRow {
  id: string;
  name: string;
  sentence: string;
  state: DirectionState;
  createdAt: string;
  by: string;
  differs: string;
  closedAt: string | null;
  closedBy: string | null;
  closedFor: string | null;
  fromId: string;
  fromSeq: number | string;
  fromName: string | null;
  after: string | null;
  usedId: string | null;
  usedName: string | null;
  headId: string;
  headSeq: number | string;
  headAt: string;
  headBy: string;
  headMessage: string | null;
}

export const directionOf = (r: DirectionRow): Direction => ({
  id: r.id,
  name: r.name,
  sentence: r.sentence,
  state: r.state,
  from: { id: r.fromId, seq: Number(r.fromSeq), name: r.fromName, after: r.after },
  createdAt: r.createdAt,
  by: r.by,
  head: {
    id: r.headId,
    seq: Number(r.headSeq),
    name: null,
    message: r.headMessage,
    createdAt: r.headAt,
    by: r.headBy,
  },
  differs: JSON.parse(r.differs) as string[],
  closed: r.closedAt === null ? null : { at: r.closedAt, by: r.closedBy ?? '', for: r.closedFor },
  version: r.usedId === null ? null : { id: r.usedId, name: r.usedName },
});

/** Names are unique among open directions whatever their case. */
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Each direction's comments by status, from their rows. */
export function countsByDirection(rows: readonly { direction: string; body: string }[]): Map<string, CommentCounts> {
  const out = new Map<string, CommentCounts>();
  for (const { direction, body } of rows) {
    const counts = out.get(direction) ?? { open: 0, fixed: 0, resolved: 0 };
    const { status } = JSON.parse(body) as DesignComment;
    counts[status === 'reopened' ? 'open' : status] += 1;
    out.set(direction, counts);
  }
  return out;
}
