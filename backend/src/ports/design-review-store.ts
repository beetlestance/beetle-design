import type {
  DesignComment,
  DesignDecision,
  DesignInteractionApproval,
  DesignPartApproval,
  DesignSorted,
} from '@beetle-design/contracts';
import type { AuditEvent } from '../domain/audit.js';

export type CommentChange =
  { kind: 'missing' } | { kind: 'refused'; comment: DesignComment } | { kind: 'changed'; comment: DesignComment };

/** `saved` is the comment already there under that id, in the same place; `taken`, one in another. */
export type CommentAddition = 'added' | 'full' | 'missing' | 'closed' | 'taken' | { saved: DesignComment };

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
  /** Comments oldest first, decisions by screen and state, breaks by screen and field, and the approvals of
      components and Stylesheet pages, and of interactions. A direction has comments only. */
  read(
    projectId: string,
    direction?: string,
  ): Promise<{
    comments: DesignComment[];
    decisions: DesignDecision[];
    sorted: DesignSorted[];
    parts: DesignPartApproval[];
    interactions: DesignInteractionApproval[];
  }>;
  /** Sets every approval given, each replacing that part's own, and these states' decisions, all in
      one go; `missing` when the design is gone. A state keeps the decision this one replaces. */
  approveParts(
    projectId: string,
    approvals: readonly (DesignPartApproval | DesignInteractionApproval)[],
    decisions: readonly DesignDecision[],
  ): Promise<'done' | 'missing'>;
  /** Removes the approvals of these parts and interactions, by `partKey`, and every decision that is
      `gone`, in one go. A state then has the decision it had before that one, if any. */
  clearParts(projectId: string, parts: readonly string[], gone: (decision: DesignDecision) => boolean): Promise<void>;
  comment(projectId: string, id: string, direction?: string): Promise<DesignComment | undefined>;
  /** How many comments each direction has in each status. */
  directionCounts(projectId: string): Promise<Map<string, CommentCounts>>;
  /** Adds a comment unless one has its id already, the design is gone, the direction is not open, or
      `limit` comments are there already. All of it in one transaction. */
  add(projectId: string, comment: DesignComment, limit: number, direction?: string): Promise<CommentAddition>;
  /** Reads, changes and writes one comment in one transaction; `change` answers undefined to refuse. */
  change(
    projectId: string,
    id: string,
    change: (comment: DesignComment) => DesignComment | undefined,
    direction?: string,
  ): Promise<CommentChange | { kind: 'closed' }>;
  /** Deletes one comment if `allowed`, with any sorted break that names it, and records the row. */
  remove(projectId: string, id: string, removing: Removing, direction?: string): Promise<CommentRemoval>;
  /** Sets a decision, `missing` when the design is gone. A state's replaces that state's; a whole
      screen's replaces every one the screen has. */
  decide(projectId: string, decision: DesignDecision): Promise<'done' | 'missing'>;
  /** Removes every decision of the screen. */
  clear(projectId: string, screen: string): Promise<void>;
  /** Removes one state's decision, in one transaction. A whole screen's decision is replaced by what
      `split` makes of it, never over a state's own; `changed`, with nothing written, when `split`
      answers undefined. */
  clearState(
    projectId: string,
    at: { screen: string; state: string },
    split: (whole: DesignDecision) => DesignDecision[] | undefined,
  ): Promise<'done' | 'changed'>;
  /** Sorts one break, replacing what was said of the same field and problem. */
  sort(projectId: string, sorted: DesignSorted, limit: number): Promise<'done' | 'full' | 'missing'>;
  unsort(projectId: string, id: string): Promise<void>;
}
