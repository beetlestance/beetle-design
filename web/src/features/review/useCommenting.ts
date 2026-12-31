import { useEffect, useRef, useState } from 'react';
import type { ReplyRef } from '@beetle-design/contracts';
import { useReadOnly } from '../../app/account.js';
import { READ_ONLY_SAID } from '../../components/words.js';
import { goingOn } from '../../components/approveNext.js';
import { resolving } from '../../components/resolved.js';
import type { Pin } from './Composer.js';
import type { Case, ReviewModel, Shot } from './model.js';
import {
  type AskedCase,
  addComment,
  approve,
  moveComment,
  newCommentId,
  removeComment,
  replyComment,
  rewordReply,
  rewriteComment,
  undoApproval,
} from './reviewEdits.js';
import { caseOf, isOpen, STATUS_LABEL, statusOf, type ReviewComment } from './reviewState.js';
import { standingAt } from './lapse.js';
import { useReviewChanged, useReviewFile, useSaveReview } from './useReview.js';
import { usePinPlacing } from './usePinPlacing.js';

interface Draft {
  id: string;
  shot: string;
  pin: Pin | undefined;
}

/** What is done with a comment: resolve or reopen, reply, edit, delete. The comment is of the case on
    screen, or of `of`, a screen that is gone. */
function commentActions(
  saver: ReturnType<typeof useSaveReview>,
  item: Case | undefined,
  decidedAt: string | undefined,
) {
  const move = (comment: ReviewComment, to: 'resolved' | 'reopened', reason?: string, of = item?.id) => {
    if (!of) return Promise.resolve(false);
    if (to === 'resolved') resolving(comment.id);
    return saver.save({
      edit: moveComment(of, comment.id, to, reason),
      done: to === 'resolved' ? 'Comment resolved.' : 'Comment reopened.',
      what: to === 'resolved' ? 'Resolve' : 'Reopen',
      after: `The comment is still ${comment.status === 'fixed' ? 'marked fixed' : 'open'}.`,
      retry: true,
    });
  };
  const reply = (comment: ReviewComment, text: string, of = item?.id) => {
    if (!of) return Promise.resolve(false);
    return saver.save({
      edit: replyComment(of, comment.id, text),
      done: 'Reply saved.',
      what: 'The reply',
      after: 'Your text is kept in the reply box.',
    });
  };
  const rewrite = (comment: ReviewComment, text: string, of = item?.id) => {
    if (!of) return Promise.resolve(false);
    return saver.save({
      edit: rewriteComment(of, comment.id, text),
      done: 'Comment saved.',
      what: 'The change',
      after: 'The comment is as it was.',
    });
  };
  // Said to a screen reader only: the new words are the news.
  const reword = (comment: ReviewComment, ref: ReplyRef, text: string, of = item?.id) => {
    if (!of) return Promise.resolve(false);
    return saver.save({
      edit: rewordReply(of, comment.id, ref, text),
      done: 'Reply saved.',
      quiet: true,
      what: 'The change',
      after: 'The reply is as it was.',
    });
  };
  const remove = (comment: ReviewComment, of = item?.id) => {
    if (!of) return Promise.resolve(false);
    return saver.save({
      edit: removeComment(of, comment.id),
      done: 'Comment deleted.',
      what: 'Delete',
      after: 'The comment is still there.',
      retry: true,
    });
  };
  const undo = () => {
    if (item)
      void saver.save({
        edit: undoApproval(item.id, decidedAt),
        done: 'Approval undone.',
        quiet: true,
        what: 'Undo',
        after: 'The case is still approved.',
        retry: true,
      });
  };
  return { move, reply, rewrite, reword, remove, undo };
}

/** The comment being written. It belongs to the shot it was started on; moving away drops it. */
function useDraft(shot: Shot | undefined, ready: boolean) {
  const [draft, setDraft] = useState<Draft>();
  return {
    composer: draft && shot && draft.shot === shot.id ? draft : undefined,
    /** `on`: a capture beside the one on screen, which the caller then picks. */
    compose: (pin?: Pin, on: Shot | undefined = shot) => {
      if (ready && on) setDraft({ id: newCommentId(), shot: on.id, pin });
    },
    closeComposer: () => setDraft(undefined),
    setPin: (pin: Pin) => setDraft((d) => d && { ...d, pin }),
  };
}

