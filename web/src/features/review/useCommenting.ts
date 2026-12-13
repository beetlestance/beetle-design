import { useState } from 'react';
import type { Pin } from './Composer.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { addComment, decide, moveComment, newCommentId } from './reviewEdits.js';
import { caseOf, isOpen, type ReviewComment } from './reviewState.js';
import { useReviewFile, useSaveReview } from './useReview.js';

interface Draft {
  shot: string;
  pin: Pin | undefined;
  primary: 'comment' | 'changes';
}

/** The review file for the case on screen, and the reviewer's actions on it: comment, resolve or
    reopen, approve, request changes. Nothing is written before the review has loaded. */
export function useCommenting(model: ReviewModel, project: string, item: Case | undefined, shot: Shot | undefined) {
  const review = useReviewFile(project, model.revision.id);
  const saver = useSaveReview(project, model.revision.id);
  const [draft, setDraft] = useState<Draft>();
  // Like the draft, a pending confirmation belongs to its case.
  const [confirmFor, setConfirmFor] = useState<string>();
  const file = review.data?.value;
  const entry = caseOf(file, item?.id ?? '');
  const ready = review.isSuccess && item !== undefined;
  const open = entry.comments.filter(isOpen).length;
  // A draft belongs to the shot it was started on; moving away drops it.
  const composer = draft && shot && draft.shot === shot.id ? draft : undefined;
  const confirming = item !== undefined && confirmFor === item.id;

  const compose = (pin?: Pin, primary: Draft['primary'] = 'comment') => {
    if (ready && shot) setDraft({ shot: shot.id, pin, primary });
  };
  const send = (text: string, requestChanges: boolean) => {
    if (!item || !shot) return Promise.resolve(false);
    const input = { caseId: item.id, revision: model.revision.id, shot, text, pin: composer?.pin, requestChanges };
    return saver.save(
      addComment(input, newCommentId()),
      requestChanges ? 'Comment saved and changes requested.' : 'Comment saved.',
    );
  };
  const approve = (confirmed = false) => {
    if (!ready || !item) return;
    if (open > 0 && !confirmed) return setConfirmFor(item.id);
    setConfirmFor(undefined);
    void saver.save(decide(item.id, 'approved', model.revision.id), `Approved ${item.title}.`);
  };
  const requestChanges = () => {
    if (!ready || !item) return;
    if (open === 0) return compose(undefined, 'changes');
    void saver.save(decide(item.id, 'changes', model.revision.id), `Changes requested on ${item.title}.`);
  };
  const move = (comment: ReviewComment, to: 'resolved' | 'reopened') => {
    if (item)
      void saver.save(
        moveComment(item.id, comment.id, to),
        to === 'resolved' ? 'Comment resolved.' : 'Comment reopened.',
      );
  };
  return {
    review,
    entry,
    open,
    ready,
    saver,
    composer,
    confirming,
    compose,
    send,
    approve,
    requestChanges,
    move,
    closeComposer: () => setDraft(undefined),
    clearPin: () => setDraft((d) => d && { ...d, pin: undefined }),
    cancelApprove: () => setConfirmFor(undefined),
  };
}

export type Commenting = ReturnType<typeof useCommenting>;
