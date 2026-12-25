/* Comments on cases the revision no longer has: a screen or a state that was removed or renamed. */
import type { ReviewFile } from '@beetle-design/contracts';
import type { ReviewModel } from './model.js';
import { caseOf, type ReviewComment } from './reviewState.js';

export interface GoneComment {
  caseId: string;
  comment: ReviewComment;
}

/** Those still to be dealt with: every one that is not resolved; with `resolved`, the others. */
export function goneComments(model: ReviewModel, file: ReviewFile | undefined, resolved = false): GoneComment[] {
  return Object.keys(file?.cases ?? {})
    .filter((caseId) => !model.caseById(caseId))
    .flatMap((caseId) =>
      caseOf(file, caseId)
        .comments.filter((c) => (c.status === 'resolved') === resolved)
        .map((comment) => ({ caseId, comment })),
    );
}
