/* Messages on the empty stage: a case the link names that this revision does not have, and every
   case reviewed. */
import { useEffect, useRef, useState } from 'react';
import type { ReviewFile } from '@beetle-design/contracts';
import type { Case, ReviewModel } from './model.js';
import { caseReview } from './reviewState.js';
import { useRevisionName } from './revisions.js';
import { Message } from '../../components/Message.js';

/** A link's case that is not in this revision: say which revision this is, and open the first case. */
export function UnknownCase(props: { model: ReviewModel; id: string; onFirst?: (() => void) | undefined }) {
  const { model, id, onFirst } = props;
  const version = useRevisionName(model.project.id)(model.revision.id, model.revision.label);
  return (
    <Message
      art="notfound"
      title={`No case “${id}” in this revision`}
      actions={
        onFirst && (
          <button type="button" className="btn" onClick={onFirst}>
            Open the first case
          </button>
        )
      }
    >
      <p>
        The link may come from another revision. This is {model.project.name}, {version}.
      </p>
    </Message>
  );
}

/** The review's totals over the revision's cases, once every one has a decision. */
export interface Finished {
  cases: number;
  approved: number;
  changes: number;
  open: number;
  dismiss: () => void;
}

function tally(model: ReviewModel, file: ReviewFile | undefined, cases: readonly Case[]) {
  const reviews = cases.map((item) => caseReview(model, file, item.id));
  return {
    cases: cases.length,
    // Reviewed: approved, or waiting for changes. A fixed case waits for the reviewer again.
    decided: reviews.filter((r) => r.status === 'approved' || r.status === 'changes').length,
    approved: reviews.filter((r) => r.status === 'approved').length,
    changes: reviews.filter((r) => r.status === 'changes').length,
    open: reviews.reduce((n, r) => n + r.open, 0),
  };
}

/** The totals, shown on the case where the last decision was made, right after it was made: not
    when a review that was already complete opens. Moving to another case puts them away. */
export function useFinished(
  model: ReviewModel,
  file: ReviewFile | undefined,
  cases: readonly Case[],
  caseId: string | undefined,
): Finished | undefined {
  const counts = tally(model, file, cases);
  const done = file !== undefined && counts.cases > 0 && counts.decided === counts.cases;
  const was = useRef<boolean>(undefined);
  const [shownOn, setShownOn] = useState<string>();
  useEffect(() => {
    if (file === undefined) return;
    if (was.current === false && done && caseId) setShownOn(caseId);
    was.current = done;
  }, [file, done, caseId]);
  useEffect(() => {
    if (shownOn !== undefined && shownOn !== caseId) setShownOn(undefined);
  }, [shownOn, caseId]);
  if (!done || shownOn === undefined || shownOn !== caseId) return undefined;
  return { ...counts, dismiss: () => setShownOn(undefined) };
}

/** Every case reviewed: the totals, what happens next, and the way back to the first case. */
export function AllReviewed({ finished, onFirst }: { finished: Finished; onFirst: () => void }) {
  const { cases, approved, changes, open } = finished;
  return (
    <Message
      art="empty"
      role="status"
      title={`All ${cases} cases reviewed`}
      actions={
        <button type="button" className="btn ghost" onClick={onFirst}>
          Back to the first case
        </button>
      }
    >
      <p>
        <b>{approved}</b> approved · <b>{changes}</b> changes requested · <b>{open}</b> open comment
        {open === 1 ? '' : 's'}
      </p>
      <p>
        Next: an agent reads this review through the API
        {open > 0 ? ` and works through the ${open} open comment${open === 1 ? '' : 's'}` : ''}. Comments it marks fixed
        are listed under Needs you, with the new screenshot.
      </p>
    </Message>
  );
}
