/* The reviewer's changes to review.json, as edits that can be applied again to a newer copy of
   the file: after a 409 the screen refetches and re-applies the pending edit, or says plainly
   why it no longer fits. The installation checks the same rules (docs/system/review.md). */
import { repliesNamed, withWords, type ReplyRef, type ReviewFile } from '@beetle-design/contracts';
import type { ReviewModel, Shot } from './model.js';
import { caseOf, isOpen, statusOf, type ReviewCase, type ReviewComment } from './reviewState.js';

/** The changed file, or a sentence saying why the edit no longer applies. */
export type EditResult = { ok: true; file: ReviewFile } | { ok: false; reason: string };
export type ReviewEdit = (file: ReviewFile) => EditResult;

export interface NewComment {
  caseId: string;
  /** The installation's id of the revision on screen. */
  revision: string;
  shot: Shot;
  text: string;
  pin?: { x: number; y: number } | undefined;
}

function withCase(file: ReviewFile, caseId: string, change: (entry: ReviewCase) => ReviewCase): ReviewFile {
  return { ...file, cases: { ...file.cases, [caseId]: change(caseOf(file, caseId)) } };
}

function sameDraft(existing: ReviewComment, input: NewComment) {
  return (
    existing.text === input.text &&
    existing.shot === input.shot.id &&
    existing.sha256 === input.shot.sha256 &&
    existing.revision === input.revision &&
    existing.pin?.x === input.pin?.x &&
    existing.pin?.y === input.pin?.y
  );
}

/** A new open comment on exactly the shot and image the reviewer sees. */
export function addComment(input: NewComment, id: string): ReviewEdit {
  return (file) => {
    // Retry the same draft after a lost PUT response without appending it twice.
    const existing = caseOf(file, input.caseId).comments.find((entry) => entry.id === id);
    if (existing) {
      return existing.by === file.you && sameDraft(existing, input)
        ? { ok: true, file }
        : { ok: false, reason: 'This comment already exists. Review it before editing.' };
    }
    const comment: ReviewComment = {
      id,
      revision: input.revision,
      shot: input.shot.id,
      sha256: input.shot.sha256,
      ...(input.pin ? { pin: input.pin } : {}),
      text: input.text,
      status: 'open',
    };
    const next = withCase(file, input.caseId, (entry) => ({ ...entry, comments: [...entry.comments, comment] }));
    return { ok: true, file: next };
  };
}

/** The file with one comment changed, or left out when `change` gives nothing; refused with
    `refusal` when the comment is gone or `allowed` says why it no longer can. */
function changed(
  caseId: string,
  commentId: string,
  allowed: (comment: ReviewComment, file: ReviewFile) => string | undefined,
  change: (comment: ReviewComment) => ReviewComment | undefined,
): ReviewEdit {
  return (file) => {
    const found = caseOf(file, caseId).comments.find((c) => c.id === commentId);
    if (!found) return { ok: false, reason: 'That comment is no longer in the review.' };
    const reason = allowed(found, file);
    if (reason) return { ok: false, reason };
    const next = withCase(file, caseId, (entry) => ({
      ...entry,
      comments: entry.comments.flatMap((c) => (c.id === commentId ? (change(c) ?? []) : c)),
    }));
    return { ok: true, file: next };
  };
}

/** Whether the reader wrote the comment and it is still open: what it may rewrite or delete. */
export const isOwnOpen = (comment: ReviewComment, you: string | undefined) => comment.by === you && isOpen(comment);

const ownOpen = (to: string) => (comment: ReviewComment, file: ReviewFile) =>
  isOwnOpen(comment, file.you) ? undefined : `That comment is now ${comment.status}, so it can no longer be ${to}.`;

/** The history with one more step of the writer's; the installation stamps it. */
const said = (comment: ReviewComment, kind: 'replied' | 'reopened', text: string) => [
  ...(comment.history ?? []),
  { kind, text },
];

/** Resolve or reopen a fixed comment, or resolve an open one: the author or an Admin, as the panel offers it.
    `reason` is what is still wrong. */
export function moveComment(
  caseId: string,
  commentId: string,
  to: 'resolved' | 'reopened',
  reason?: string,
): ReviewEdit {
  return changed(
    caseId,
    commentId,
    (comment) =>
      comment.status === 'fixed' || (to === 'resolved' && isOpen(comment))
        ? undefined
        : `That comment is now ${comment.status}, so it can no longer be ${to}.`,
    (comment) => ({ ...comment, status: to, ...(reason && { history: said(comment, 'reopened', reason) }) }),
  );
}

