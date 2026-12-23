import type { DesignComment, DesignDecision } from '@beetle-design/contracts';

export type CommentChange =
  { kind: 'missing' } | { kind: 'refused'; comment: DesignComment } | { kind: 'changed'; comment: DesignComment };

/** A design's comments and decisions, one row each (decision 014). Implemented by the SQLite and
    PostgreSQL adapters. */
export interface DesignReviewStore {
  /** Comments oldest first and decisions by screen; only one screen's when named. */
  read(projectId: string, screen?: string): Promise<{ comments: DesignComment[]; decisions: DesignDecision[] }>;
  comment(projectId: string, id: string): Promise<DesignComment | undefined>;
  /** Adds a comment unless the design is gone or has `limit` comments already. */
  add(projectId: string, comment: DesignComment, limit: number): Promise<'added' | 'full' | 'missing'>;
  /** Reads, changes and writes one comment in one transaction; `change` answers undefined to refuse. */
  change(
    projectId: string,
    id: string,
    change: (comment: DesignComment) => DesignComment | undefined,
  ): Promise<CommentChange>;
  /** Sets a screen's decision, replacing any; `missing` when the design is gone. */
  decide(projectId: string, decision: DesignDecision): Promise<'done' | 'missing'>;
  clear(projectId: string, screen: string): Promise<void>;
}
