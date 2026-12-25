/* Home's review progress: the project's review read against one revision's cases. A decision is
   the case's, whatever revision it was made on (decision 016); a case the revision does not
   have is left out, so the counts never exceed the revision's own. */
import type { ReviewFile } from './review.js';
import { reviewStatus } from './review-status.js';

export interface ReviewProgress {
  approved: number;
  changes: number;
  /** Fixed, waiting to be checked. */
  fixed: number;
  /** Open or reopened comments on the revision's cases. */
  openComments: number;
  /** Fixed comments on them, waiting to be checked. */
  fixedComments: number;
}

export const noProgress: ReviewProgress = { approved: 0, changes: 0, fixed: 0, openComments: 0, fixedComments: 0 };

/** Counts the comments that still wait for someone. */
export function countComments(progress: ReviewProgress, comments: readonly { status: string }[]): void {
  for (const { status } of comments) {
    if (status === 'open' || status === 'reopened') progress.openComments++;
    if (status === 'fixed') progress.fixedComments++;
  }
}

export function reviewProgress(review: ReviewFile['cases'], cases: ReadonlySet<string>): ReviewProgress {
  const progress = { ...noProgress };
  for (const [caseId, entry] of Object.entries(review)) {
    if (!cases.has(caseId)) continue;
    const status = reviewStatus(entry, entry.comments);
    if (status !== 'undecided') progress[status]++;
    countComments(progress, entry.comments);
  }
  return progress;
}

/** The case ids a stored manifest lists; malformed entries are skipped (the manifest was checked at seal). */
export function manifestCaseIds(manifest: unknown): Set<string> {
  const cases = (manifest as { cases?: unknown } | null)?.cases;
  const ids = new Set<string>();
  for (const entry of Array.isArray(cases) ? cases : []) {
    const id = (entry as { id?: unknown } | null)?.id;
    if (typeof id === 'string') ids.add(id);
  }
  return ids;
}