export const replyComment = (caseId: string, commentId: string, text: string): ReviewEdit =>
  changed(
    caseId,
    commentId,
    (comment) => (comment.status === 'resolved' ? 'That comment is now resolved, so it takes no reply.' : undefined),
    (comment) => ({ ...comment, history: said(comment, 'replied', text) }),
  );

/** Why the reader's reply named can no longer be reworded; undefined when it can. */
function rewordRefusal(comment: ReviewComment, reply: ReplyRef, you: string): string | undefined {
  if (comment.status === 'resolved') return 'That comment is now resolved, so its replies can no longer be edited.';
  const found = repliesNamed(comment, reply, you).length;
  if (found === 0) return 'That reply is no longer there.';
  return found > 1 ? 'Two replies were saved at that same moment, so neither can be edited.' : undefined;
}

/** New words for the reader's own reply; its place, stamps and every other step stay. */
export const rewordReply =
  (caseId: string, commentId: string, reply: ReplyRef, text: string): ReviewEdit =>
  (file) => {
    const you = file.you ?? '';
    return changed(
      caseId,
      commentId,
      (comment) => rewordRefusal(comment, reply, you),
      (comment) => ({ ...comment, history: withWords(comment, repliesNamed(comment, reply, you)[0] ?? -1, text) }),
    )(file);
  };

export const rewriteComment = (caseId: string, commentId: string, text: string): ReviewEdit =>
  changed(caseId, commentId, ownOpen('edited'), (comment) => ({ ...comment, text }));

export const removeComment = (caseId: string, commentId: string): ReviewEdit =>
  changed(caseId, commentId, ownOpen('deleted'), () => undefined);

/** Approve the revision on screen; the installation stamps `decidedAt` and `decidedBy` and records
    that revision's shots in `decidedOn`. An approval that still holds there is left as it is; one
    that a comment has ended since is made again. */
export function approve(asked: AskedCase, revision: string): ReviewEdit {
  const { caseId } = asked;
  return (file) => {
    const entry = caseOf(file, caseId);
    // Asked again after a lost response, the approval is already there.
    const held = entry.decision === 'approved' && statusOf(file, caseId) === 'approved';
    if (held && entry.decidedOn?.revision === revision) return { ok: true, file };
    const reason = movedSince(entry, asked);
    if (reason) return { ok: false, reason };
    const next = withCase(file, caseId, ({ comments }) => ({
      comments,
      decision: 'approved',
      decidedOn: { revision },
    }));
    return { ok: true, file: next };
  };
}

/** One state of a screen as the reviewer was asked about it. */
export interface AskedCase {
  caseId: string;
  decidedAt: string | undefined;
  /** The ids of its open comments. */
  open: string[];
}

/** Why a state can no longer be approved as asked: something was saved on it since. */
function movedSince(entry: ReviewCase, asked: AskedCase): string | undefined {
  if (entry.decidedAt !== asked.decidedAt)
    return 'Another decision was saved meanwhile. Look at the screen and approve again.';
  const open = new Set(asked.open);
  if (entry.comments.some((c) => isOpen(c) && !open.has(c.id)))
    return 'A comment was added meanwhile. Look at it and approve again.';
  return undefined;
}

/** Approve several states in one write, each on the revision on screen and none other. One that is
    approved meanwhile is left as it is; anything else saved since refuses them all. */
export function approveScreen(model: ReviewModel, asked: AskedCase[]): ReviewEdit {
  return (file) => {
    let next = file;
    for (const state of asked) {
      if (statusOf(file, state.caseId) === 'approved') continue;
      const reason = movedSince(caseOf(file, state.caseId), state);
      if (reason) return { ok: false, reason };
      next = withCase(next, state.caseId, ({ comments }) => ({
        comments,
        decision: 'approved',
        decidedOn: { revision: model.revision.id },
      }));
    }
    return { ok: true, file: next };
  };
}

/** Takes the approval back: the case is not decided, or what its comments say. */
export function undoApproval(caseId: string, decidedAt: string | undefined): ReviewEdit {
  return (file) => {
    const entry = caseOf(file, caseId);
    if (entry.decision === undefined) return { ok: true, file };
    if (entry.decidedAt !== decidedAt)
      return { ok: false, reason: 'The approval changed meanwhile. Look at the case again.' };
    return { ok: true, file: withCase(file, caseId, ({ comments }) => ({ comments })) };
  };
}

/** A new comment id in the schema's id pattern. */
export const newCommentId = () => `c-${crypto.randomUUID()}`;
