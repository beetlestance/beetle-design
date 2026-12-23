import { useEffect, useRef, useState } from 'react';
import { useReadOnly } from '../../app/account.js';
import { READ_ONLY_SAID } from '../../components/ReadOnly.js';
import type { Pin } from './Composer.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { addComment, decide, moveComment, newCommentId } from './reviewEdits.js';
import { caseOf, DECISION_LABEL, isOpen, type ReviewCase, type ReviewComment } from './reviewState.js';
import { useReviewChanged, useReviewFile, useSaveReview } from './useReview.js';
import { usePinPlacing } from './usePinPlacing.js';

/** What a failed decision leaves: the case's decision before it. */
const stillDecided = (entry: ReviewCase) =>
  entry.decision ? `The case is still ${DECISION_LABEL[entry.decision]}.` : 'The case is still not reviewed.';

interface Draft {
  shot: string;
  pin: Pin | undefined;
  primary: 'comment' | 'changes';
}

/** The review file for the case on screen, and the reviewer's actions on it: comment, resolve or
    reopen, approve, request changes. Nothing is written before the review has loaded. */
function useReviewActions(model: ReviewModel, project: string, item: Case | undefined, shot: Shot | undefined) {
  const review = useReviewFile(project, model.revision.id);
  const saver = useSaveReview(project, model.revision.id);
  const newer = useReviewChanged(project, model.revision.id, review);
  const [draft, setDraft] = useState<Draft>();
  const [confirmFor, setConfirmFor] = useState<string>(); // Like the draft, it belongs to its case.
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
    return saver.save({
      edit: addComment(input, newCommentId()),
      done: requestChanges ? 'Comment saved and changes requested.' : 'Comment saved.',
      what: 'The comment',
      after: 'Your text is kept in the comment box.',
    });
  };
  const approve = (confirmed = false) => {
    if (!ready || !item) return;
    if (open > 0 && !confirmed) return setConfirmFor(item.id);
    setConfirmFor(undefined);
    void saver.save({
      edit: decide(item.id, 'approved', model.revision.id),
      done: `Approved ${item.title}.`,
      what: 'Approve',
      after: stillDecided(entry),
      retry: true,
    });
  };
  const requestChanges = () => {
    if (!ready || !item) return;
    if (open === 0) return compose(undefined, 'changes');
    void saver.save({
      edit: decide(item.id, 'changes', model.revision.id),
      done: `Changes requested on ${item.title}.`,
      what: 'Request changes',
      after: stillDecided(entry),
      retry: true,
    });
  };
  const move = (comment: ReviewComment, to: 'resolved' | 'reopened') => {
    if (item)
      void saver.save({
        edit: moveComment(item.id, comment.id, to),
        done: to === 'resolved' ? 'Comment resolved.' : 'Comment reopened.',
        what: to === 'resolved' ? 'Resolve' : 'Reopen',
        after: 'The comment is still marked fixed.',
        retry: true,
      });
  };
  return {
    review,
    newer,
    entry,
    people: file?.people,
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
    setPin: (pin: Pin | undefined) => setDraft((d) => d && { ...d, pin }),
    cancelApprove: () => setConfirmFor(undefined),
  };
}

/** How long a sentence said instead of an action stays on screen. */
const SAID_MS = 6_000;

/** A short sentence in Review's status line, gone after a few seconds, or as soon as a save
    has a new result (`latest`) so the newer sentence is the one said. */
function useSaid(latest: unknown): [string | undefined, (text: string) => void] {
  const [said, setSaid] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (latest === undefined) return;
    clearTimeout(timer.current);
    setSaid(undefined);
  }, [latest]);
  const say = (text: string) => {
    setSaid(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(undefined), SAID_MS);
  };
  return [said, say];
}

type Actions = ReturnType<typeof useReviewActions>;

/** The reviewer's actions, as `useReviewActions`; for a Viewer (decision 022) each one that would
    write says instead that the session is read only, and with `locked` why nothing here can be
    judged, so `c`, `a` and `r` never fail silently. */
export function useCommenting(
  model: ReviewModel,
  project: string,
  { item, shot, locked }: { item: Case | undefined; shot: Shot | undefined; locked: string | undefined },
) {
  const actions = useReviewActions(model, project, item, shot);
  const readOnly = useReadOnly();
  const [said, say] = useSaid(actions.saver.note);
  const placing = usePinPlacing(readOnly ? undefined : actions.composer, shot, actions.setPin);
  const refuse = () => say(READ_ONLY_SAID);
  const why = () => say(`${locked}.`);
  const off = locked !== undefined && { compose: why, approve: why, requestChanges: why };
  const blocked: Pick<Actions, 'compose' | 'send' | 'approve' | 'requestChanges' | 'move'> = {
    compose: refuse,
    send: () => Promise.resolve(false),
    approve: refuse,
    requestChanges: refuse,
    move: refuse,
  };
  return { ...actions, ...off, ...(readOnly && blocked), readOnly, said, say, placing };
}

export type Commenting = ReturnType<typeof useCommenting>;