/** The review file for the case on screen, and the reviewer's actions on it: comment, resolve or
    reopen, edit, delete, approve. Nothing is written before the review has loaded. */
function useReviewActions(model: ReviewModel, project: string, item: Case | undefined, shot: Shot | undefined) {
  const review = useReviewFile(project, model.revision.id);
  const saver = useSaveReview(project, model.revision.id);
  const newer = useReviewChanged(project, model.revision.id, review);
  const [confirmFor, setConfirmFor] = useState<AskedCase>();
  const file = review.data?.value;
  const entry = caseOf(file, item?.id ?? '');
  const ready = review.isSuccess && item !== undefined;
  const { composer, compose, closeComposer, setPin } = useDraft(shot, ready);
  const asked = { decidedAt: entry.decidedAt, open: entry.comments.filter(isOpen).map((c) => c.id) };
  const open = asked.open.length;
  const confirming = item !== undefined && confirmFor?.caseId === item.id;
  const comments = commentActions(saver, item, entry.decidedAt);

  const send = (text: string) => {
    if (!item || !shot) return Promise.resolve(false);
    const input = { caseId: item.id, revision: model.revision.id, shot, text, pin: composer?.pin };
    return saver.save({
      edit: addComment(input, composer?.id ?? newCommentId()),
      done: 'Comment saved.',
      what: 'The comment',
      after: 'Your text is kept in the comment box.',
    });
  };
  /** `goOn`: where to go once saved, when the press was taken earlier. */
  const approveCase = (confirmed = false, goOn = goingOn()) => {
    if (!ready || !item) return;
    const current = { ...asked, caseId: item.id };
    if (open > 0 && !confirmed) return setConfirmFor(current);
    setConfirmFor(undefined);
    const saved = saver.save({
      edit: approve(confirmed && confirming && confirmFor ? confirmFor : current, model.revision.id),
      done: `Approved ${item.title}.`,
      quiet: true,
      what: 'Approve',
      after: `The case is still ${STATUS_LABEL[statusOf(file, item.id)]}.`,
      retry: true,
    });
    void saved.then((ok) => ok && goOn());
  };
  return {
    review,
    file,
    newer,
    entry,
    ...standingAt(file, item?.id),
    you: file?.you,
    people: file?.people,
    open,
    ready,
    saver,
    composer,
    confirming,
    compose,
    send,
    approve: approveCase,
    ...comments,
    closeComposer,
    setPin,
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
    judged, so `c` and `a` never fail silently. */
export function useCommenting(
  model: ReviewModel,
  project: string,
  {
    item,
    shot,
    locked,
    old,
  }: { item: Case | undefined; shot: Shot | undefined; locked: string | undefined; old: string | undefined },
) {
  const actions = useReviewActions(model, project, item, shot);
  const readOnly = useReadOnly();
  const [said, say] = useSaid(actions.saver.note);
  const density = shot && model.density(shot.width, shot.viewport);
  const placing = usePinPlacing(readOnly ? undefined : actions.composer, shot, actions.setPin, density);
  const refuse = () => say(READ_ONLY_SAID);
  const why = () => say(`${locked}.`);
  const off = locked !== undefined && { compose: why, approve: why };
  // An older version takes comments but no approval.
  const frozen = old !== undefined && { approve: () => say(old) };
  const none = () => Promise.resolve(false);
  const blocked: Pick<Actions, 'compose' | 'send' | 'approve' | 'move' | 'reply' | 'rewrite' | 'remove' | 'undo'> = {
    compose: refuse,
    send: none,
    approve: refuse,
    move: () => {
      refuse();
      return none();
    },
    reply: none,
    rewrite: none,
    remove: none,
    undo: refuse,
  };
  return { ...actions, ...frozen, ...off, ...(readOnly && blocked), readOnly, said, say, placing };
}

export type Commenting = ReturnType<typeof useCommenting>;
