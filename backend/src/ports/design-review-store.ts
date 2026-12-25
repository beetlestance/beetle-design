import type { DesignComment, DesignDecision, DesignSorted } from '@beetle-design/contracts';
import type { AuditEvent } from '../domain/audit.js';

export type CommentChange =
  { kind: 'missing' } | { kind: 'refused'; comment: DesignComment } | { kind: 'changed'; comment: DesignComment };

export type CommentRemoval =
  { kind: 'missing' } | { kind: 'closed' } | { kind: 'refused'; comment: DesignComment } | { kind: 'removed' };

/** What a deletion must satisfy and leaves behind. */
export interface Removing {
  allowed: (comment: DesignComment) => boolean;
  /** The audit row, written with the deletion. */
  record: (comment: DesignComment) => AuditEvent;
}

/** Comments by status; `open` counts the reopened ones too. */
export interface CommentCounts {
  open: number;
  fixed: number;
  resolved: number;
}

/** A design's comments, decisions and sorted content breaks, one row each (decision 014). Implemented by the SQLite and
    PostgreSQL adapters.

    A comment is the design's (`direction` left out) or one direction's, and never both: each read,
    change and limit is of one of them. */
export interface DesignReviewStore {
  /** Comments oldest first, decisions by screen and breaks by screen and field. A direction has no
      decisions or sorted breaks. */
  read(
    projectId: string,
    direction?: string,
  ): Promise<{ comments: DesignComment[]; decisions: DesignDecision[]; sorted: DesignSorted[] }>;
  comment(projectId: string, id: string, direction?: string): Promise<DesignComment | undefined>;
  /** How many comments each direction has in each status. */
  directionCounts(projectId: string): Promise<Map<string, CommentCounts>>;
  /** Adds a comment unless the design is gone, the direction is not open, or `limit` comments are
      there already. */
  add(
    projectId: string,
    comment: DesignComment,
    limit: number,
    direction?: string,
  ): Promise<'added' | 'full' | 'missing' | 'closed'>;
  /** Reads, changes and writes one comment in one transaction; `change` answers undefined to refuse. */
  change(
    projectId: string,
    id: string,
    change: (comment: DesignComment) => DesignComment | undefined,
    direction?: string,
  ): Promise<CommentChange | { kind: 'closed' }>;
  /** Deletes one comment if `allowed`, with any sorted break that names it, and records the row. */
  remove(projectId: string, id: string, removing: Removing, direction?: string): Promise<CommentRemoval>;
  /** Sets a screen's decision, replacing any; `missing` when the design is gone. */
  decide(projectId: string, decision: DesignDecision): Promise<'done' | 'missing'>;
  clear(projectId: string, screen: string): Promise<void>;
  /** Sorts one break, replacing what was said of the same field and problem. */
  sort(projectId: string, sorted: DesignSorted, limit: number): Promise<'done' | 'full' | 'missing'>;
  unsort(projectId: string, id: string): Promise<void>;
}
